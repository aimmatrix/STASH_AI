// StashWidget — Lock Screen (circular / rectangular / inline) + Home Screen
// (small / medium) widget.
//
// Design: "Direction A — Dial" (design canvas, 2026-08-23). The RING is the
// widget: it fills the tile, the label and caption live inside it, and nothing
// competes with the number. Geometry is lifted from the dashboard hero
// (components/BalanceHeader.tsx) rather than approximated — a 12/160 stroke
// (7.5% of the diameter), starting at twelve o'clock, draining clockwise,
// through the same four tone gradients — so the widget and the hero read as
// one instrument. The medium tile keeps that dial as its hero and adds the
// other three metrics as a column beside it; the Lock Screen families use the
// system's own gauges, which pick up vibrancy where a hand-drawn gradient
// would be flattened anyway.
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
// Privacy — two independent layers:
//   1. Every safe-to-spend figure is `.privacySensitive()`, so iOS redacts it
//      on the Lock Screen / in StandBy while the phone is locked whenever the
//      user has turned off Settings → Face ID & Passcode → Lock Screen Widgets.
//   2. "Private widgets" (lib/widgetPrivacy.ts, snapshot.privateMode) masks the
//      MONEY metrics as •••• with a "Tap to reveal" hint. Tapping opens
//      stashai://widget-reveal, the app authenticates (Face ID) and writes a
//      reveal deadline under REVEAL_KEY; the timeline below turns that into
//      two entries — real figures now, masked again at the deadline — so the
//      widget re-hides itself on WidgetKit's clock with the app asleep. The
//      bill names/dates, streak and score remain visible: when a
//      bill lands is not a money figure, and hiding it would be misinformation.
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
/// Epoch-seconds string written by lib/widgetPrivacy.ts grantWidgetReveal().
private let REVEAL_KEY = "widget_reveal_until_v1"
/// JS grants 10s; anything longer is a skewed clock, and a skewed clock must
/// never leave money on the Home Screen. Clamp, don't trust.
private let REVEAL_MAX_SECONDS: Double = 10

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
private let EMERALD = Color(rgb: 0x10B981)
private let SKY = Color(rgb: 0x38BDF8)

private struct Tone {
    let from: Color
    let to: Color
    let text: Color

    /// The hero's exact ladder: amber below 0.4, red below 0.15, and a
    /// distinct grey "you're at the line" state at zero — never red for
    /// merely reaching the limit.
    /// `accent` is the user's picked hero colour (lib/safeToSpendColor.ts),
    /// 0 = default. It replaces ONLY the healthy emerald — amber/red/grey
    /// are warnings and never customisable, exactly as in BalanceHeader.
    static func forProgress(_ p: Double, accent: UInt32 = 0) -> Tone {
        if p <= 0 { return Tone(from: Color(rgb: 0x4B5563), to: Color(rgb: 0x6B7280), text: Color(rgb: 0x9CA3AF)) }
        if p < 0.15 { return Tone(from: Color(rgb: 0x7F1D1D), to: Color(rgb: 0xEF4444), text: Color(rgb: 0xEF4444)) }
        if p < 0.40 { return Tone(from: Color(rgb: 0xB45309), to: Color(rgb: 0xFBBF24), text: Color(rgb: 0xFBBF24)) }
        if accent != 0 { return Tone(from: Color(rgb: darken(accent, 0.6)), to: Color(rgb: accent), text: Color(rgb: accent)) }
        return Tone(from: Color(rgb: 0x0B8C63), to: Color(rgb: 0x34D8A4), text: Color(rgb: 0x10B981))
    }

    /// Full, non-draining SOLID identity ring for a single account — the
    /// exact colour the hero resolved for that page (JS writes it: type
    /// colour, the user's accent, or red when overdrawn).
    static func account(_ a: WidgetAccount) -> Tone {
        let c: UInt32 = a.color != 0 ? a.color : (a.overdrawn ? 0xF87171 : 0x38BDF8)
        return Tone(from: Color(rgb: c), to: Color(rgb: c), text: Color(rgb: a.overdrawn ? 0xF87171 : 0xE8EDF4))
    }

    /// Same channel scaling as lib/safeToSpendColor.ts darkenHex.
    private static func darken(_ rgb: UInt32, _ f: Double) -> UInt32 {
        func ch(_ shift: UInt32) -> UInt32 { UInt32((Double((rgb >> shift) & 0xFF) * f).rounded()) }
        return (ch(16) << 16) | (ch(8) << 8) | ch(0)
    }

    /// Sky, not emerald: a score is not spendable money, and the colour is
    /// what keeps the two apart at a glance.
    static let score = Tone(from: Color(rgb: 0x0369A1), to: Color(rgb: 0x38BDF8), text: Color(rgb: 0x38BDF8))
    /// Solid grey, full ring — the app's balance-hidden / private state.
    /// The streak's unlit-dot grey, a step down from TEXT_DIM: private is the
    /// DEFAULT now, so this ring is what most Home Screens show all day. It
    /// should read as the tile's own chrome, not as a figure worth squinting at.
    static let hidden = Tone(from: Color(rgb: 0x374151), to: Color(rgb: 0x374151), text: TEXT_MUTED)
}

// MARK: - Snapshot (written by lib/widgetSnapshot.ts)

/// One linked account's figure — the hero pager's account page.
struct WidgetAccount {
    var id: String
    var label: String
    var safeRemaining: String
    var safeRemainingCompact: String
    var safeSubline: String
    var overdrawn: Bool
    var color: UInt32                // 0xRRGGBB identity ring; 0 = fallback
}

struct WidgetSnapshot {
    var safeRemaining: String        // "£38.20"
    var safeRemainingCompact: String // "£38" — floored, Lock Screen only
    var safeSubline: String          // "of £43/day" | "From tomorrow: £39/day"
    var ringFraction: Double         // 0…1 of this week's allowance left
    var toneFraction: Double         // 0…1 the ring's colour reads (a week: left against an even week's pace)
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
    var labelLeftToday = "Left this week"
    var labelMoneyHealth = "Money health"
    var labelOutOf100 = "out of 100"
    var labelRunAudit = "run an audit"
    var labelDayLogged = "day logged"
    var labelDaysLogged = "days logged"
    var labelNextBill = "Next bill"
    var labelNoneTracked = "None tracked"
    var labelOpenStash = "Open Stash"
    var labelOpenStashSub = "to refresh this week's number"
    var labelAllAccounts = "All accounts"
    var labelTapToReveal = "Tap to reveal"
    /// "Private widgets" preference (lib/widgetPrivacy.ts): mask the money
    /// metrics unless the entry sits inside a reveal window.
    var privateMode = true
    /// User-picked hero colour as 0xRRGGBB; 0 = default emerald.
    var accent: UInt32 = 0
    /// Per-account pages (empty when no bank is linked). "total" is the
    /// budget figure and is always listed first by JS when present.
    var accounts: [WidgetAccount] = []
    /// LOCAL calendar day ("YYYY-MM-DD") the figures were written for. "" =
    /// a pre-upgrade snapshot: only the 48h rule applies to it.
    var dayKey = ""
    var updatedAt: Double            // epoch seconds

    func account(_ id: String?) -> WidgetAccount? {
        guard let id, id != "total" else { return nil }
        return accounts.first { $0.id == id }
    }

    /// "#RRGGBB" → 0xRRGGBB; anything else → 0 (= use the default).
    static func hex(_ raw: String) -> UInt32 {
        let h = raw.replacingOccurrences(of: "#", with: "")
        return h.count == 6 ? (UInt32(h, radix: 16) ?? 0) : 0
    }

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
            // A snapshot written before toneFraction existed colours by the fill, as before.
            toneFraction: min(1, max(0, dict["toneFraction"] == nil ? n("ringFraction") : n("toneFraction"))),
            scoreValue: dict["scoreValue"] == nil ? -1 : Int(n("scoreValue")),
            streakDays: Int(n("streakDays")),
            nextBillMerchant: s("nextBillMerchant"),
            nextBillAmount: s("nextBillAmount"),
            nextBillWhen: s("nextBillWhen"),
            labelLeftToday: t("labelLeftToday", "Left this week"),
            labelMoneyHealth: t("labelMoneyHealth", "Money health"),
            labelOutOf100: t("labelOutOf100", "out of 100"),
            labelRunAudit: t("labelRunAudit", "run an audit"),
            labelDayLogged: t("labelDayLogged", "day logged"),
            labelDaysLogged: t("labelDaysLogged", "days logged"),
            labelNextBill: t("labelNextBill", "Next bill"),
            labelNoneTracked: t("labelNoneTracked", "None tracked"),
            labelOpenStash: t("labelOpenStash", "Open Stash"),
            labelOpenStashSub: t("labelOpenStashSub", "to refresh this week's number"),
            labelAllAccounts: t("labelAllAccounts", "All accounts"),
            labelTapToReveal: t("labelTapToReveal", "Tap to reveal"),
            // JSON true/false decodes as NSNumber; a pre-upgrade snapshot has
            // no key at all → not private.
            privateMode: (dict["privateMode"] as? NSNumber)?.boolValue ?? true,
            accent: hex(s("accentColor")),
            accounts: ((dict["accounts"] as? [[String: Any]]) ?? []).compactMap { a in
                guard let id = a["id"] as? String, let label = a["label"] as? String else { return nil }
                return WidgetAccount(
                    id: id,
                    label: label,
                    safeRemaining: a["safeRemaining"] as? String ?? "",
                    safeRemainingCompact: a["safeRemainingCompact"] as? String ?? "",
                    safeSubline: a["safeSubline"] as? String ?? "",
                    overdrawn: (a["overdrawn"] as? Bool) ?? false,
                    color: WidgetSnapshot.hex(a["color"] as? String ?? ""))
            },
            dayKey: s("dayKey"),
            updatedAt: n("updatedAt")
        )
    }

    /// Reveal deadline (epoch seconds) written by grantWidgetReveal(); 0 = none.
    /// Stored as a STRING (same setString contract as the snapshot).
    static func loadRevealUntil() -> Double {
        guard let defaults = UserDefaults(suiteName: APP_GROUP) else { return 0 }
        if let raw = defaults.string(forKey: REVEAL_KEY), let v = Double(raw) { return v }
        return defaults.double(forKey: REVEAL_KEY)
    }

    var isStale: Bool {
        updatedAt <= 0 ||
        Date().timeIntervalSince1970 - updatedAt > SNAPSHOT_STALE_HOURS * 3600
    }

    /// The figures belong to one local day (even the weekly one moves with it). When the day being rendered is not
    /// the day the figures were written for, show the neutral "Open Stash" state
    /// rather than yesterday's number (audit B4). `date` is the ENTRY's date, so
    /// the midnight entry below renders deterministically on WidgetKit's clock.
    func isStaleForDay(of date: Date) -> Bool {
        if isStale { return true }
        return !dayKey.isEmpty && dayKey != WidgetSnapshot.dayKey(for: date)
    }

    /// The key JS writes is a GREGORIAN local day (lib/localDay.ts localDayKey).
    /// Calendar.current follows the device's calendar (Buddhist, Hijri, Persian,
    /// Japanese...), whose year/month/day never match, so on those devices the
    /// widget said "Open Stash" all day. Build the key from a Gregorian calendar
    /// pinned to the device time zone; the midnight arithmetic elsewhere keeps
    /// Calendar.current (a day boundary is the same instant in every calendar).
    static func dayKey(for date: Date) -> String {
        var gregorian = Calendar(identifier: .gregorian)
        gregorian.timeZone = TimeZone.current
        let c = gregorian.dateComponents([.year, .month, .day], from: date)
        return String(format: "%04d-%02d-%02d", c.year ?? 0, c.month ?? 0, c.day ?? 0)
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
        .safeToSpend: "Safe to spend this week",
        .healthScore: "Money health score",
        .streak: "Logging streak",
        .nextBill: "Next bill",
    ]

    /// Order of the medium tile's side column (the hero metric is skipped).
    static let statOrder: [StashMetric] = [.nextBill, .streak, .healthScore, .safeToSpend]
}

/// A linked account the "Safe to spend this week" metric can be scoped to.
/// Options come from the snapshot the app wrote, so the Edit Widget picker
/// lists exactly the accounts the hero pager shows. "total" = the budget.
struct StashAccountEntity: AppEntity {
    let id: String
    let label: String

    static var typeDisplayRepresentation = TypeDisplayRepresentation(name: "Account")
    static var defaultQuery = StashAccountQuery()

    var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(label)") }

    static func total(_ snap: WidgetSnapshot?) -> StashAccountEntity {
        StashAccountEntity(id: "total", label: snap?.labelAllAccounts ?? "All accounts")
    }

    static func all() -> [StashAccountEntity] {
        let snap = WidgetSnapshot.load()
        let accounts = (snap?.accounts ?? []).map { StashAccountEntity(id: $0.id, label: $0.label) }
        // JS lists "total" first when there are 2+ pages; a single linked
        // account has no total page, so add one so the budget stays pickable.
        return accounts.contains { $0.id == "total" } ? accounts : [total(snap)] + accounts
    }
}

struct StashAccountQuery: EntityQuery {
    func entities(for identifiers: [String]) async throws -> [StashAccountEntity] {
        StashAccountEntity.all().filter { identifiers.contains($0.id) }
    }
    func suggestedEntities() async throws -> [StashAccountEntity] { StashAccountEntity.all() }
    func defaultResult() async -> StashAccountEntity? { StashAccountEntity.total(WidgetSnapshot.load()) }
}

struct StashWidgetConfigIntent: WidgetConfigurationIntent {
    static var title: LocalizedStringResource = "Stash Widget"
    static var description = IntentDescription("Choose what this widget shows.")

    @Parameter(title: "Shows", default: .safeToSpend)
    var metric: StashMetric

    /// Only read by the safe-to-spend metric. nil / "total" = the budget.
    @Parameter(title: "Account")
    var account: StashAccountEntity?

    /// The Account row only appears in Edit Widget when it applies.
    static var parameterSummary: some ParameterSummary {
        When(\.$metric, .equalTo, StashMetric.safeToSpend) {
            Summary { \.$metric; \.$account }
        } otherwise: {
            Summary { \.$metric }
        }
    }
}

// MARK: - Timeline

struct StashEntry: TimelineEntry {
    let date: Date
    let metric: StashMetric
    let snapshot: WidgetSnapshot?
    var accountId: String? = nil
    /// Inside a reveal window (private widgets): show the real money.
    var revealed: Bool = false

    /// The picked account's page, or nil for the budget total (also nil when
    /// the account has since been unlinked — the widget falls back to total
    /// rather than showing a stale figure).
    var account: WidgetAccount? { snapshot?.account(accountId) }

    /// Money masked by the PRIVATE-WIDGETS preference for this entry. Distinct
    /// from snapshot.isHidden (the eye toggle), which JS masks at the source.
    var isPrivate: Bool { (snapshot?.privateMode ?? false) && !revealed }
}

struct StashProvider: AppIntentTimelineProvider {
    func placeholder(in context: Context) -> StashEntry {
        StashEntry(date: Date(), metric: .safeToSpend, snapshot: WidgetSnapshot(
            safeRemaining: "£26.71", safeRemainingCompact: "£26", safeSubline: "of £43.08/day",
            ringFraction: 0.62, toneFraction: 0.62, scoreValue: 72, streakDays: 14,
            nextBillMerchant: "Transfer to Savings", nextBillAmount: "£150.00",
            nextBillWhen: "Tue", updatedAt: Date().timeIntervalSince1970))
    }

    /// Reveal deadline, clamped so a skewed clock can't pin money on screen.
    private func revealDeadline(_ snap: WidgetSnapshot?, now: Date) -> Date? {
        guard let snap, snap.privateMode else { return nil }
        let until = WidgetSnapshot.loadRevealUntil()
        let remaining = until - now.timeIntervalSince1970
        // Reject skewed/future deadlines instead of renewing a clamped window
        // on every timeline reload after the device clock moves backwards.
        guard remaining > 0, remaining <= REVEAL_MAX_SECONDS else { return nil }
        return Date(timeIntervalSince1970: until)
    }

    func snapshot(for configuration: StashWidgetConfigIntent, in context: Context) async -> StashEntry {
        let snap = WidgetSnapshot.load()
        let now = Date()
        return StashEntry(date: now, metric: configuration.metric, snapshot: snap,
                          accountId: configuration.account?.id,
                          revealed: revealDeadline(snap, now: now) != nil)
    }

    func timeline(for configuration: StashWidgetConfigIntent, in context: Context) async -> Timeline<StashEntry> {
        let snap = WidgetSnapshot.load()
        let now = Date()
        func entry(_ date: Date, revealed: Bool) -> StashEntry {
            StashEntry(date: date, metric: configuration.metric, snapshot: snap,
                       accountId: configuration.account?.id, revealed: revealed)
        }
        // Private widgets: a granted reveal is TWO entries — the real figures
        // now, masked again at the deadline — so the widget re-hides itself on
        // WidgetKit's clock with the app asleep. No window → one masked entry.
        var entries: [StashEntry]
        if let deadline = revealDeadline(snap, now: now) {
            entries = [entry(now, revealed: true), entry(deadline, revealed: false)]
        } else {
            entries = [entry(now, revealed: false)]
        }
        // The day-keyed figures roll at LOCAL midnight: add an entry there so the widget
        // flips to the neutral "Open Stash" state on WidgetKit's clock even with
        // the app asleep (StashWidgetView compares the snapshot's dayKey with
        // this entry's date). Audit B4.
        let midnight = Calendar.current.startOfDay(for: now)
        if let nextMidnight = Calendar.current.date(byAdding: .day, value: 1, to: midnight) {
            entries.append(entry(nextMidnight, revealed: false))
        }
        // Data changes only when the app writes (it calls reloadWidget then);
        // the 4h refresh exists purely to re-evaluate staleness.
        let next = Calendar.current.date(byAdding: .hour, value: 4, to: now) ?? now.addingTimeInterval(4 * 3600)
        return Timeline(entries: entries, policy: .after(next))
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
                    // iOS 18 tinted Home Screens: the progress arc takes the
                    // user's tint; the track and chrome stay monochrome.
                    .widgetAccentable()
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

/// The private-widgets affordance under a masked figure: the pre-translated
/// "Tap to reveal", and nothing else. The •••• above it already says the
/// figure is hidden — a lock glyph beside those words said it a second time,
/// which is three marks (dots, lock, words) for one idea on a tile the size
/// of an app icon.
private struct RevealHint: View {
    let text: String
    var color: Color = TEXT_MUTED
    var size: CGFloat = 10
    var body: some View {
        Text(text)
            .font(.system(size: size, weight: .medium))
            .lineLimit(1)
            .minimumScaleFactor(0.6)
            .foregroundStyle(color)
    }
}

// MARK: - Views

struct StashWidgetView: View {
    var entry: StashEntry
    @Environment(\.widgetFamily) private var family

    /// Tapping the widget lands where the metric can be ACTED on — the fix
    /// for "run an audit" being a dead end. Route groups strip from expo-router
    /// URLs, so /(tabs)/audit is stashai://audit.
    ///
    /// A MASKED private figure lands on the reveal route instead: the app
    /// authenticates, opens a 10s window (lib/widgetPrivacy.ts) and continues
    /// to the hero — one tap, one Face ID, and the widget shows the number.
    private var destination: URL? {
        let path: String
        switch entry.metric {
        case .safeToSpend: path = entry.isPrivate ? "widget-reveal" : ""   // dashboard hero
        case .healthScore: path = "audit"         // run / see the audit
        case .streak: path = "quick-expense"      // keep the chain going → log
        case .nextBill: path = entry.isPrivate ? "widget-reveal" : "billing"
        }
        return URL(string: "stashai://\(path)")
    }

    var body: some View {
        Group {
            if let snap = entry.snapshot, !snap.isStaleForDay(of: entry.date) {
                switch family {
                case .accessoryCircular: circular(snap)
                case .accessoryRectangular: rectangular(snap)
                case .accessoryInline: inline(snap)
                case .systemMedium: medium(snap)
                default: small(snap)
                }
            } else {
                // A STALE snapshot still carries usable labels in the user's
                // language; only a missing one falls back to English.
                switch family {
                case .accessoryCircular: AnyView(circularEmpty)
                case .accessoryRectangular: AnyView(rectangularEmpty(entry.snapshot))
                case .accessoryInline: AnyView(inlineEmpty(entry.snapshot))
                default: AnyView(empty(entry.snapshot))
                }
            }
        }
        // Stale/empty still deep-links per metric — "run an audit" must go to
        // the audit even (especially) when there is no score yet.
        .widgetURL(destination)
        .containerBackground(for: .widget) { TILE_BG }
    }

    // MARK: Money helpers (eye toggle + private widgets)

    /// Masked by EITHER layer: the eye (JS wrote ••••) or private mode outside
    /// a reveal window. Drives the grey ring and the zeroed gauges.
    private func moneyMasked(_ snap: WidgetSnapshot) -> Bool { snap.isHidden || entry.isPrivate }

    private func moneyText(_ snap: WidgetSnapshot, _ acc: WidgetAccount?) -> String {
        entry.isPrivate ? "••••" : (acc?.safeRemaining ?? snap.safeRemaining)
    }

    private func moneyCompact(_ snap: WidgetSnapshot, _ acc: WidgetAccount?) -> String {
        entry.isPrivate ? "••" : (acc?.safeRemainingCompact ?? snap.safeRemainingCompact)
    }

    /// A bill's date/name remain useful while its monetary amount is private.
    private func billMoneyText(_ snap: WidgetSnapshot) -> String {
        entry.isPrivate && !snap.nextBillAmount.isEmpty ? "••••" : snap.nextBillAmount
    }

    /// In the medium tile's column the amount is a caption beside the day, so
    /// masking it there is a SECOND •••• on a tile that already carries one
    /// under the dial. Private mode leaves it out instead: "giffgaff · Sun"
    /// still answers what lands and when, which is what the row is for.
    private func billCaptionAmount(_ snap: WidgetSnapshot) -> String {
        entry.isPrivate ? "" : snap.nextBillAmount
    }

    /// The subline leaks the daily budget, so private mode drops it too.
    private func moneySubline(_ snap: WidgetSnapshot, _ acc: WidgetAccount?) -> String {
        entry.isPrivate ? "" : (acc?.safeSubline ?? snap.safeSubline)
    }

    /// One place resolves the safe-to-spend tone: grey when masked, the
    /// account's identity colour on an account page, else the hero ladder
    /// with the user's accent swapped in for the healthy band only.
    private func moneyTone(_ snap: WidgetSnapshot, _ acc: WidgetAccount?) -> Tone {
        if moneyMasked(snap) { return .hidden }
        if let acc { return .account(acc) }
        return .forProgress(snap.toneFraction, accent: snap.accent)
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
                Text(snap?.labelOpenStashSub ?? "to refresh this week's number")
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

    private func rectangularEmpty(_ snap: WidgetSnapshot?) -> some View {
        HStack(spacing: 8) {
            Image(systemName: "sparkles").font(.system(size: 18, weight: .light))
            VStack(alignment: .leading, spacing: 1) {
                Text(snap?.labelOpenStash ?? "Open Stash")
                    .font(.system(size: 14, weight: .semibold))
                    .lineLimit(1)
                Text(snap?.labelOpenStashSub ?? "to refresh this week's number")
                    .font(.system(size: 11, weight: .medium))
                    .foregroundStyle(.secondary)
                    .lineLimit(2)
                    .minimumScaleFactor(0.7)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func inlineEmpty(_ snap: WidgetSnapshot?) -> some View {
        Text("\(Image(systemName: "sparkles")) \(snap?.labelOpenStash ?? "Open Stash")")
    }

    // MARK: Lock Screen — circular

    /// The system renders accessory widgets monochrome against the wallpaper,
    /// so Gauge's own capacity ring is used rather than the tinted dial — it
    /// picks up vibrancy correctly where a hand-drawn gradient would be
    /// flattened anyway.
    @ViewBuilder
    private func circular(_ snap: WidgetSnapshot) -> some View {
        switch entry.metric {
        case .safeToSpend:
            let acc = entry.account
            let masked = moneyMasked(snap)
            Gauge(value: masked ? 0 : (acc != nil ? 1 : snap.ringFraction)) {
                Text("SAFE")
            } currentValueLabel: {
                if entry.isPrivate {
                    Image(systemName: "lock.fill").font(.system(size: 14, weight: .semibold))
                } else {
                    Text(acc?.safeRemainingCompact ?? snap.safeRemainingCompact)
                        .font(.system(size: 15, weight: .semibold))
                        .minimumScaleFactor(0.5)
                        .lineLimit(1)
                }
            }
            .gaugeStyle(.accessoryCircularCapacity)
            // The whole gauge, not just the number: the arc alone says how
            // much of the day is left.
            .privacySensitive()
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

    // MARK: Lock Screen — rectangular

    @ViewBuilder
    private func rectangular(_ snap: WidgetSnapshot) -> some View {
        switch entry.metric {
        case .safeToSpend:
            let acc = entry.account
            let subline = moneySubline(snap, acc)
            VStack(alignment: .leading, spacing: 2) {
                MicroLabel(text: acc?.label ?? snap.labelLeftToday, color: .secondary)
                Text(moneyText(snap, acc))
                    .font(.system(size: 20, weight: .bold))
                    .lineLimit(1)
                    .minimumScaleFactor(0.6)
                    .privacySensitive()
                    .widgetAccentable()
                if entry.isPrivate {
                    RevealHint(text: snap.labelTapToReveal, color: .secondary)
                } else if !subline.isEmpty {
                    Text(subline)
                        .font(.system(size: 11, weight: .medium))
                        .foregroundStyle(.secondary)
                        .lineLimit(1)
                        .minimumScaleFactor(0.7)
                        .privacySensitive()
                }
                // The budget's drain, as a bar. Account pages have no budget
                // to be a fraction of, and a masked figure must not leak it.
                if acc == nil && !moneyMasked(snap) {
                    Gauge(value: snap.ringFraction) { EmptyView() }
                        .gaugeStyle(.accessoryLinearCapacity)
                        .privacySensitive()
                        .widgetAccentable()
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)

        case .healthScore:
            let known = snap.scoreValue >= 0
            VStack(alignment: .leading, spacing: 2) {
                MicroLabel(text: snap.labelMoneyHealth, color: .secondary)
                HStack(alignment: .firstTextBaseline, spacing: 5) {
                    Text(known ? "\(snap.scoreValue)" : "–")
                        .font(.system(size: 22, weight: .bold))
                        .widgetAccentable()
                    Text(known ? snap.labelOutOf100 : snap.labelRunAudit)
                        .font(.system(size: 11, weight: .medium))
                        .foregroundStyle(.secondary)
                        .lineLimit(1)
                        .minimumScaleFactor(0.7)
                }
                Gauge(value: known ? Double(snap.scoreValue) / 100 : 0) { EmptyView() }
                    .gaugeStyle(.accessoryLinearCapacity)
                    .widgetAccentable()
            }
            .frame(maxWidth: .infinity, alignment: .leading)

        case .streak:
            HStack(spacing: 10) {
                Image(systemName: "flame.fill")
                    .font(.system(size: 24))
                    .widgetAccentable()
                VStack(alignment: .leading, spacing: 2) {
                    HStack(alignment: .firstTextBaseline, spacing: 4) {
                        Text("\(snap.streakDays)")
                            .font(.system(size: 22, weight: .bold))
                        Text(snap.streakDays == 1 ? snap.labelDayLogged : snap.labelDaysLogged)
                            .font(.system(size: 11, weight: .medium))
                            .foregroundStyle(.secondary)
                            .lineLimit(1)
                            .minimumScaleFactor(0.7)
                    }
                    // Last seven days, as on the small tile.
                    HStack(spacing: 4) {
                        ForEach(0..<7, id: \.self) { i in
                            Circle()
                                .fill(i < min(snap.streakDays, 7) ? Color.primary : Color.primary.opacity(0.25))
                                .frame(width: 5, height: 5)
                        }
                    }
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)

        case .nextBill:
            VStack(alignment: .leading, spacing: 2) {
                MicroLabel(text: snap.labelNextBill, color: .secondary)
                if snap.nextBillMerchant.isEmpty {
                    Text(snap.labelNoneTracked)
                        .font(.system(size: 15, weight: .semibold))
                        .foregroundStyle(.secondary)
                } else {
                    Text(snap.nextBillMerchant)
                        .font(.system(size: 15, weight: .semibold))
                        .lineLimit(1)
                        .minimumScaleFactor(0.7)
                    HStack(spacing: 5) {
                        if !snap.nextBillAmount.isEmpty {
                            Text(billMoneyText(snap)).privacySensitive().font(.system(size: 13, weight: .semibold))
                        }
                        if !snap.nextBillWhen.isEmpty {
                            Text("\(Image(systemName: "calendar")) \(snap.nextBillWhen)")
                                .font(.system(size: 12, weight: .medium))
                                .foregroundStyle(.secondary)
                        }
                    }
                    .lineLimit(1)
                    .minimumScaleFactor(0.7)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }

    // MARK: Lock Screen — inline (one line above the clock)

    @ViewBuilder
    private func inline(_ snap: WidgetSnapshot) -> some View {
        switch entry.metric {
        case .safeToSpend:
            let acc = entry.account
            let label = acc?.label ?? snap.labelLeftToday
            if entry.isPrivate {
                Text("\(Image(systemName: "lock.fill")) •••• · \(label)")
            } else {
                Text("\(Image(systemName: "circle.circle")) \(acc?.safeRemaining ?? snap.safeRemaining) · \(label)")
                    .privacySensitive()
            }
        case .healthScore:
            if snap.scoreValue >= 0 {
                Text("\(Image(systemName: "waveform.path.ecg")) \(snap.scoreValue) \(snap.labelOutOf100) · \(snap.labelMoneyHealth)")
            } else {
                Text("\(Image(systemName: "waveform.path.ecg")) \(snap.labelMoneyHealth) · \(snap.labelRunAudit)")
            }
        case .streak:
            Text("\(Image(systemName: "flame.fill")) \(snap.streakDays) \(snap.streakDays == 1 ? snap.labelDayLogged : snap.labelDaysLogged)")
        case .nextBill:
            if snap.nextBillMerchant.isEmpty {
                Text("\(Image(systemName: "calendar")) \(snap.labelNextBill): \(snap.labelNoneTracked)")
            } else {
                Text("\(Image(systemName: "calendar")) \(snap.nextBillMerchant) \(billMoneyText(snap)) · \(snap.nextBillWhen)")
            }
        }
    }

    // MARK: Home screen — small

    @ViewBuilder
    private func small(_ snap: WidgetSnapshot) -> some View {
        switch entry.metric {
        case .safeToSpend:
            let acc = entry.account
            let tone = moneyTone(snap, acc)
            // An account page is a full identity ring (no budget to drain);
            // so is a masked figure (the fraction alone would leak the day).
            let progress = moneyMasked(snap) || acc != nil ? 1 : snap.ringFraction
            let subline = moneySubline(snap, acc)
            Dial(progress: progress, tone: tone) {
                VStack(spacing: 1) {
                    MicroLabel(text: acc?.label ?? snap.labelLeftToday)
                    Text(moneyText(snap, acc))
                        .font(.system(size: 28, weight: .bold))
                        .foregroundStyle(tone.text)
                        .minimumScaleFactor(0.45)
                        .lineLimit(1)
                        .privacySensitive()
                        .widgetAccentable()
                    if entry.isPrivate {
                        RevealHint(text: snap.labelTapToReveal)
                            .padding(.top, 3)
                    } else if !subline.isEmpty {
                        Text(subline)
                            .font(.system(size: 10, weight: .medium))
                            // The spent-out subline is the rebased plan
                            // ("From tomorrow: £39/day") — sky, matching the
                            // hero's note, because it is information about
                            // tomorrow and not a verdict on today.
                            .foregroundStyle(acc == nil && snap.ringFraction <= 0 ? SKY : TEXT_MUTED)
                            .multilineTextAlignment(.center)
                            .minimumScaleFactor(0.6)
                            .lineLimit(2)
                            .padding(.top, 3)
                            .privacySensitive()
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
                        .widgetAccentable()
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
                    .widgetAccentable()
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
                .widgetAccentable()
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
                        Text(billMoneyText(snap)).privacySensitive()
                            .font(.system(size: 24, weight: .bold))
                            .foregroundStyle(TEXT_BRIGHT)
                            .lineLimit(1)
                            .minimumScaleFactor(0.5)
                            .padding(.top, 4)
                            .widgetAccentable()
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
                    .foregroundStyle(EMERALD)
                    .widgetAccentable()
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
            .padding(18)
        }
    }

    // MARK: Home screen — medium

    /// The picked metric's small tile as the hero (square, left) with the
    /// other three metrics as a column beside it — the whole dashboard strip
    /// in one glance. Masking flows through unchanged: a private safe-to-
    /// spend is •••• wherever it appears, the bill/streak/score never are.
    private func medium(_ snap: WidgetSnapshot) -> some View {
        HStack(spacing: 12) {
            small(snap)
                .aspectRatio(1, contentMode: .fit)
            statColumn(snap)
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        }
        .padding(.vertical, 10)
        .padding(.leading, 6)
        .padding(.trailing, 14)
    }

    private var sideMetrics: [StashMetric] {
        StashMetric.statOrder.filter { $0 != entry.metric }
    }

    /// No rules between the rows: the icon column and the small-caps labels
    /// already separate them, and three hairlines on a tile this size read as
    /// a table when the point is a glance.
    private func statColumn(_ snap: WidgetSnapshot) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            ForEach(sideMetrics, id: \.rawValue) { metric in
                statRow(metric, snap)
                    .frame(maxHeight: .infinity)
            }
        }
    }

    @ViewBuilder
    private func statRow(_ metric: StashMetric, _ snap: WidgetSnapshot) -> some View {
        switch metric {
        case .nextBill:
            let tracked = !snap.nextBillMerchant.isEmpty
            StatRow(
                icon: "calendar", iconColor: EMERALD,
                label: snap.labelNextBill,
                value: tracked ? snap.nextBillMerchant : snap.labelNoneTracked,
                valueColor: tracked ? TEXT_BRIGHT : TEXT_MUTED,
                caption: tracked ? [billCaptionAmount(snap), snap.nextBillWhen].filter { !$0.isEmpty }.joined(separator: " · ") : ""
            )
        case .streak:
            StatRow(
                icon: "flame.fill", iconColor: FLAME,
                label: snap.streakDays == 1 ? snap.labelDayLogged : snap.labelDaysLogged,
                value: "\(snap.streakDays)",
                valueColor: TEXT_BRIGHT,
                caption: ""
            )
        case .healthScore:
            let known = snap.scoreValue >= 0
            StatRow(
                icon: "waveform.path.ecg", iconColor: Tone.score.text,
                label: snap.labelMoneyHealth,
                value: known ? "\(snap.scoreValue)" : "–",
                valueColor: known ? TEXT_BRIGHT : TEXT_MUTED,
                caption: known ? snap.labelOutOf100 : snap.labelRunAudit
            )
        case .safeToSpend:
            // Only reached when another metric is the hero. Same masking
            // rules as the dial: •••• + lock under private mode.
            let acc = entry.account
            let tone = moneyTone(snap, acc)
            StatRow(
                icon: "circle.circle", iconColor: tone.text,
                label: acc?.label ?? snap.labelLeftToday,
                value: moneyText(snap, acc),
                valueColor: moneyMasked(snap) ? TEXT_MUTED : TEXT_BRIGHT,
                caption: moneySubline(snap, acc),
                revealHint: entry.isPrivate ? snap.labelTapToReveal : nil,
                sensitive: true
            )
        }
    }
}

/// One line of the medium tile's side column: icon, small-caps label, value
/// and an optional caption (or the private-mode reveal hint).
private struct StatRow: View {
    let icon: String
    let iconColor: Color
    let label: String
    let value: String
    let valueColor: Color
    let caption: String
    var revealHint: String? = nil
    /// Safe-to-spend money: `.privacySensitive()` so the Lock Screen /
    /// StandBy redaction applies to it and nothing else in the column.
    var sensitive: Bool = false

    var body: some View {
        HStack(spacing: 10) {
            Image(systemName: icon)
                .font(.system(size: 14, weight: .semibold))
                .foregroundStyle(iconColor)
                .frame(width: 20)
                .widgetAccentable()
            VStack(alignment: .leading, spacing: 1) {
                MicroLabel(text: label)
                HStack(alignment: .firstTextBaseline, spacing: 5) {
                    Text(value)
                        .font(.system(size: 15, weight: .semibold))
                        .foregroundStyle(valueColor)
                        .lineLimit(1)
                        .minimumScaleFactor(0.7)
                        .privacySensitive(sensitive)
                    if let revealHint {
                        RevealHint(text: revealHint, size: 10)
                    } else if !caption.isEmpty {
                        Text(caption)
                            .font(.system(size: 11, weight: .medium))
                            .foregroundStyle(TEXT_MUTED)
                            .lineLimit(1)
                            .minimumScaleFactor(0.7)
                            .privacySensitive(sensitive)
                    }
                }
            }
            Spacer(minLength: 0)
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
        .supportedFamilies([
            .systemSmall, .systemMedium,
            .accessoryCircular, .accessoryRectangular, .accessoryInline,
        ])
        // Direction A needs the ring to reach the tile edge; the default
        // system margins would inset it into a small disc in the middle.
        .contentMarginsDisabled()
    }
}

@main
struct StashWidgetBundle: WidgetBundle {
    var body: some Widget {
        StashWidget()
        StashBotWidget()
    }
}
