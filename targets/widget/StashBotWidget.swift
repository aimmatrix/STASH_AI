// StashBotWidget — Home Screen (small / medium) widget: the user's Stash Bot
// with a mood face and the one thing its dashboard card would say, opening
// what that nudge is about (quick add, bills, a goal) or the bot's screen.
//
// Design: one picture, one line, one tap. Small = the bot, large, with the
// line under it. Medium = the bot on the left, the line (plus an optional
// sub-line) on the right. No buttons — the whole tile is the tap target.
//
// Contract (shared with the art and data branches; do not drift):
//   App Group group.com.ammadd04.stashai, key "widget_bot_v1", ONE JSON STRING
//   { "v":1, "character", "mood", "line", "sub", "deepLink", "updatedAt" (ms) }.
//   Pictures are Image("bot_<character>_<mood>") in Assets.xcassets; the one
//   character is "stashbot" (posed from the 3D bot by scripts/widget-bot).
//
// Like the money widget (index.swift), every display string arrives
// PRE-FORMATTED and pre-translated from JS. Swift never formats money or
// translates the line; it shows what was sent.
//
// Decoding is loose: an unknown mood is neutral, and a missing picture falls
// back to a dark disc with a symbol, so the tile is never blank.
//
// Pro only, like the bot (lib/stashBot/access.ts): the app writes the key only
// for a viewer who can use Stash Bot and removes it otherwise. No key = a plain
// "Open Stash" tile with no bot (a free user, or no bot yet). A Pro user's
// snapshot past BOT_STALE_HOURS shows the bot asleep with "Open Stash": a
// days-old nudge is worse than a sleeping bot.
//
// Privacy: the line can name a bill, goal or category (never an amount), so it
// is `.privacySensitive()`: StandBy redacts it while the phone is locked when
// the user has turned Lock Screen widgets off.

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

/// The one character with pictures (lib/widgetBotMood.ts BOT_CHARACTER).
private let BOT_CHARACTER = "stashbot"

enum BotMood: String, CaseIterable {
    case happy, neutral, concerned, shocked, sleepy

    /// Shown on the fallback disc until the art for this picture exists.
    var symbol: String {
        switch self {
        case .happy: return "face.smiling"
        case .neutral: return "sparkles"
        case .concerned: return "ellipsis.bubble"
        case .shocked: return "exclamationmark"
        case .sleepy: return "moon.zzz"
        }
    }
}

// MARK: - Snapshot (written by the app under BOT_SNAPSHOT_KEY)

struct BotSnapshot {
    var character: String
    var mood: BotMood
    var line: String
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
        let line = (dict["line"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        // A bot with nothing to say is a missing snapshot, not an empty tile.
        guard !line.isEmpty else { return nil }
        let sub = (dict["sub"] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines)
        return BotSnapshot(
            character: BOT_CHARACTER,
            mood: BotMood(rawValue: dict["mood"] as? String ?? "") ?? .neutral,
            line: line,
            sub: (sub?.isEmpty ?? true) ? nil : sub,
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
}

// MARK: - Timeline

struct BotEntry: TimelineEntry {
    let date: Date
    let snapshot: BotSnapshot?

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
            character: BOT_CHARACTER, mood: .happy, line: "Hi! Everything's looking good today.", sub: nil,
            deepLink: BOT_ROOT_URL, updatedAt: Date().timeIntervalSince1970 * 1000))
    }

    func getSnapshot(in context: Context, completion: @escaping (BotEntry) -> Void) {
        // The widget gallery shows a sample bot until the app has written one.
        let snap = BotSnapshot.load()
        completion(context.isPreview && snap == nil
                   ? placeholder(in: context)
                   : BotEntry(date: Date(), snapshot: snap))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<BotEntry>) -> Void) {
        let snap = BotSnapshot.load()
        var entries = [BotEntry(date: Date(), snapshot: snap)]
        // Fall asleep at the stale deadline on WidgetKit's clock, even with
        // the app closed. New data only arrives when the app writes (and
        // reloads this kind), so nothing else needs a refresh.
        if let staleAt = snap?.staleAt {
            entries.append(BotEntry(date: staleAt, snapshot: snap))
        }
        completion(Timeline(entries: entries, policy: .never))
    }
}

// MARK: - The bot picture

/// The bot's picture for this mood, or a dark disc with a symbol (no bot to
/// show, or a missing picture). Never blank.
private struct BotPicture: View {
    /// nil = no bot: the disc.
    let mood: BotMood?
    @Environment(\.widgetRenderingMode) private var renderingMode

    private var assetName: String? {
        guard let mood else { return nil }
        let name = "bot_\(BOT_CHARACTER)_\(mood.rawValue)"
        return UIImage(named: name) != nil ? name : nil
    }

    private var symbol: String { mood?.symbol ?? "sparkles" }

    var body: some View {
        Group {
            if let assetName {
                botImage(Image(assetName))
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

    /// The live mood, asleep for a stale snapshot, nil (no bot) without one.
    private var mood: BotMood? { entry.live?.mood ?? (entry.asleep ? .sleepy : nil) }
    private var link: URL { entry.live?.deepLink ?? BOT_ROOT_URL }
    private var sub: String? { entry.live?.sub }

    /// The line as sent, or the localized "Open Stash" when asleep.
    private var lineText: Text {
        if let live = entry.live { return Text(verbatim: live.line) }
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
            BotPicture(mood: mood)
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
            BotPicture(mood: mood)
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

// MARK: - Previews (every mood, both sizes, plus the sleeping fallback)

private func previewEntry(_ mood: BotMood, _ line: String, sub: String? = nil) -> BotEntry {
    BotEntry(date: Date(), snapshot: BotSnapshot(
        character: BOT_CHARACTER, mood: mood, line: line, sub: sub,
        deepLink: URL(string: "stashai:///stash")!, updatedAt: Date().timeIntervalSince1970 * 1000))
}

/// A snapshot from three days ago: the bot asleep.
private let staleEntry = BotEntry(date: Date(), snapshot: BotSnapshot(
    character: BOT_CHARACTER, mood: .happy, line: "Hi! Everything's looking good today.", sub: nil,
    deepLink: URL(string: "stashai:///stash")!, updatedAt: (Date().timeIntervalSince1970 - 72 * 3600) * 1000))

#Preview("Small", as: .systemSmall) {
    StashBotWidget()
} timeline: {
    previewEntry(.happy, "Hi! Everything's looking good today.")
    previewEntry(.neutral, "Nothing logged yet today. Feed me one receipt?")
    previewEntry(.concerned, "Groceries is over budget. Small steps, okay?")
    previewEntry(.shocked, "Log today or I won't be here tomorrow. I'd miss you.")
    previewEntry(.sleepy, "My battery's low. One log would perk me right up.")
    staleEntry
    BotEntry(date: Date(), snapshot: nil)
}

#Preview("Medium", as: .systemMedium) {
    StashBotWidget()
} timeline: {
    previewEntry(.happy, "Hi! Everything's looking good today.", sub: "In a good mood")
    previewEntry(.neutral, "Nothing logged yet today. Feed me one receipt?", sub: "Feeling sassy")
    previewEntry(.concerned, "Groceries is over budget. Small steps, okay?", sub: "Missed you")
    previewEntry(.shocked, "Log today or I won't be here tomorrow. I'd miss you.")
    previewEntry(.sleepy, "My battery's low. One log would perk me right up.")
    staleEntry
    BotEntry(date: Date(), snapshot: nil)
}
