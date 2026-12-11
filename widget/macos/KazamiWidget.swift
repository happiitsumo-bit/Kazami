// Kazami：Mac の通知センターに置けるウィジェット（WidgetKit）。macOS 14 以降。
// ※ この環境では Xcode でのビルドを確認できていません。手順は widget/README.md。
import SwiftUI
import WidgetKit

// ↓ あなたの Vercel の URL に置き換える
let kazamiBaseURL = "https://YOUR-APP.vercel.app"
// 練習する曜日（mon,tue,wed,thu,fri,sat,sun をカンマでつなぐ）
let kazamiPracticeDays = "sat,sun"

struct HourItem: Codable, Identifiable {
    let h: Int
    let dirDeg: Int
    let dirJp: String
    let speed: Double
    var id: Int { h }
}
struct WindInfo: Codable {
    let dirDeg: Int
    let dirJp: String
    let speedMin: Double
    let speedMax: Double
}
struct DayInfo: Codable {
    let date: String
    let rel: String
}
struct ReviewInfo: Codable {
    let dateLabel: String
    let verdict: String
    let causes: [String]
    let outlook: [String]
}
struct WidgetPayload: Codable {
    let none: Bool
    let message: String?
    let fetched: String
    let day: DayInfo?
    let headline: String?
    let levelLabel: String?
    let caution: String?
    let wind: WindInfo?
    let hours: [HourItem]?
    let review: ReviewInfo?
}

struct KazamiEntry: TimelineEntry {
    let date: Date
    let payload: WidgetPayload?
    let error: String?
}

struct Provider: TimelineProvider {
    func placeholder(in context: Context) -> KazamiEntry { KazamiEntry(date: Date(), payload: nil, error: nil) }

    func getSnapshot(in context: Context, completion: @escaping (KazamiEntry) -> Void) {
        load { completion($0) }
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<KazamiEntry>) -> Void) {
        load { entry in
            let next = Calendar.current.date(byAdding: .minute, value: 30, to: Date()) ?? Date().addingTimeInterval(1800)
            completion(Timeline(entries: [entry], policy: .after(next)))
        }
    }

    private func load(_ done: @escaping (KazamiEntry) -> Void) {
        guard let url = URL(string: "\(kazamiBaseURL)/api/widget?days=\(kazamiPracticeDays)") else {
            done(KazamiEntry(date: Date(), payload: nil, error: "URL が正しくありません"))
            return
        }
        URLSession.shared.dataTask(with: url) { data, _, err in
            if let data, let p = try? JSONDecoder().decode(WidgetPayload.self, from: data) {
                done(KazamiEntry(date: Date(), payload: p, error: nil))
            } else {
                done(KazamiEntry(date: Date(), payload: nil, error: err?.localizedDescription ?? "取得できませんでした"))
            }
        }.resume()
    }
}

struct KazamiEntryView: View {
    @Environment(\.widgetFamily) var family
    let entry: KazamiEntry

    var body: some View {
        if let p = entry.payload {
            if p.none {
                VStack(alignment: .leading, spacing: 3) {
                    if let r = p.review {
                        Text("\(r.dateLabel)の答え合わせ").font(.caption2).foregroundStyle(.secondary)
                        Text(r.verdict).font(.caption).bold().lineLimit(family == .systemSmall ? 4 : 2)
                        if family != .systemSmall {
                            ForEach(Array(r.causes.prefix(2)), id: \.self) { Text("・\($0)").font(.caption2).lineLimit(1) }
                            if let o = r.outlook.first { Text("見方：\(o)").font(.caption2).foregroundStyle(.secondary).lineLimit(2) }
                        }
                    } else {
                        Text("練習日の予報").font(.caption2).foregroundStyle(.secondary)
                        Text(p.message ?? "予報がありません").font(.footnote)
                    }
                }
            } else if let day = p.day, let w = p.wind {
                VStack(alignment: .leading, spacing: 4) {
                    Text("\(day.date) \(day.rel) ・ 練習 10–15時").font(.caption2).foregroundStyle(.secondary)
                    HStack(alignment: .firstTextBaseline, spacing: 6) {
                        Image(systemName: "location.north.fill")
                            .rotationEffect(.degrees(Double(w.dirDeg + 180)))
                            .foregroundStyle(.blue)
                        Text(w.dirJp).font(.title2).bold()
                        Text("\(Int(w.speedMin.rounded()))–\(Int(w.speedMax.rounded())) m/s")
                            .font(.title3.monospacedDigit())
                    }
                    if let h = p.headline {
                        Text(h).font(.caption).lineLimit(family == .systemSmall ? 3 : 2)
                    }
                    if let c = p.caution { Text("⚠ \(c)").font(.caption2).foregroundStyle(.orange) }
                    if family != .systemSmall, let hours = p.hours {
                        HStack {
                            ForEach(hours) { hh in
                                VStack(spacing: 1) {
                                    Text("\(hh.h):00").font(.caption2).foregroundStyle(.secondary)
                                    Text("\(hh.dirDeg)° \(hh.dirJp)").font(.caption2.monospacedDigit()).bold()
                                    Text(String(format: "%.1f m/s", hh.speed)).font(.caption2.monospacedDigit())
                                }
                                .frame(maxWidth: .infinity)
                            }
                        }
                    }
                }
            }
        } else {
            Text(entry.error ?? "読み込み中…").font(.footnote)
        }
    }
}

@main
struct KazamiWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "KazamiWidget", provider: Provider()) { entry in
            KazamiEntryView(entry: entry)
                .containerBackground(.fill.tertiary, for: .widget)
        }
        .configurationDisplayName("Kazami 練習日の風")
        .description("次の練習日の風の予測を表示します")
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}
