// Compile the real native mailbox with a test-only opener. This never opens an
// app or talks to a server; it uses an isolated UserDefaults suite on macOS.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);
const temp = await mkdtemp(path.join(os.tmpdir(), 'stash-siri-mailbox-'));
const output = path.join(temp, 'siri-mailbox-smoke');
const moduleCache = path.join(temp, 'module-cache');

try {
    const swift = await readFile(new URL('../../plugins/siri/StashAppIntents.swift', import.meta.url), 'utf8');
    const start = swift.indexOf('@available(iOS 16.0, *)\nenum StashSiriRequest');
    const end = swift.indexOf('@available(iOS 16.0, *)\nstruct LogSpokenExpenseAppIntent');
    assert.ok(start >= 0 && end > start, 'Could not find the native mailbox enum.');
    const mailbox = swift.slice(start, end)
        .replace('"group.com.ammadd04.stashai"', 'TestMailbox.suite')
        .replace('await UIApplication.shared.open(url)', 'await TestApplication.shared.open(url)')
        // Accelerate request expiry while retaining the real acknowledgement
        // lifetime, proving the audio handoff does not inherit request expiry.
        .replace('Date().addingTimeInterval(55)', 'Date().addingTimeInterval(1)');
    const harness = `import Foundation

enum TestMailbox { static let suite = "stash-siri-mailbox-\\(UUID().uuidString)" }

@MainActor final class TestApplication {
  static let shared = TestApplication()
  var shouldOpen = true
  var onOpen: ((URL) -> Void)?
  func open(_ url: URL) async -> Bool { onOpen?(url); return shouldOpen }
}

${mailbox}

func store() -> UserDefaults { UserDefaults(suiteName: TestMailbox.suite)! }
func id(from url: URL) -> String { URLComponents(url: url, resolvingAgainstBaseURL: false)!.queryItems!.first!.value! }
func assertAbsent(_ id: String) {
  precondition(store().string(forKey: "siri_request_" + id) == nil)
  precondition(store().string(forKey: "siri_result_" + id) == nil)
}

@main struct MailboxSmoke {
  static func main() async throws {
    defer { store().removePersistentDomain(forName: TestMailbox.suite) }

    // A normal result is delivered, then both mailbox keys are removed.
    TestApplication.shared.shouldOpen = true
    TestApplication.shared.onOpen = { url in
      let requestID = id(from: url)
      store().set("logged", forKey: "siri_result_" + requestID)
    }
    let success = try await StashSiriRequest.run("expense", text: "10 at coffee")
    precondition(success == "logged")
    precondition(store().dictionaryRepresentation().keys.filter { $0.hasPrefix("siri_") }.isEmpty)

    // A failed app open still triggers defer cleanup.
    TestApplication.shared.shouldOpen = false
    TestApplication.shared.onOpen = nil
    let failedOpen = try await StashSiriRequest.run("expense")
    precondition(failedOpen.contains("couldn't open"))
    precondition(store().dictionaryRepresentation().keys.filter { $0.hasPrefix("siri_") }.isEmpty)

    // Cancellation unwinds through defer rather than leaving a live request.
    TestApplication.shared.shouldOpen = true
    var cancelledID: String?
    TestApplication.shared.onOpen = { url in cancelledID = id(from: url) }
    let cancelled = Task { try? await StashSiriRequest.run("subscription") }
    while cancelledID == nil { await Task.yield() }
    cancelled.cancel()
    _ = await cancelled.value
    assertAbsent(cancelledID!)

    // Only consuming a call reply may acknowledge a microphone handoff.
    TestApplication.shared.onOpen = { url in cancelledID = id(from: url) }
    let cancelledCall = Task { try? await StashSiriRequest.run("call-solon") }
    let previousID = cancelledID
    while cancelledID == previousID { await Task.yield() }
    cancelledCall.cancel()
    _ = await cancelledCall.value
    assertAbsent(cancelledID!)
    precondition(store().string(forKey: "siri_ack_" + cancelledID!) == nil)

    var completedCallID: String?
    TestApplication.shared.onOpen = { url in
      completedCallID = id(from: url)
      store().set("Calling Solon.", forKey: "siri_result_" + completedCallID!)
    }
    _ = try await StashSiriRequest.run("call-solon")
    assertAbsent(completedCallID!)
    let ackKey = "siri_ack_" + completedCallID!
    precondition(Double(store().string(forKey: ackKey)!)! > Date().addingTimeInterval(9).timeIntervalSince1970 * 1000)
    // Simulate an abandoned handoff whose acknowledgement has expired.
    store().set("0", forKey: ackKey)

    // Dictation shares the acknowledgement protocol, but cancellation must
    // never authorize an automatic microphone start.
    var dictationID: String?
    TestApplication.shared.onOpen = { url in dictationID = id(from: url) }
    let cancelledDictation = Task { try? await StashSiriRequest.run("dictate-expense") }
    while dictationID == nil { await Task.yield() }
    cancelledDictation.cancel()
    _ = await cancelledDictation.value
    assertAbsent(dictationID!)
    precondition(store().string(forKey: "siri_ack_" + dictationID!) == nil)
    TestApplication.shared.onOpen = { url in
      dictationID = id(from: url)
      store().set("Open voice logging.", forKey: "siri_result_" + dictationID!)
    }
    _ = try await StashSiriRequest.run("dictate-expense")
    assertAbsent(dictationID!)
    precondition(Double(store().string(forKey: "siri_ack_" + dictationID!)!)! > Date().timeIntervalSince1970 * 1000)
    store().removeObject(forKey: "siri_ack_" + dictationID!)

    // The next request clears an expired pair and a late orphaned result.
    let expired = UUID().uuidString.lowercased()
    let orphan = UUID().uuidString.lowercased()
    let payload: [String: Any] = ["id": expired, "action": "expense", "text": "", "expiresAt": 0]
    let data = try JSONSerialization.data(withJSONObject: payload)
    store().set(String(decoding: data, as: UTF8.self), forKey: "siri_request_" + expired)
    store().set("old", forKey: "siri_result_" + expired)
    store().set("late", forKey: "siri_result_" + orphan)
    TestApplication.shared.onOpen = { url in store().set("ok", forKey: "siri_result_" + id(from: url)) }
    _ = try await StashSiriRequest.run("expense")
    assertAbsent(expired)
    precondition(store().string(forKey: ackKey) == nil)
    precondition(store().string(forKey: "siri_result_" + orphan) == nil)

    // Independent overlapping invocations must retain distinct mailbox IDs.
    var seen = Set<String>()
    TestApplication.shared.onOpen = { url in
      let requestID = id(from: url)
      seen.insert(requestID)
      store().set("ok-\\(requestID)", forKey: "siri_result_" + requestID)
    }
    async let first = StashSiriRequest.run("expense", text: "1 at one")
    async let second = StashSiriRequest.run("expense", text: "2 at two")
    async let third = StashSiriRequest.run("subscription")
    let replies = try await [first, second, third]
    precondition(seen.count == 3)
    precondition(Set(replies).count == 3)
    precondition(store().dictionaryRepresentation().keys.filter { $0.hasPrefix("siri_") }.isEmpty)
    print("PASS: Siri native mailbox cleanup, cancellation, pruning, and independent request IDs.")
  }
}
`;
    const source = path.join(temp, 'MailboxSmoke.swift');
    await writeFile(source, harness);
    await run('swiftc', ['-parse-as-library', '-module-cache-path', moduleCache, source, '-o', output], { timeout: 30_000 });
    const { stdout } = await run(output, [], { timeout: 30_000 });
    process.stdout.write(stdout);
} finally {
    await rm(temp, { recursive: true, force: true });
}
