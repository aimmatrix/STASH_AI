import AppIntents
import UIKit

// Uses the existing App Group bridge. Requests contain no credentials and are
// accepted only from this private mailbox, never from URL query parameters.
@available(iOS 16.0, *)
enum StashSiriRequest {
  @MainActor
  static func run(_ action: String, text: String = "") async throws -> String {
    guard let store = UserDefaults(suiteName: "group.com.ammadd04.stashai") else {
      return "Please open Stash AI and try again."
    }
    // A force-quit can bypass defer. A late JS completion may also race after
    // native cleanup. Prune expired requests and orphaned results on the next
    // use so a result without its request never accumulates forever.
    let now = Date().timeIntervalSince1970 * 1000
    for key in store.dictionaryRepresentation().keys {
      if key.hasPrefix("siri_request_") {
        let raw = store.string(forKey: key)?.data(using: .utf8)
        let value = raw.flatMap { try? JSONSerialization.jsonObject(with: $0) as? [String: Any] }
        let expiry = value?["expiresAt"] as? Double ?? 0
        if expiry <= now {
          store.removeObject(forKey: key)
          store.removeObject(forKey: key.replacingOccurrences(of: "siri_request_", with: "siri_result_"))
        }
      } else if key.hasPrefix("siri_result_") {
        let requestKey = key.replacingOccurrences(of: "siri_result_", with: "siri_request_")
        if store.string(forKey: requestKey) == nil {
          store.removeObject(forKey: key)
        }
      } else if key.hasPrefix("siri_ack_") {
        if (Double(store.string(forKey: key) ?? "") ?? 0) <= now {
          store.removeObject(forKey: key)
        }
      }
    }
    let id = UUID().uuidString.lowercased()
    let requestKey = "siri_request_" + id
    let resultKey = "siri_result_" + id
    let deadline = Date().addingTimeInterval(55)
    // protocol 2: this build writes the one-use acknowledgement below. Older
    // builds omit it, and the JavaScript keeps their handoff working.
    let payload: [String: Any] = [
      "id": id, "action": action, "text": text,
      "expiresAt": deadline.timeIntervalSince1970 * 1000, "protocol": 2
    ]
    let data = try JSONSerialization.data(withJSONObject: payload)
    store.set(String(decoding: data, as: UTF8.self), forKey: requestKey)
    defer {
      store.removeObject(forKey: requestKey)
      store.removeObject(forKey: resultKey)
    }
    guard let url = URL(string: "stashai://siri-action?id=" + id),
          await UIApplication.shared.open(url) else {
      return "I couldn't open Stash AI. Please try again."
    }
    while Date() < deadline {
      try Task.checkCancellation()
      if let reply = store.string(forKey: resultKey) {
        // Cleanup also runs on cancellation: removing a request alone must
        // never authorize JS to start a microphone call.
        if action == "call-solon" || action == "dictate-expense" {
          // Give a result consumed near the request deadline its full handoff
          // window; request expiry and audio handoff have separate lifetimes.
          store.set(String(Date().addingTimeInterval(10).timeIntervalSince1970 * 1000), forKey: "siri_ack_" + id)
        }
        return reply
      }
      try await Task.sleep(nanoseconds: 150_000_000)
    }
    return action == "expense"
      ? "I couldn't confirm whether that expense was saved. Check your Stash AI activity before trying again."
      : "I couldn't get an answer in time. Unlock Stash AI and try again."
  }
}

// For Shortcuts automations that already have the words, e.g. Dictate Text.
// It has no Siri phrase: Siri's follow-up question for a free-text value was
// the path that asked "which one?" and re-asked the amount on real devices.
@available(iOS 16.0, *)
struct LogSpokenExpenseAppIntent: AppIntent {
  static var title: LocalizedStringResource = "Log Spoken Expense"
  static var description = IntentDescription("Log a purchase from text such as “£15 at Tesco”, for example the output of Dictate Text. Uses your manual wallet.")
  static var openAppWhenRun: Bool = true
  static var authenticationPolicy: IntentAuthenticationPolicy = .requiresAuthentication

  @Parameter(title: "Expense", requestValueDialog: "What did you spend?")
  var expense: String

  static var parameterSummary: some ParameterSummary { Summary("Log \(\.$expense)") }

  @MainActor
  func perform() async throws -> some IntentResult & ProvidesDialog {
    let reply = try await StashSiriRequest.run("expense", text: expense)
    return .result(dialog: "\(reply)")
  }
}

// Every spoken-expense phrase lands here: Siri only has to recognise the short
// trigger, then Stash itself listens for "£15 at Tesco" and saves it.
@available(iOS 16.0, *)
struct SpeakExpenseAppIntent: AppIntent {
  static var title: LocalizedStringResource = "Speak an Expense"
  static var description = IntentDescription("Stash opens listening. Say one purchase, like “£15 at Tesco”, and it is saved to your manual wallet when you pause. Works from a voice shortcut, the Action button or a Home Screen shortcut.")
  static var openAppWhenRun: Bool = true
  static var authenticationPolicy: IntentAuthenticationPolicy = .requiresAuthentication

  @MainActor
  func perform() async throws -> some IntentResult {
    // No spoken completion: the listening screen is the next interaction.
    // A Siri dialog here would compete with the microphone handoff.
    _ = try await StashSiriRequest.run("dictate-expense")
    return .result()
  }
}

@available(iOS 16.0, *)
struct NextSubscriptionAppIntent: AppIntent {
  static var title: LocalizedStringResource = "Next Subscription"
  static var description = IntentDescription("Read your next tracked subscription and its billing date aloud.")
  static var openAppWhenRun: Bool = true
  static var authenticationPolicy: IntentAuthenticationPolicy = .requiresAuthentication
  @MainActor
  func perform() async throws -> some IntentResult & ProvidesDialog {
    let reply = try await StashSiriRequest.run("subscription")
    return .result(dialog: "\(reply)")
  }
}

@available(iOS 16.0, *)
// The type keeps its old name on purpose: a Shortcut a user already made is stored against
// it. Since the home screen headlines the WEEK, the intent now reads the week's figure and
// the daily average it works out to (the answer text comes from the app, app/siri-action.tsx).
struct DailySafeToSpendAppIntent: AppIntent {
  static var title: LocalizedStringResource = "Weekly Safe to Spend"
  static var description = IntentDescription("Read how much is left to safely spend this week, and about how much that is a day.")
  static var openAppWhenRun: Bool = true
  static var authenticationPolicy: IntentAuthenticationPolicy = .requiresAuthentication
  @MainActor
  func perform() async throws -> some IntentResult & ProvidesDialog {
    let reply = try await StashSiriRequest.run("safe-to-spend")
    return .result(dialog: "\(reply)")
  }
}

@available(iOS 16.0, *)
struct CallSolonAppIntent: AppIntent {
  static var title: LocalizedStringResource = "Call Solon"
  static var description = IntentDescription("Start a voice conversation with Solon in Stash AI.")
  static var openAppWhenRun: Bool = true
  static var authenticationPolicy: IntentAuthenticationPolicy = .requiresAuthentication
  @MainActor
  func perform() async throws -> some IntentResult & ProvidesDialog {
    let reply = try await StashSiriRequest.run("call-solon")
    return .result(dialog: "\(reply)")
  }
}

// Keep existing action identities so installed shortcuts continue to work.
@available(iOS 16.0, *)
struct QuickExpenseAppIntent: AppIntent {
  static var title: LocalizedStringResource = "Quick Expense"
  static var description = IntentDescription("Open Stash AI's quick expense form.")
  static var openAppWhenRun: Bool = true
  static var authenticationPolicy: IntentAuthenticationPolicy = .requiresAuthentication
  @MainActor
  func perform() async throws -> some IntentResult & ProvidesDialog {
    guard let url = URL(string: "stashai://quick-expense"), await UIApplication.shared.open(url) else {
      return .result(dialog: "I couldn't open Stash AI. Please try again.")
    }
    return .result(dialog: "Opening Quick Expense")
  }
}

@available(iOS 16.0, *)
struct QuickSubscriptionAppIntent: AppIntent {
  static var title: LocalizedStringResource = "Quick Subscription"
  static var description = IntentDescription("Open Stash AI's quick subscription form to track a recurring charge or free trial.")
  static var openAppWhenRun: Bool = true
  static var authenticationPolicy: IntentAuthenticationPolicy = .requiresAuthentication
  @MainActor
  func perform() async throws -> some IntentResult & ProvidesDialog {
    guard let url = URL(string: "stashai://quick-subscription"), await UIApplication.shared.open(url) else {
      return .result(dialog: "I couldn't open Stash AI. Please try again.")
    }
    return .result(dialog: "Opening Quick Subscription")
  }
}

@available(iOS 16.0, *)
struct StashAIAppShortcuts: AppShortcutsProvider {
  static var shortcutTileColor: ShortcutTileColor = .teal
  static var appShortcuts: [AppShortcut] {
    // "Stash" is a registered app-name synonym, so this is "Hey Siri, Stash it".
    // Siri cannot hear a purchase before it has chosen an app, so the
    // trigger stays short and Stash takes the purchase itself.
    AppShortcut(intent: SpeakExpenseAppIntent(), phrases: [
      "\(.applicationName) it", "\(.applicationName) this", "\(.applicationName) this expense",
      "\(.applicationName) an expense", "\(.applicationName) a purchase",
      "Tell \(.applicationName) I spent", "Tell \(.applicationName) I just spent",
      "Tell \(.applicationName) I spent money", "Tell \(.applicationName) what I spent",
      "Log it in \(.applicationName)", "Log it with \(.applicationName)",
      "Log expense in \(.applicationName)", "Log an expense in \(.applicationName)",
      "Log an expense with \(.applicationName)", "Log expenses using \(.applicationName)",
      "Log a purchase in \(.applicationName)", "Log spending in \(.applicationName)",
      "Add expense in \(.applicationName)", "Add an expense in \(.applicationName)",
      "Record spending in \(.applicationName)", "Track spending in \(.applicationName)",
      "I spent money in \(.applicationName)", "I just spent money in \(.applicationName)",
      "New expense in \(.applicationName)",
      "Speak an expense in \(.applicationName)", "Start voice logging in \(.applicationName)"
    ], shortTitle: "Log an Expense", systemImageName: "mic.fill")
    AppShortcut(intent: NextSubscriptionAppIntent(), phrases: [
      "When is my next subscription in \(.applicationName)",
      "What's my next subscription in \(.applicationName)",
      "Next subscription in \(.applicationName)"
    ], shortTitle: "Next Subscription", systemImageName: "calendar")
    AppShortcut(intent: CallSolonAppIntent(), phrases: [
      "Call Solon in \(.applicationName)", "Talk to Solon in \(.applicationName)",
      // These are aliases for the same call, using the user's selected voice.
      // App-name-free versions are available via user-named Shortcuts.
      "Call an African mom in \(.applicationName)",
      "Call an African mum in \(.applicationName)",
      "Call African mom in \(.applicationName)",
      "Call African mum in \(.applicationName)"
    ], shortTitle: "Call Solon", systemImageName: "phone.fill")
    AppShortcut(intent: DailySafeToSpendAppIntent(), phrases: [
      "What's my weekly safe to spend in \(.applicationName)",
      "What's my safe to spend this week in \(.applicationName)",
      "How much do I have left to spend this week in \(.applicationName)",
      "How much can I spend this week in \(.applicationName)",
      // The phrases people already use keep working; they get the week and its daily average.
      "What's my daily safe to spend in \(.applicationName)",
      "How much can I spend today in \(.applicationName)"
    ], shortTitle: "Weekly Safe to Spend", systemImageName: "sterlingsign.circle")
    AppShortcut(intent: QuickExpenseAppIntent(), phrases: [
      "Quick expense in \(.applicationName)",
      "Open quick expense in \(.applicationName)"
    ], shortTitle: "Quick Expense", systemImageName: "bolt.fill")
    AppShortcut(intent: QuickSubscriptionAppIntent(), phrases: [
      "Quick subscription in \(.applicationName)", "Track subscription in \(.applicationName)",
      "Add subscription in \(.applicationName)", "New free trial in \(.applicationName)",
      "Track free trial in \(.applicationName)"
    ], shortTitle: "Quick Subscription", systemImageName: "creditcard.fill")
  }
}
