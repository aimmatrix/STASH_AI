// StashWidget — Lock Screen circular + small home-screen widget.
//
// Design: "Direction A — Dial" (design canvas, 2026-08-23). The RING is the
// widget: it fills the tile, the label and caption live inside it, and nothing
// competes with the number. Geometry is lifted from the dashboard hero
// (components/BalanceHeader.tsx) rather than approximated — a 12/160 stroke
// (7.5% of the diameter), starting at twelve o'clock, draining clockwise,
// through the same four tone gradients — so the widget and the hero read as
// one instrument.
//
// The user picks WHAT each widget shows (long-press → Edit Widget): safe to
// spend, money health score, logging streak, or the next bill. A ring appears
// wherever the number is genuinely a fraction of something (allowance left, a
// score out of 100) and never where it isn't (a streak has no ceiling).
//
// All display strings arrive PRE-FORMATTED from JS via the App Group snapshot
// (lib/widgetSnapshot.ts) — Swift never formats money, so currency, RTL
// isolation and translations live in exactly one place.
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

// MARK: - Palette (mirrors components/BalanceHeader.tsx)

private extension Color {
    init(rgb: UInt32) {
        self.init(
            red: Double((rgb >> 16) & 0xFF) / 255.0,
            green: Double((rgb >> 8) & 0xFF) / 255.0,
            blue: Double(rgb & 0xFF) / 255.0
        )
    }
}

private let RING_TRACK = Color(rgb: 0x1F2937)
private let TILE_BG = Color(rgb: 0x111827)
private let TEXT_MUTED = Color(rgb: 0x6B7280)
private let TEXT_DIM = Color(rgb: 0x4B5563)
private let TEXT_BRIGHT = Color(rgb: 0xF3F4F6)
private let FLAME = Color(rgb: 0xFB923C)

private struct Tone {
    let from: Color
    let to: Color
    let text: Color

    /// The hero's exact ladder: amber below 0.4, red below 0.15, and a
    /// distinct grey "you're at the line" state at zero — never red for
    /// merely reaching the limit.
    static func forProgress(_ p: Double) -> Tone {
        if p <= 0 { return Tone(from: Color(rgb: 0x4B5563), to: Color(rgb: 0x6B7280), text: Color(rgb: 0x9CA3AF)) }
        if p < 0.15 { return Tone(from: Color(rgb: 0x7F1D1D), to: Color(rgb: 0xEF4444), text: Color(rgb: 0xEF4444)) }
        if p < 0.40 { return Tone(from: Color(rgb: 0xB45309), to: Color(rgb: 0xFBBF24), text: Color(rgb: 0xFBBF24)) }
        return Tone(from: Color(rgb: 0x0B8C63), to: Color(rgb: 0x34D8A4), text: Color(rgb: 0x10B981))
    }

    /// Sky, not emerald: a score is not spendable money, and the colour is
    /// what keeps the two apart at a glance.
    static let score = Tone(from: Color(rgb: 0x0369A1), to: Color(rgb: 0x38BDF8), text: Color(rgb: 0x38BDF8))
    /// Solid grey, full ring — the app's balance-hidden state.
    static let hidden = Tone(from: TEXT_DIM, to: TEXT_DIM, text: TEXT_MUTED)
}

// MARK: - Snapshot (written by lib/widgetSnapshot.ts)

struct WidgetSnapshot {
    var safeRemaining: String        // "£38.20"
    var safeRemainingCompact: String // "£38" — floored, Lock Screen only
    var safeSubline: String          // "of £43/day" | "From tomorrow: £39/day"
    var ringFraction: Double         // 0…1 of today's allowance left
    var scoreValue: Int              // 0…100, -1 = unknown
    var streakDays: Int
    // Merchant and amount are SEPARATE fields (audit R1) — never a composed
    // string split in Swift: a merchant containing the separator put its tail
    // where the money goes. "" merchant = no bill tracked; "••••" = hidden.
    var nextBillMerchant: String
    var nextBillAmount: String
    var nextBillWhen: String         // "Tue" / "Tomorrow"
    // Chrome labels, pre-translated by JS in the app-selected language
    // (audit R4). English defaults cover a pre-upgrade snapshot.
    var labelLeftToday = "Left today"
    var labelMoneyHealth = "Money health"
    var labelOutOf100 = "out of 100"
    var labelRunAudit = "run an audit"
    var labelDayLogged = "day logged"
    var labelDaysLogged = "days logged"
    var labelNextBill = "Next bill"
    var labelNoneTracked = "None tracked"
    var labelOpenStash = "Open Stash"
    var labelOpenStashSub = "to refresh today's number"
    var updatedAt: Double            // epoch seconds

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
        // Labels: empty/absent → English default (pre-upgrade snapshot).
        func t(_ key: String, _ fallback: String) -> String {
            let v = dict[key] as? String ?? ""
            return v.isEmpty ? fallback : v
        }
        // JS writes scoreValue: -1 when no score exists yet, so a plain read
        // is unambiguous (0 is a real, terrible score — not "missing").
        return WidgetSnapshot(
            safeRemaining: s("safeRemaining"),
            safeRemainingCompact: s("safeRemainingCompact"),
            safeSubline: s("safeSubline"),
            ringFraction: min(1, max(0, n("ringFraction"))),
            scoreValue: dict["scoreValue"] == nil ? -1 : Int(n("scoreValue")),
            streakDays: Int(n("streakDays")),
            nextBillMerchant: s("nextBillMerchant"),
            nextBillAmount: s("nextBillAmount"),
            nextBillWhen: s("nextBillWhen"),
            labelLeftToday: t("labelLeftToday", "Left today"),
            labelMoneyHealth: t("labelMoneyHealth", "Money health"),
            labelOutOf100: t("labelOutOf100", "out of 100"),
            labelRunAudit: t("labelRunAudit", "run an audit"),
            labelDayLogged: t("labelDayLogged", "day logged"),
            labelDaysLogged: t("labelDaysLogged", "days logged"),
            labelNextBill: t("labelNextBill", "Next bill"),
            labelNoneTracked: t("labelNoneTracked", "None tracked"),
            labelOpenStash: t("labelOpenStash", "Open Stash"),
            labelOpenStashSub: t("labelOpenStashSub", "to refresh today's number"),
            updatedAt: n("updatedAt")
        )
    }

    var isStale: Bool {
        updatedAt <= 0 ||
        Date().timeIntervalSince1970 - updatedAt > SNAPSHOT_STALE_HOURS * 3600
    }

    /// The app's eye toggle reaches the widget: JS masks every money field,
    /// and the ring goes solid grey rather than showing the fraction (the
    /// fraction alone would leak roughly how much of the day is left).
    var isHidden: Bool { safeRemaining.hasPrefix("••") }
}

// MARK: - Metric picker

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
            safeRemaining: "£26.71", safeRemainingCompact: "£26", safeSubline: "of £43.08/day",
            ringFraction: 0.62, scoreValue: 72, streakDays: 14,
            nextBillMerchant: "Transfer to Savings", nextBillAmount: "£150.00",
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

// MARK: - The dial

/// Direction A's core: a ring sized to its container, with content centred in
/// the hole. `lineWidthRatio` is the hero's 12-in-160 stroke, so the widget
/// and the dashboard draw the same instrument at different sizes.
private struct Dial<Content: View>: View {
    let progress: Double
    let tone: Tone
    var lineWidthRatio: CGFloat = 12.0 / 160.0
    /// Gap between the ring and the tile edge, as a fraction of the side —
    /// the ring spans 89% of the tile (1 − 2×0.055). Flush-to-edge (the
    /// first build) read as cramped against the tile's rounded corners.
    var insetRatio: CGFloat = 0.055
    @ViewBuilder var content: () -> Content

    var body: some View {
        GeometryReader { geo in
            let outerSide = min(geo.size.width, geo.size.height)
            let inset = outerSide * insetRatio
            let side = outerSide - inset * 2
            let lw = side * lineWidthRatio
            ZStack {
                Circle().stroke(RING_TRACK, lineWidth: lw)
                Circle()
                    .trim(from: 0, to: min(1, max(0, progress)))
                    .stroke(
                        LinearGradient(
                            colors: [tone.from, tone.to],
                            startPoint: .topLeading,
                            endPoint: .bottomTrailing
                        ),
                        style: StrokeStyle(lineWidth: lw, lineCap: .round)
                    )
                    // The hero rotates the whole SVG -90°, so its gradient
                    // turns with it — rotating after the stroke matches that.
                    .rotationEffect(.degrees(-90))
                // Keep text clear of the stroke and its round caps.
                content().padding(lw * 1.45)
            }
            // Half the stroke sits outside the path, plus the deliberate gap
            // between ring and tile edge.
            .padding(lw / 2 + inset)
            .frame(width: geo.size.width, height: geo.size.height)
        }
    }
}

private struct MicroLabel: View {
    let text: String
    var color: Color = TEXT_MUTED
    var body: some View {
        Text(text.uppercased())
            .font(.system(size: 10, weight: .bold))
            .kerning(0.8)
            .foregroundStyle(color)
            .lineLimit(1)
            // 0.6 floor: the 0.8 tuned for English truncated longer locales
            // ("RESTE AUJOURD'HUI" ellipsized on the sim) — scaling to ~6pt
            // caps beats cutting the word.
            .minimumScaleFactor(0.6)
    }
}

// MARK: - Views

struct StashWidgetView: View {
    var entry: StashEntry
    @Environment(\.widgetFamily) private var family

    /// Tapping the widget lands where the metric can be ACTED on — the fix
    /// for "run an audit" being a dead end. Route groups strip from expo-router
    /// URLs, so /(tabs)/audit is stashai://audit.
    private var destination: URL? {
        let path: String
        switch entry.metric {
        case .safeToSpend: path = ""              // dashboard hero
        case .healthScore: path = "audit"         // run / see the audit
        case .streak: path = "quick-expense"      // keep the chain going → log
        case .nextBill: path = "billing"          // the bills tab
        }
        return URL(string: "stashai://\(path)")
    }

    var body: some View {
        Group {
            if let snap = entry.snapshot, !snap.isStale {
                switch family {
                case .accessoryCircular: circular(snap)
                default: small(snap)
                }
            } else {
                // A STALE snapshot still carries usable labels in the user's
                // language; only a missing one falls back to English.
                family == .accessoryCircular
                    ? AnyView(circularEmpty)
                    : AnyView(empty(entry.snapshot))
            }
        }
        // Stale/empty still deep-links per metric — "run an audit" must go to
        // the audit even (especially) when there is no score yet.
        .widgetURL(destination)
        .containerBackground(for: .widget) { TILE_BG }
    }

    // MARK: Empty / stale

    private func empty(_ snap: WidgetSnapshot?) -> some View {
        VStack(spacing: 12) {
            Image(systemName: "sparkles")
                .font(.system(size: 26, weight: .light))
                .foregroundStyle(Color(rgb: 0x374151))
            VStack(spacing: 4) {
                Text(snap?.labelOpenStash ?? "Open Stash")
                    .font(.system(size: 15, weight: .semibold))
                    .foregroundStyle(TEXT_MUTED)
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
                Text(snap?.labelOpenStashSub ?? "to refresh today's number")
                    .font(.system(size: 11, weight: .medium))
                    .foregroundStyle(TEXT_DIM)
                    .multilineTextAlignment(.center)
                    .lineLimit(2)
                    .minimumScaleFactor(0.7)
            }
        }
    }

    private var circularEmpty: some View {
        ZStack {
            AccessoryWidgetBackground()
            Image(systemName: "sparkles").font(.system(size: 18, weight: .light))
        }
    }

    // MARK: Lock Screen

    /// The system renders accessory widgets monochrome against the wallpaper,
    /// so Gauge's own capacity ring is used rather than the tinted dial — it
    /// picks up vibrancy correctly where a hand-drawn gradient would be
    /// flattened anyway.
    @ViewBuilder
    private func circular(_ snap: WidgetSnapshot) -> some View {
        switch entry.metric {
        case .safeToSpend:
            Gauge(value: snap.isHidden ? 0 : snap.ringFraction) {
                Text("SAFE")
            } currentValueLabel: {
                Text(snap.safeRemainingCompact)
                    .font(.system(size: 15, weight: .semibold))
                    .minimumScaleFactor(0.5)
                    .lineLimit(1)
            }
            .gaugeStyle(.accessoryCircularCapacity)
        case .healthScore:
            Gauge(value: max(0, Double(snap.scoreValue)) / 100) {
                Text("SCORE")
            } currentValueLabel: {
                Text(snap.scoreValue >= 0 ? "\(snap.scoreValue)" : "–")
                    .font(.system(size: 17, weight: .bold))
            }
            .gaugeStyle(.accessoryCircularCapacity)
        case .streak:
            ZStack {
                AccessoryWidgetBackground()
                VStack(spacing: 1) {
                    Image(systemName: "flame.fill").font(.system(size: 13))
                    Text("\(snap.streakDays)").font(.system(size: 16, weight: .bold))
                }
            }
        case .nextBill:
            ZStack {
                AccessoryWidgetBackground()
                VStack(spacing: 1) {
                    Image(systemName: "calendar").font(.system(size: 12))
                    Text(snap.nextBillMerchant.isEmpty ? "–" : snap.nextBillWhen)
                        .font(.system(size: 13, weight: .semibold))
                        .minimumScaleFactor(0.6)
                        .lineLimit(1)
                }
            }
        }
    }

    // MARK: Home screen (small)

    @ViewBuilder
    private func small(_ snap: WidgetSnapshot) -> some View {
        switch entry.metric {
        case .safeToSpend:
            let tone = snap.isHidden ? Tone.hidden : Tone.forProgress(snap.ringFraction)
            Dial(progress: snap.isHidden ? 1 : snap.ringFraction, tone: tone) {
                VStack(spacing: 1) {
                    MicroLabel(text: snap.labelLeftToday)
                    Text(snap.safeRemaining)
                        .font(.system(size: 28, weight: .bold))
                        .foregroundStyle(tone.text)
                        .minimumScaleFactor(0.45)
                        .lineLimit(1)
                    if !snap.safeSubline.isEmpty {
                        Text(snap.safeSubline)
                            .font(.system(size: 10, weight: .medium))
                            // The spent-out subline is the rebased plan
                            // ("From tomorrow: £39/day") — sky, matching the
                            // hero's note, because it is information about
                            // tomorrow and not a verdict on today.
                            .foregroundStyle(snap.ringFraction <= 0 ? Color(rgb: 0x38BDF8) : TEXT_MUTED)
                            .multilineTextAlignment(.center)
                            .minimumScaleFactor(0.6)
                            .lineLimit(2)
                            .padding(.top, 3)
                    }
                }
            }

        case .healthScore:
            let known = snap.scoreValue >= 0
            Dial(progress: known ? Double(snap.scoreValue) / 100 : 0, tone: .score) {
                VStack(spacing: 1) {
                    MicroLabel(text: snap.labelMoneyHealth)
                    Text(known ? "\(snap.scoreValue)" : "–")
                        .font(.system(size: 36, weight: .bold))
                        .foregroundStyle(known ? Tone.score.text : TEXT_MUTED)
                        .minimumScaleFactor(0.5)
                        .lineLimit(1)
                    Text(known ? snap.labelOutOf100 : snap.labelRunAudit)
                        .font(.system(size: 10, weight: .medium))
                        .foregroundStyle(TEXT_MUTED)
                        .lineLimit(1)
                        .minimumScaleFactor(0.7)
                        .padding(.top, 2)
                }
            }

        case .streak:
            // No ring: a streak has no ceiling to be a fraction of. The dots
            // are the last seven days — a streak of N means the most recent
            // min(N, 7) of them were all logged.
            VStack(spacing: 13) {
                Image(systemName: "flame.fill")
                    .font(.system(size: 30))
                    .foregroundStyle(FLAME)
                VStack(spacing: 2) {
                    Text("\(snap.streakDays)")
                        .font(.system(size: 40, weight: .bold))
                        .foregroundStyle(TEXT_BRIGHT)
                        .minimumScaleFactor(0.5)
                        .lineLimit(1)
                    MicroLabel(text: snap.streakDays == 1 ? snap.labelDayLogged : snap.labelDaysLogged, color: Color(rgb: 0x9CA3AF))
                }
                HStack(spacing: 5) {
                    ForEach(0..<7, id: \.self) { i in
                        Circle()
                            .fill(i < min(snap.streakDays, 7) ? FLAME : Color(rgb: 0x374151))
                            .frame(width: 6, height: 6)
                    }
                }
            }
            .padding(14)

        case .nextBill:
            VStack(alignment: .leading, spacing: 0) {
                MicroLabel(text: snap.labelNextBill)
                Spacer(minLength: 6)
                if snap.nextBillMerchant.isEmpty {
                    Text(snap.labelNoneTracked)
                        .font(.system(size: 16, weight: .semibold))
                        .foregroundStyle(TEXT_MUTED)
                } else {
                    Text(snap.nextBillMerchant)
                        .font(.system(size: 15, weight: .semibold))
                        .foregroundStyle(TEXT_BRIGHT)
                        .lineLimit(2)
                        .minimumScaleFactor(0.7)
                    if !snap.nextBillAmount.isEmpty {
                        Text(snap.nextBillAmount)
                            .font(.system(size: 24, weight: .bold))
                            .foregroundStyle(TEXT_BRIGHT)
                            .lineLimit(1)
                            .minimumScaleFactor(0.5)
                            .padding(.top, 4)
                    }
                }
                Spacer(minLength: 6)
                if !snap.nextBillWhen.isEmpty {
                    HStack(spacing: 6) {
                        Image(systemName: "calendar")
                            .font(.system(size: 11, weight: .semibold))
                        Text(snap.nextBillWhen)
                            .font(.system(size: 12, weight: .semibold))
                            .lineLimit(1)
                    }
                    .foregroundStyle(Color(rgb: 0x10B981))
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
            .padding(18)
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
        // Direction A needs the ring to reach the tile edge; the default
        // system margins would inset it into a small disc in the middle.
        .contentMarginsDisabled()
    }
}

@main
struct StashWidgetBundle: WidgetBundle {
    var body: some Widget {
        StashWidget()
    }
}
