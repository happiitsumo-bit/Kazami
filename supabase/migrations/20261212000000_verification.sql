-- 前日の予報の答え合わせ用ビュー
-- 「前日18時（日本時間）に出した予報」と、その日の実測（長崎空港のアメダス＝大村 84371）を、1時間ごとに並べる。
-- 実測は、その時刻の前後30分の10分値を平均（風向はベクトル平均）。風向のアメダスは16方位（22.5°刻み）なので、風向の誤差には±11°の丸めが含まれる。
create or replace view public.verification_hourly as
with fc as (
  select h.point_id as model, h.valid_time, h.wind_dir, h.wind_speed
  from public.forecast_history h
  where h.point_id in ('msm_w', 'msm_e', 'ecmwf', 'icon')
    and h.issued_at = (date_trunc('day', h.valid_time at time zone 'Asia/Tokyo') - interval '6 hours') at time zone 'Asia/Tokyo'
    and extract(hour from h.valid_time at time zone 'Asia/Tokyo') between 6 and 18
), obs as (
  select hrs.t as valid_time,
         avg(o.wind_speed) as o_spd,
         degrees(atan2(avg(sin(radians(o.wind_dir)) * o.wind_speed) filter (where o.wind_dir is not null),
                       avg(cos(radians(o.wind_dir)) * o.wind_speed) filter (where o.wind_dir is not null))) as o_dir_raw,
         count(*) as n
  from (select distinct valid_time as t from fc) hrs
  join public.observation o
    on o.station = 'AMD84371' and o.obs_time >= hrs.t - interval '30 minutes' and o.obs_time < hrs.t + interval '30 minutes'
  group by hrs.t
)
select (fc.valid_time at time zone 'Asia/Tokyo')::date as day,
       extract(hour from fc.valid_time at time zone 'Asia/Tokyo')::int as hour,
       fc.model,
       fc.wind_dir as f_dir,
       fc.wind_speed as f_spd,
       case when obs.o_dir_raw is null then null else (round(obs.o_dir_raw)::int + 360) % 360 end as o_dir,
       obs.o_spd,
       obs.n as n_obs
from fc join obs using (valid_time);

grant select on public.verification_hourly to anon, authenticated;
