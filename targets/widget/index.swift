// StashWidget — Lock Screen circular + small home-screen widget.
//
// The user picks WHAT each widget shows (long-press → Edit Widget): safe to
// spend today, money health score, logging streak, or the next bill. All
// display strings arrive PRE-FORMATTED from JS via the App Group snapshot
// (lib/widgetSnapshot.ts) — Swift never formats money, so currency/RTL rules
// live in exactly one place (the Arabic currency-bidi lesson).
//
// Staleness: a money number that stopped updating is worse than no number.
// Past SNAPSHOT_STALE_HOURS the widget drops to a neutral "Open Stash" state
// instead of showing yesterday's figure as if it were live.

import AppIntents
import Foundation
import SwiftUI
import WidgetKit

private let APP_GROUP = "group.com.ammadd04.stashai"
private let SNAPSHOT_KEY = "widget_snapshot_v1"
private let SNAPSHOT_STALE_HOURS: Double = 48

// MARK: - Snapshot (written by lib/widgetSnapshot.ts)

struct WidgetSnapshot {
    var safeRemaining: String      // "£38.20"
    var safeSubline: String        // "of £43/day" | "From tomorrow: £39/day"
    var ringFraction: Double       // 0…1 of today's allowance left
    var scoreValue: Int            // 0…100, -1 = unknown
    var streakDays: Int
    var nextBillLine: String       // "Netflix · £9.99" ("" = none tracked)
    var nextBillWhen: String       // "Tue" / "Tomorrow"
    var updatedAt: Double          // epoch seconds

    static func load() -> WidgetSnapshot? {
        // The JS side writes ONE JSON STRING (ExtensionStorage.setString) —
        // deliberately the simplest cross-boundary contract. Do not switch to
        // dictionary(forKey:): setObject stores serialized JSON *Data*, which
        // dictionary(forKey:) reads as nil, and the widget silently renders
        // its empty state forever (review P0-1 — shipped exactly that way once).
        guard let defaults = UserDefaults(suiteName: APP_GROUP),
              let raw = defaults.string(forKey: SNAPSHOT_KEY),
              let data = raw.data(using: .utf8),
              let dict = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]
        else { return nil }
        func s(_ key: String) -> String { dict[key] as? String ?? "" }
        func n(_ key: String) -> Double { (dict[key] as? NSNumber)?.doubleValue ?? 0 }
        // JS writes scoreValue: -1 when no score exists yet, so a plain read
        // is unambiguous (0 is a real, terrible score — not "missing").
        return WidgetSnapshot(
            safeRemaining: s("safeRemaining"),
            safeSubline: s("safeSubline"),
            ringFraction: min(1, max(0, n("ringFraction"))),
            scoreValue: dict["scoreValue"] == nil ? -1 : Int(n("scoreValue")),
            streakDays: Int(n("streakDays")),
            nextBillLine: s("nextBillLine"),
            nextBillWhen: s("nextBillWhen"),
            updatedAt: n("updatedAt")
        )
    }

    var isStale: Bool {
        updatedAt <= 0 ||
        Date().timeIntervalSince1970 - updatedAt > SNAPSHOT_STALE_HOURS * 3600
    }
}

// MARK: - Metric picker (the "user selects what they see" ask)

enum StashMetric: String, AppEnum {
    case safeToSpend
    case healthScore
    case streak
    case nextBill

    static var typeDisplayRepresentation = TypeDisplayRepresentation(name: "Shows")
    static var caseDisplayRepresentations: [StashMetric: DisplayRepresentation] = [
        .safeToSpend: "Safe to spend today",
        .healthScore: "Money health score",
        .streak: "Logging streak",
        .nextBill: "Next bill",
    ]
}

struct StashWidgetConfigIntent: WidgetConfigurationIntent {
    static var title: LocalizedStringResource = "Stash Widget"
    static var description = IntentDescription("Choose what this widget shows.")

    @Parameter(title: "Shows", default: .safeToSpend)
    var metric: StashMetric
}

// MARK: - Timeline

struct StashEntry: TimelineEntry {
    let date: Date
    let metric: StashMetric
    let snapshot: WidgetSnapshot?
}

struct StashProvider: AppIntentTimelineProvider {
    func placeholder(in context: Context) -> StashEntry {
        StashEntry(date: Date(), metric: .safeToSpend, snapshot: WidgetSnapshot(
            safeRemaining: "£38", safeSubline: "of £45/day", ringFraction: 0.82,
            scoreValue: 72, streakDays: 6, nextBillLine: "Netflix · £9.99",
            nextBillWhen: "Tue", updatedAt: Date().timeIntervalSince1970))
    }

    func snapshot(for configuration: StashWidgetConfigIntent, in context: Context) async -> StashEntry {
        StashEntry(date: Date(), metric: configuration.metric, snapshot: WidgetSnapshot.load())
    }

    func timeline(for configuration: StashWidgetConfigIntent, in context: Context) async -> Timeline<StashEntry> {
        let entry = StashEntry(date: Date(), metric: configuration.metric, snapshot: WidgetSnapshot.load())
        // Data changes only when the app writes (it calls reloadWidget then);
        // the 4h refresh exists purely to re-evaluate staleness.
        let next = Calendar.current.date(byAdding: .hour, value: 4, to: Date()) ?? Date().addingTimeInterval(4 * 3600)
        return Timeline(entries: [entry], policy: .after(next))
    }
}

// MARK: - Views

private let accent = Color(red: 0x10 / 255.0, green: 0xB9 / 255.0, blue: 0x81 / 255.0)

struct StashWidgetView: View {
    var entry: StashEntry
    @Environment(\.widgetFamily) private var family

    var body: some View {
        Group {
            if let snap = entry.snapshot, !snap.isStale {
                switch family {
                case .accessoryCircular: circular(snap)
                default: small(snap)
                }
            } else {
                empty
            }
        }
        .widgetURL(URL(string: "stashai://"))
        .containerBackground(for: .widget) {
            Color(red: 0x11 / 255.0, green: 0x18 / 255.0, blue: 0x27 / 255.0)
        }
    }

    private var empty: some View {
        VStack(spacing: 2) {
            Image(systemName: "sparkles")
            Text("Open Stash").font(.caption2)
        }.foregroundStyle(.secondary)
    }

    @ViewBuilder
    private func circular(_ snap: WidgetSnapshot) -> some View {
        switch entry.metric {
        case .safeToSpend:
            Gauge(value: snap.ringFraction) {
                Text("SAFE")
            } currentValueLabel: {
                // adjusted-down so "£1,234.56" still fits the ring
                Text(snap.safeRemaining).font(.system(size: 13, weight: .semibold))
                    .minimumScaleFactor(0.5).lineLimit(1)
            }
            .gaugeStyle(.accessoryCircularCapacity)
        case .healthScore:
            Gauge(value: max(0, Double(snap.scoreValue)) / 100) {
                Text("SCORE")
            } currentValueLabel: {
                Text(snap.scoreValue >= 0 ? "\(snap.scoreValue)" : "–").font(.system(size: 16, weight: .bold))
            }
            .gaugeStyle(.accessoryCircularCapacity)
        case .streak:
            VStack(spacing: 0) {
                Image(systemName: "flame.fill").font(.system(size: 14))
                Text("\(snap.streakDays)").font(.system(size: 16, weight: .bold))
            }
        case .nextBill:
            VStack(spacing: 0) {
                Image(systemName: "calendar").font(.system(size: 12))
                Text(snap.nextBillLine.isEmpty ? "–" : snap.nextBillWhen)
                    .font(.system(size: 12, weight: .semibold))
                    .minimumScaleFactor(0.6).lineLimit(1)
            }
        }
    }

    @ViewBuilder
    private func small(_ snap: WidgetSnapshot) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            switch entry.metric {
            case .safeToSpend:
                header("Safe to spend")
                Spacer(minLength: 0)
                Text(snap.safeRemaining)
                    .font(.system(size: 28, weight: .bold, design: .rounded))
                    .foregroundStyle(snap.ringFraction > 0.25 ? accent : .orange)
                    .minimumScaleFactor(0.5).lineLimit(1)
                Text(snap.safeSubline).font(.caption).foregroundStyle(.secondary)
                    .minimumScaleFactor(0.7).lineLimit(1)
                ProgressView(value: snap.ringFraction).tint(accent)
            case .healthScore:
                header("Money health")
                Spacer(minLength: 0)
                Text(snap.scoreValue >= 0 ? "\(snap.scoreValue)" : "–")
                    .font(.system(size: 34, weight: .bold, design: .rounded))
                    .foregroundStyle(accent)
                Text("out of 100").font(.caption).foregroundStyle(.secondary)
                Gauge(value: max(0, Double(snap.scoreValue)) / 100) { EmptyView() }
                    .gaugeStyle(.accessoryLinearCapacity).tint(accent)
            case .streak:
                header("Logging streak")
                Spacer(minLength: 0)
                HStack(alignment: .firstTextBaseline, spacing: 4) {
                    Image(systemName: "flame.fill").foregroundStyle(.orange)
                    Text("\(snap.streakDays)")
                        .font(.system(size: 34, weight: .bold, design: .rounded))
                        .foregroundStyle(.white)
                    Text(snap.streakDays == 1 ? "day" : "days")
                        .font(.caption).foregroundStyle(.secondary)
                }
                Text("Keep the chain going").font(.caption).foregroundStyle(.secondary)
            case .nextBill:
                header("Next bill")
                Spacer(minLength: 0)
                if snap.nextBillLine.isEmpty {
                    Text("None tracked").font(.headline).foregroundStyle(.secondary)
                } else {
                    Text(snap.nextBillLine)
                        .font(.system(size: 17, weight: .semibold))
                        .foregroundStyle(.white)
                        .minimumScaleFactor(0.6).lineLimit(2)
                    Text(snap.nextBillWhen).font(.caption).foregroundStyle(accent)
                }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
    }

    private func header(_ title: String) -> some View {
        HStack(spacing: 4) {
            Circle().fill(accent).frame(width: 6, height: 6)
            Text(title).font(.caption2.weight(.semibold))
                .foregroundStyle(.secondary).textCase(.uppercase)
        }
    }
}

// MARK: - Widget + bundle

struct StashWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(
            kind: "StashWidget",
            intent: StashWidgetConfigIntent.self,
            provider: StashProvider()
        ) { entry in
            StashWidgetView(entry: entry)
        }
        .configurationDisplayName("Stash")
        .description("Your money at a glance — pick what it shows.")
        .supportedFamilies([.systemSmall, .accessoryCircular])
    }
}

@main
struct StashWidgetBundle: WidgetBundle {
    var body: some Widget {
        StashWidget()
    }
}
