// StashBotWidget — Home Screen (small / medium) widget: the user's own Stash Bot with a mood
// face and one line that is about them, opening what that line is about (quick add, bills, a
// goal) or the bot's screen.
//
// Design: one picture, one line, one tap. Small = the bot, large, with the line under it.
// Medium = the bot on the left, the line (plus an optional sub-line) on the right. No buttons —
// the whole tile is the tap target.
//
// The bot is alive as far as WidgetKit allows. It has no animation loop, so the timeline is a
// flip-book of stills (poses): for the first minute after every reload the bot looks left, looks
// right and waves every few seconds, and after that it changes pose every five minutes. A cross,
// sad, shocked or low-battery bot holds its pose; a happy or calm one wanders through
// wave / look around. From 21:30 it is tired (a stretch and a yawn) and from 23:00 to 06:00
// asleep, chosen here by the clock because the widget runs with the app closed.
//
// Contract (shared with the data and art code; do not drift):
//   App Group group.com.ammadd04.stashai, key "widget_bot_v1", ONE JSON STRING
//   { "v":1, "character", "mood", "line", "lineTired", "lineAsleep", "sub", "deepLink",
//     "stage", "updatedAt" (ms) }.
//   mood: happy | neutral | concerned (sad) | angry | shocked | sleepy (low battery).
//   Pictures: the user's OWN bot, photographed by the app in every pose (lib/widgetBotArt.ts):
//   key "widget_bot_art_v1" = {"key","poses":[..]} and "widget_bot_art_<key>_<pose>" = base64 PNG.
//   Until that exists, or for a pose it lacks, the bundled default (Image("bot_stashbot_<mood>"),
//   posed by scripts/widget-bot) is drawn.
//
// Like the money widget (index.swift), every display string arrives PRE-FORMATTED and
// pre-translated from JS. Swift never formats money or translates the line; it shows what was
// sent. The one exception is the sleeping bot's "Open Stash", from the String Catalog.
//
// Decoding is loose: an unknown mood is neutral, and a missing picture falls back to a dark disc
// with a symbol, so the tile is never blank.
//
// Pro only, like the bot (lib/stashBot/access.ts): the app writes the key only for a viewer who
// can use Stash Bot and removes it (and the pictures) otherwise. No key = a plain "Open Stash"
// tile with no bot (a free user, or no bot yet). A Pro user's snapshot past BOT_STALE_HOURS shows
// the bot asleep with "Open Stash": a days-old nudge is worse than a sleeping bot.
//
// Privacy: the line can name a bill, goal or category (never an amount), so it is
// `.privacySensitive()`: StandBy redacts it while the phone is locked when the user has turned
// Lock Screen widgets off.

import Foundation
import SwiftUI
import UIKit
import WidgetKit

private let BOT_APP_GROUP = "group.com.ammadd04.stashai"
private let BOT_SNAPSHOT_KEY = "widget_bot_v1"
private let BOT_STALE_HOURS: Double = 48
private let BOT_KIND = "StashBotWidget"
/// The app root. Also where any link outside our own scheme goes instead.
private let BOT_ROOT_URL = URL(string: "stashai://")!

// MARK: - Palette (same dark tile as StashWidget)

private func botColor(_ rgb: UInt32) -> Color {
    Color(
        red: Double((rgb >> 16) & 0xFF) / 255.0,
        green: Double((rgb >> 8) & 0xFF) / 255.0,
        blue: Double(rgb & 0xFF) / 255.0
    )
}

private let BOT_TILE_BG = botColor(0x111827)
private let BOT_DISC = botColor(0x1F2937)
private let BOT_TEXT_BRIGHT = botColor(0xF3F4F6)
private let BOT_TEXT_MUTED = botColor(0x9CA3AF)
private let BOT_SYMBOL = botColor(0x6B7280)

// MARK: - Character + mood

/// The one character with bundled pictures (lib/widgetBotMood.ts BOT_CHARACTER).
private let BOT_CHARACTER = "stashbot"

/// How the bot feels, as the app writes it. Several poses can show one mood.
enum BotMood: String, CaseIterable {
    case happy, neutral, concerned, angry, shocked, sleepy

    /// Shown on the fallback disc until a picture exists.
    var symbol: String {
        switch self {
        case .happy: return "face.smiling"
        case .neutral: return "sparkles"
        case .concerned: return "ellipsis.bubble"
        case .angry: return "flame"
        case .shocked: return "exclamationmark"
        case .sleepy: return "moon.zzz"
        }
    }

    /// The bundled picture for this mood (the default bot, teen).
    var bundledPicture: String {
        switch self {
        case .angry: return "concerned" // no bundled cross picture; the sad one is the closest
        default: return rawValue
        }
    }
}

/// One still of the bot. The raw values are the names of the app's pictures
/// (lib/widgetBotArt.ts WIDGET_ART_POSES, stash-pet/scene.js ART_POSES).
enum BotPose: String, CaseIterable {
    case idle, wave, lookL, lookR, happy, sad, angry, shocked, sleepy, tired, asleep

    /// The bundled picture to draw when the user's own is not there.
    var fallbackMood: BotMood {
        switch self {
        case .idle, .wave, .lookL, .lookR: return .neutral
        case .happy: return .happy
        case .sad: return .concerned
        case .angry: return .angry
        case .shocked: return .shocked
        case .sleepy, .tired, .asleep: return .sleepy
        }
    }

    /// The nearest pose when this one is missing from the user's pictures: their own bot, calm.
    static let nearest: BotPose = .idle
}

/// The time of day as the bot lives it (stash-pet/scene.js: bedtime 23:00-06:00, tired before).
enum BotDayPart {
    case day, tired, asleep

    static let tiredFromMinute = 21 * 60 + 30
    static let asleepFromMinute = 23 * 60
    static let wakeMinute = 6 * 60

    static func at(_ date: Date, calendar: Calendar = .current) -> BotDayPart {
        let c = calendar.dateComponents([.hour, .minute], from: date)
        let minute = (c.hour ?? 12) * 60 + (c.minute ?? 0)
        if minute >= asleepFromMinute || minute < wakeMinute { return .asleep }
        if minute >= tiredFromMinute { return .tired }
        return .day
    }

    /// The next moment (after `date`) the bot's day part changes, or nil if none within `horizon`.
    static func nextChange(after date: Date, within horizon: TimeInterval, calendar: Calendar = .current) -> [Date] {
        let end = date.addingTimeInterval(horizon)
        var out: [Date] = []
        for minute in [tiredFromMinute, asleepFromMinute, wakeMinute] {
            let when = calendar.nextDate(
                after: date,
                matching: DateComponents(hour: minute / 60, minute: minute % 60, second: 0),
                matchingPolicy: .nextTime
            )
            if let when, when <= end { out.append(when) }
        }
        return out
    }
}

// MARK: - Snapshot (written by the app under BOT_SNAPSHOT_KEY)

struct BotSnapshot {
    var character: String
    var mood: BotMood
    var line: String
    /// What the tile says from 21:30 and from 23:00; the day's line when absent (an older app).
    var lineTired: String?
    var lineAsleep: String?
    var sub: String?
    var deepLink: URL
    var updatedAt: Double            // epoch MILLISECONDS (unlike widget_snapshot_v1)

    static func load() -> BotSnapshot? {
        // ONE JSON STRING (ExtensionStorage.setString), read with
        // string(forKey:) — same contract and same reason as index.swift.
        guard let defaults = UserDefaults(suiteName: BOT_APP_GROUP),
              let raw = defaults.string(forKey: BOT_SNAPSHOT_KEY),
              let data = raw.data(using: .utf8),
              let dict = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]
        else { return nil }
        return decode(dict)
    }

    static func decode(_ dict: [String: Any]) -> BotSnapshot? {
        func text(_ key: String) -> String? {
            let t = (dict[key] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines)
            return (t?.isEmpty ?? true) ? nil : t
        }
        // A bot with nothing to say is a missing snapshot, not an empty tile.
        guard let line = text("line") else { return nil }
        return BotSnapshot(
            character: BOT_CHARACTER,
            mood: BotMood(rawValue: dict["mood"] as? String ?? "") ?? .neutral,
            line: line,
            lineTired: text("lineTired"),
            lineAsleep: text("lineAsleep"),
            sub: text("sub"),
            deepLink: safeLink(dict["deepLink"] as? String),
            updatedAt: (dict["updatedAt"] as? NSNumber)?.doubleValue ?? 0
        )
    }

    /// Only our own scheme: the widget opens whatever URL it is handed, and a
    /// snapshot must not be able to send the user to a web page.
    static func safeLink(_ raw: String?) -> URL {
        guard let raw, let url = URL(string: raw), url.scheme?.lowercased() == "stashai" else {
            return BOT_ROOT_URL
        }
        return url
    }

    /// When this snapshot goes stale; nil = already stale (or never dated).
    var staleAt: Date? {
        guard updatedAt > 0 else { return nil }
        let at = Date(timeIntervalSince1970: updatedAt / 1000 + BOT_STALE_HOURS * 3600)
        return at > Date() ? at : nil
    }

    func isStale(at date: Date) -> Bool {
        updatedAt <= 0 || date.timeIntervalSince1970 - updatedAt / 1000 > BOT_STALE_HOURS * 3600
    }

    /// The line for a time of day.
    func line(for part: BotDayPart) -> String {
        switch part {
        case .day: return line
        case .tired: return lineTired ?? line
        case .asleep: return lineAsleep ?? line
        }
    }
}

// MARK: - The user's own pictures (written by the app, lib/widgetBotArt.ts)

enum BotArt {
    private static let metaKey = "widget_bot_art_v1"
    private static let cache = NSCache<NSString, UIImage>()

    /// The poses the app has photographed, and the key they are stored under; nil = none yet.
    static func current() -> (key: String, poses: Set<String>)? {
        guard let defaults = UserDefaults(suiteName: BOT_APP_GROUP),
              let raw = defaults.string(forKey: metaKey),
              let data = raw.data(using: .utf8),
              let dict = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any],
              let key = dict["key"] as? String, !key.isEmpty,
              let poses = dict["poses"] as? [String]
        else { return nil }
        return (key, Set(poses))
    }

    /// The user's own picture for a pose, or for the calm pose if that one is missing, or nil.
    static func image(for pose: BotPose) -> UIImage? {
        guard let art = current() else { return nil }
        let use = art.poses.contains(pose.rawValue) ? pose : BotPose.nearest
        guard art.poses.contains(use.rawValue) else { return nil }
        let frameKey = "widget_bot_art_\(art.key)_\(use.rawValue)"
        if let hit = cache.object(forKey: frameKey as NSString) { return hit }
        guard let defaults = UserDefaults(suiteName: BOT_APP_GROUP),
              let b64 = defaults.string(forKey: frameKey),
              let data = Data(base64Encoded: b64),
              let image = UIImage(data: data)
        else { return nil }
        cache.setObject(image, forKey: frameKey as NSString)
        return image
    }
}

// MARK: - Poses over time

/// Which still the bot shows at a moment. Pure: no clock reads, no randomness.
enum BotChoreography {
    /// What a calm bot does, in order; a happy one cheers in between.
    static let calmCycle: [BotPose] = [.idle, .lookL, .idle, .lookR, .wave, .idle, .lookR, .lookL]
    static let happyCycle: [BotPose] = [.happy, .wave, .lookL, .happy, .lookR, .wave]

    static func pose(mood: BotMood, part: BotDayPart, step: Int) -> BotPose {
        switch part {
        case .asleep: return .asleep
        case .tired: return mood == .shocked ? .shocked : .tired
        case .day: break
        }
        func cycle(_ list: [BotPose]) -> BotPose { list[((step % list.count) + list.count) % list.count] }
        switch mood {
        case .happy: return cycle(happyCycle)
        case .neutral: return cycle(calmCycle)
        case .concerned: return .sad
        case .angry: return .angry
        case .shocked: return .shocked
        case .sleepy: return .sleepy
        }
    }

    /// Whether a mood wanders through poses (and so is worth a flip-book) or holds one.
    static func moves(_ mood: BotMood, part: BotDayPart) -> Bool {
        part == .day && (mood == .happy || mood == .neutral)
    }

    /// Dates for the timeline: a burst of quick changes right after a reload (when someone who has just
    /// left the app is most likely looking), then one change every `slow` seconds, plus the moments the
    /// day part changes. Sorted, unique, starting at `now`.
    static func schedule(
        from now: Date,
        burstEvery: TimeInterval = 4, burstCount: Int = 14,
        slowEvery: TimeInterval = 300, until horizon: TimeInterval = 3 * 3600,
        calendar: Calendar = .current
    ) -> [Date] {
        var dates: [Date] = [now]
        for i in 1..<burstCount { dates.append(now.addingTimeInterval(Double(i) * burstEvery)) }
        var t = now.addingTimeInterval(Double(burstCount) * burstEvery)
        let end = now.addingTimeInterval(horizon)
        while t <= end { dates.append(t); t = t.addingTimeInterval(slowEvery) }
        dates.append(contentsOf: BotDayPart.nextChange(after: now, within: horizon, calendar: calendar))
        var seen = Set<TimeInterval>()
        return dates.sorted().filter { seen.insert($0.timeIntervalSince1970.rounded()).inserted }
    }
}

// MARK: - Timeline

struct BotEntry: TimelineEntry {
    let date: Date
    let snapshot: BotSnapshot?
    /// Which still to draw at this date (the choreography's step, the clock and the mood already applied).
    var pose: BotPose = .idle

    /// What the tile shows: the snapshot, or nil for the "Open Stash" fallback.
    var live: BotSnapshot? {
        guard let snapshot, !snapshot.isStale(at: date) else { return nil }
        return snapshot
    }

    /// A Pro user's snapshot that went stale: the bot is shown asleep. No snapshot
    /// at all (free, or no bot yet): no bot.
    var asleep: Bool { snapshot != nil && live == nil }
}

struct BotProvider: TimelineProvider {
    func placeholder(in context: Context) -> BotEntry {
        BotEntry(date: Date(), snapshot: BotSnapshot(
            character: BOT_CHARACTER, mood: .happy, line: "Hi! Everything's looking good today.",
            lineTired: nil, lineAsleep: nil, sub: nil,
            deepLink: BOT_ROOT_URL, updatedAt: Date().timeIntervalSince1970 * 1000), pose: .happy)
    }

    func getSnapshot(in context: Context, completion: @escaping (BotEntry) -> Void) {
        // The widget gallery shows a sample bot until the app has written one.
        let snap = BotSnapshot.load()
        completion(context.isPreview && snap == nil
                   ? placeholder(in: context)
                   : BotProvider.entry(at: Date(), snapshot: snap, step: 0))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<BotEntry>) -> Void) {
        let now = Date()
        let snap = BotSnapshot.load()
        var dates = BotChoreography.schedule(from: now)
        // Fall asleep at the stale deadline on WidgetKit's clock, even with the app closed.
        if let staleAt = snap?.staleAt, let last = dates.last, staleAt <= last { dates.append(staleAt) }
        dates.sort()
        // Start the cycle somewhere different on every reload, so two looks at the Home Screen differ.
        let start = Int(now.timeIntervalSince1970 / 300)
        let entries = dates.enumerated().map { BotProvider.entry(at: $1, snapshot: snap, step: start + $0) }
        // The app reloads this kind whenever it has something new; otherwise ask again when the flip-book runs out.
        completion(Timeline(entries: entries, policy: .after(dates.last ?? now.addingTimeInterval(3 * 3600))))
    }

    /// The entry for one date: the still the bot shows then.
    static func entry(at date: Date, snapshot: BotSnapshot?, step: Int, calendar: Calendar = .current) -> BotEntry {
        guard let snapshot else { return BotEntry(date: date, snapshot: nil) }
        var entry = BotEntry(date: date, snapshot: snapshot)
        if entry.asleep { entry.pose = .asleep; return entry }
        entry.pose = BotChoreography.pose(mood: snapshot.mood, part: BotDayPart.at(date, calendar: calendar), step: step)
        return entry
    }
}

// MARK: - The bot picture

/// The bot's picture for this pose: the user's own bot, else the bundled default for the nearest
/// mood, else a dark disc with a symbol (no bot to show, or a missing picture). Never blank.
private struct BotPicture: View {
    /// nil = no bot: the disc.
    let pose: BotPose?
    @Environment(\.widgetRenderingMode) private var renderingMode

    private var own: UIImage? { pose.flatMap { BotArt.image(for: $0) } }

    private var bundledName: String? {
        guard let pose else { return nil }
        let name = "bot_\(BOT_CHARACTER)_\(pose.fallbackMood.bundledPicture)"
        return UIImage(named: name) != nil ? name : nil
    }

    private var symbol: String { pose?.fallbackMood.symbol ?? "sparkles" }

    var body: some View {
        Group {
            if let own {
                botImage(Image(uiImage: own))
            } else if let bundledName {
                botImage(Image(bundledName))
            } else {
                GeometryReader { geo in
                    let side = min(geo.size.width, geo.size.height)
                    ZStack {
                        // Tinted / clear Home Screens draw every non-accent
                        // shape opaque white, which buried the symbol in a
                        // white disc. A faint disc keeps it readable there.
                        Circle().fill(renderingMode == .fullColor ? BOT_DISC : Color.white.opacity(0.14))
                        Image(systemName: symbol)
                            .font(.system(size: side * 0.36, weight: .light))
                            .foregroundStyle(BOT_SYMBOL)
                            .widgetAccentable()
                    }
                    .frame(width: side, height: side)
                    .frame(width: geo.size.width, height: geo.size.height)
                }
            }
        }
        .accessibilityHidden(true)
    }

    /// iOS 18 tinted / clear Home Screens: keep the face readable as a
    /// desaturated, tinted picture instead of a flat accent silhouette.
    @ViewBuilder
    private func botImage(_ image: Image) -> some View {
        if #available(iOS 18.0, *) {
            image
                .resizable()
                .widgetAccentedRenderingMode(.accentedDesaturated)
                .scaledToFit()
        } else {
            image.resizable().scaledToFit()
        }
    }
}

// MARK: - Views

struct StashBotWidgetView: View {
    var entry: BotEntry
    @Environment(\.widgetFamily) private var family

    /// The pose at this entry's moment; nil (no bot) without a snapshot.
    private var pose: BotPose? { entry.snapshot == nil ? nil : entry.pose }
    private var link: URL { entry.live?.deepLink ?? BOT_ROOT_URL }
    /// The sub-line is the bot's mood; it is not shown while it sleeps or is tired.
    private var sub: String? { BotDayPart.at(entry.date) == .day ? entry.live?.sub : nil }

    /// The line as sent for this time of day, or the localized "Open Stash" when asleep.
    private var lineText: Text {
        if let live = entry.live { return Text(verbatim: live.line(for: BotDayPart.at(entry.date))) }
        return Text("Open Stash")
    }

    var body: some View {
        Group {
            switch family {
            case .systemMedium: medium
            default: small
            }
        }
        .widgetURL(link)
        .containerBackground(for: .widget) { BOT_TILE_BG }
    }

    private var small: some View {
        let font = Font.system(.footnote, weight: .semibold)
        return VStack(spacing: 6) {
            BotPicture(pose: pose)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
            // A box exactly two lines tall at the current text size. A longer
            // line shrinks into it instead of being cut off: lineLimit alone
            // truncates before minimumScaleFactor ever applies.
            Text(verbatim: "X\nX")
                .font(font)
                .hidden()
                .accessibilityHidden(true)
                .frame(maxWidth: .infinity)
                .overlay {
                    lineText
                        .font(font)
                        .foregroundStyle(entry.live == nil ? BOT_TEXT_MUTED : BOT_TEXT_BRIGHT)
                        .multilineTextAlignment(.center)
                        .minimumScaleFactor(0.6)
                        .privacySensitive()
                }
                // The line wins the space; the picture shrinks around it.
                .layoutPriority(1)
        }
        .padding(.horizontal, 12)
        .padding(.top, 12)
        .padding(.bottom, 10)
        .accessibilityElement(children: .combine)
    }

    private var medium: some View {
        HStack(spacing: 14) {
            BotPicture(pose: pose)
                .aspectRatio(1, contentMode: .fit)
            VStack(alignment: .leading, spacing: 4) {
                lineText
                    .font(.system(.subheadline, weight: .semibold))
                    .foregroundStyle(entry.live == nil ? BOT_TEXT_MUTED : BOT_TEXT_BRIGHT)
                    .minimumScaleFactor(0.6)
                    .privacySensitive()
                    // The line keeps its room first; the sub gives way.
                    .layoutPriority(1)
                if let sub {
                    Text(verbatim: sub)
                        .font(.system(.caption, weight: .medium))
                        .foregroundStyle(BOT_TEXT_MUTED)
                        .minimumScaleFactor(0.7)
                        .privacySensitive()
                }
            }
            .multilineTextAlignment(.leading)
            // No line limits here: the column is the tile's height, so text
            // that would overflow it shrinks to fit rather than truncating.
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        }
        .padding(.vertical, 12)
        .padding(.leading, 12)
        .padding(.trailing, 16)
        .accessibilityElement(children: .combine)
    }
}

// MARK: - Widget

struct StashBotWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: BOT_KIND, provider: BotProvider()) { entry in
            StashBotWidgetView(entry: entry)
        }
        .configurationDisplayName("Stash Bot")
        .description("Your Stash Bot, with one thing worth knowing.")
        .supportedFamilies([.systemSmall, .systemMedium])
        // The picture should be large; the views pad themselves.
        .contentMarginsDisabled()
    }
}

// MARK: - Previews (every pose, both sizes, the evening, plus the sleeping fallback)

private func previewSnapshot(_ mood: BotMood, _ line: String, sub: String? = nil) -> BotSnapshot {
    BotSnapshot(
        character: BOT_CHARACTER, mood: mood, line: line,
        lineTired: "Yawn… almost bedtime. 6 days logged in a row.",
        lineAsleep: "Zzz… 6 days in a row. See you in the morning.",
        sub: sub, deepLink: URL(string: "stashai:///stash")!, updatedAt: Date().timeIntervalSince1970 * 1000)
}

private func previewEntry(_ pose: BotPose, _ mood: BotMood, _ line: String, sub: String? = nil) -> BotEntry {
    BotEntry(date: Date(), snapshot: previewSnapshot(mood, line, sub: sub), pose: pose)
}

/// A snapshot from three days ago: the bot asleep.
private let staleEntry = BotEntry(date: Date(), snapshot: BotSnapshot(
    character: BOT_CHARACTER, mood: .happy, line: "Hi! Everything's looking good today.",
    lineTired: nil, lineAsleep: nil, sub: nil,
    deepLink: URL(string: "stashai:///stash")!, updatedAt: (Date().timeIntervalSince1970 - 72 * 3600) * 1000), pose: .asleep)

#Preview("Small", as: .systemSmall) {
    StashBotWidget()
} timeline: {
    previewEntry(.idle, .neutral, "6 days logged in a row. Keep it going.")
    previewEntry(.lookL, .neutral, "Holiday fund is 64% there. Keep going.")
    previewEntry(.wave, .neutral, "Netflix comes out on Friday. Just a heads up.")
    previewEntry(.happy, .happy, "Holiday is so close! Nearly there!")
    previewEntry(.sad, .concerned, "Groceries is over budget. Small steps, okay?")
    previewEntry(.angry, .angry, "You haven't fed me today. I noticed.")
    previewEntry(.shocked, .shocked, "Log today or I won't be here tomorrow. I'd miss you.")
    previewEntry(.sleepy, .sleepy, "My battery's low. One log would perk me right up.")
    previewEntry(.tired, .neutral, "Yawn… almost bedtime. 6 days logged in a row.")
    previewEntry(.asleep, .neutral, "Zzz… 6 days in a row. See you in the morning.")
    staleEntry
    BotEntry(date: Date(), snapshot: nil)
}

#Preview("Medium", as: .systemMedium) {
    StashBotWidget()
} timeline: {
    previewEntry(.idle, .neutral, "6 days logged in a row. Keep it going.", sub: "Feeling sassy")
    previewEntry(.wave, .happy, "Netflix comes out on Friday. Just a heads up.", sub: "In a good mood")
    previewEntry(.sad, .concerned, "Groceries is over budget. Small steps, okay?", sub: "Missed you")
    previewEntry(.angry, .angry, "You haven't fed me today. I noticed.", sub: "Sulking")
    previewEntry(.tired, .neutral, "Yawn… almost bedtime. 6 days logged in a row.")
    previewEntry(.asleep, .neutral, "Zzz… 6 days in a row. See you in the morning.")
    staleEntry
    BotEntry(date: Date(), snapshot: nil)
}
