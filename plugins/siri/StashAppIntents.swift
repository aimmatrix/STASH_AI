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
    let payload: [String: Any] = [
      "id": id, "action": action, "text": text,
      "expiresAt": deadline.timeIntervalSince1970 * 1000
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

@available(iOS 16.0, *)
struct LogSpokenExpenseAppIntent: AppIntent {
  static var title: LocalizedStringResource = "Log Spoken Expense"
  static var description = IntentDescription("Log a purchase from a sentence such as I just spent £15 at Sainsbury's. Uses your manual wallet.")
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

@available(iOS 16.0, *)
struct SpeakExpenseAppIntent: AppIntent {
  static var title: LocalizedStringResource = "Speak an Expense"
  static var description = IntentDescription("Start listening in Stash. Say one purchase naturally; it saves to your manual wallet when you finish. Use this from the Action button or a Home Screen shortcut.")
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
struct DailySafeToSpendAppIntent: AppIntent {
  static var title: LocalizedStringResource = "Daily Safe to Spend"
  static var description = IntentDescription("Read how much is left to safely spend today, after today's spending.")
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
  @MainActor
  func perform() async throws -> some IntentResult & ProvidesDialog {
    if let url = URL(string: "stashai://quick-expense") { await UIApplication.shared.open(url) }
    return .result(dialog: "Opening Quick Expense")
  }
}

@available(iOS 16.0, *)
struct QuickSubscriptionAppIntent: AppIntent {
  static var title: LocalizedStringResource = "Quick Subscription"
  static var description = IntentDescription("Open Stash AI's quick subscription form to track a recurring charge or free trial.")
  static var openAppWhenRun: Bool = true
  @MainActor
  func perform() async throws -> some IntentResult & ProvidesDialog {
    if let url = URL(string: "stashai://quick-subscription") { await UIApplication.shared.open(url) }
    return .result(dialog: "Opening Quick Subscription")
  }
}

@available(iOS 16.0, *)
struct StashAIAppShortcuts: AppShortcutsProvider {
  static var shortcutTileColor: ShortcutTileColor = .teal
  static var appShortcuts: [AppShortcut] {
    AppShortcut(intent: LogSpokenExpenseAppIntent(), phrases: [
      "Log expense in \(.applicationName)", "I spent money in \(.applicationName)",
      "Log a purchase in \(.applicationName)", "Record spending in \(.applicationName)",
      "\(.applicationName) it", "\(.applicationName) this expense",
      "Log an expense with \(.applicationName)", "Log expenses using \(.applicationName)",
      "Add expense in \(.applicationName)"
    ], shortTitle: "Log Spoken Expense", systemImageName: "mic.fill")
    AppShortcut(intent: SpeakExpenseAppIntent(), phrases: [
      "Speak an expense in \(.applicationName)", "Start voice logging in \(.applicationName)"
    ], shortTitle: "Speak an Expense", systemImageName: "waveform")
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
      "What's my daily safe to spend in \(.applicationName)",
      "What's my daily safe to spend for today in \(.applicationName)",
      "How much do I have left in my daily safe to spend in \(.applicationName)",
      "How much can I spend today in \(.applicationName)"
    ], shortTitle: "Daily Safe to Spend", systemImageName: "sterlingsign.circle")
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
