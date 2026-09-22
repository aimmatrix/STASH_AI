import ExpoModulesCore
import Speech
import AVFoundation
import UIKit

public class ExpenseDictationModule: Module {
  private var capture: ExpenseSpeechCapture?

  public func definition() -> ModuleDefinition {
    Name("ExpenseDictation")
    Events("transcript")

    AsyncFunction("start") { (id: String, promise: Promise) in
      guard self.capture == nil else {
        promise.reject("BUSY", "Finish your current recording first.")
        return
      }
      let capture = ExpenseSpeechCapture(id: id, update: { [weak self] text in
        self?.sendEvent("transcript", ["id": id, "text": text])
      }, complete: { [weak self] result in
        self?.capture = nil
        switch result {
        case .success(let text): promise.resolve(text)
        case .failure(let error): promise.reject("DICTATION", error.localizedDescription)
        }
      })
      self.capture = capture
      capture.start()
    }.runOnQueue(.main)

    AsyncFunction("finish") { (id: String) in
      if self.capture?.id == id { self.capture?.finishAudio() }
    }.runOnQueue(.main)

    AsyncFunction("cancel") { (id: String) in
      if self.capture?.id == id { self.capture?.fail("Recording cancelled. Nothing was saved.") }
    }.runOnQueue(.main)

    OnDestroy {
      let capture = self.capture
      DispatchQueue.main.async {
        capture?.fail("Recording cancelled. Nothing was saved.")
      }
    }
  }
}

// All mutable state and completions run on the main queue. A late permission,
// speech or audio callback cannot resurrect a cancelled capture.
private final class ExpenseSpeechCapture {
  let id: String
  private let update: (String) -> Void
  private var complete: ((Result<String, Error>) -> Void)?
  private let engine = AVAudioEngine()
  private var recognizer: SFSpeechRecognizer?
  private var request: SFSpeechAudioBufferRecognitionRequest?
  private var task: SFSpeechRecognitionTask?
  private var silence: DispatchWorkItem?
  private var timeout: DispatchWorkItem?
  private var finalTimeout: DispatchWorkItem?
  private var observers: [NSObjectProtocol] = []
  private var hasTap = false
  private var ownsAudio = false
  private var ending = false
  private var lastText = ""
  private var previousAudio: (AVAudioSession.Category, AVAudioSession.Mode, AVAudioSession.CategoryOptions)?
  private var activationAttempts = 0
  private var foregroundAttempts = 0

  init(id: String, update: @escaping (String) -> Void, complete: @escaping (Result<String, Error>) -> Void) {
    self.id = id
    self.update = update
    self.complete = complete
  }

  func start() {
    SFSpeechRecognizer.requestAuthorization { [weak self] status in
      DispatchQueue.main.async {
        guard let self, self.complete != nil else { return }
        guard status == .authorized else {
          self.fail("Allow Speech Recognition for Stash in Settings to speak an expense.")
          return
        }
        AVAudioSession.sharedInstance().requestRecordPermission { [weak self] allowed in
          DispatchQueue.main.async {
            guard let self, self.complete != nil else { return }
            guard allowed else {
              self.fail("Allow Microphone access for Stash in Settings to speak an expense.")
              return
            }
            self.beginRecording()
          }
        }
      }
    }
  }

  private func beginRecording() {
    guard complete != nil else { return }
    if UIApplication.shared.applicationState == .inactive && foregroundAttempts < 15 {
      // Permission dialogs may resolve just before UIKit becomes active again.
      foregroundAttempts += 1
      DispatchQueue.main.asyncAfter(deadline: .now() + 0.1) { [weak self] in self?.beginRecording() }
      return
    }
    guard UIApplication.shared.applicationState == .active else {
      fail("Keep Stash open while speaking. Nothing was saved.")
      return
    }
    // Expenses are parsed as English. Some English regions (en-NG, for one)
    // have no recogniser, so fall back to UK and then US English.
    let candidates = [Locale.current, Locale(identifier: "en-GB"), Locale(identifier: "en-US")]
    guard let recognizer = candidates.lazy.compactMap({ SFSpeechRecognizer(locale: $0) }).first(where: { $0.isAvailable }) else {
      fail("Speech recognition is unavailable. Try again or type your expense.")
      return
    }
    self.recognizer = recognizer
    let request = SFSpeechAudioBufferRecognitionRequest()
    request.shouldReportPartialResults = true
    request.taskHint = .dictation
    request.requiresOnDeviceRecognition = recognizer.supportsOnDeviceRecognition
    // Words dictation tends to mishear in a purchase: shops and money slang.
    request.contextualStrings = [
      "Stash", "Tesco", "Sainsbury's", "Aldi", "Lidl", "Asda", "Morrisons", "Waitrose", "Co-op", "Iceland",
      "M&S", "Greggs", "Pret", "Costa", "Starbucks", "Nando's", "Deliveroo", "Uber", "TfL", "Boots", "Primark",
      "pounds", "pence", "quid", "tenner", "fiver", "naira", "euros"
    ]
    self.request = request
    do {
      let session = AVAudioSession.sharedInstance()
      if previousAudio == nil { previousAudio = (session.category, session.mode, session.categoryOptions) }
      try session.setCategory(.record, mode: .measurement, options: .duckOthers)
      do {
        try session.setActive(true)
      } catch {
        // Native acknowledgement means the intent consumed the request, not
        // that Siri's audio session has ended. Retry activation briefly while
        // iOS transfers ownership; do not start the engine until it succeeds.
        activationAttempts += 1
        restoreAudio()
        if activationAttempts < 4 {
          DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { [weak self] in self?.beginRecording() }
          return
        }
        throw error
      }
      ownsAudio = true
      let node = engine.inputNode
      let format = node.outputFormat(forBus: 0)
      guard format.sampleRate > 0, format.channelCount > 0 else {
        fail("The microphone is busy. Close your call and try again.")
        return
      }
      node.installTap(onBus: 0, bufferSize: 1024, format: format) { buffer, _ in request.append(buffer) }
      hasTap = true
      task = recognizer.recognitionTask(with: request) { [weak self] result, error in
        DispatchQueue.main.async {
          guard let self, self.complete != nil else { return }
          if let result {
            let text = result.bestTranscription.formattedString.trimmingCharacters(in: .whitespacesAndNewlines)
            guard text.count <= 500 else { self.fail("Say one short expense at a time. Nothing was saved."); return }
            if text != self.lastText {
              self.lastText = text
              self.update(text)
              if !self.ending {
                self.silence?.cancel()
                let silence = DispatchWorkItem { [weak self] in self?.finishAudio() }
                self.silence = silence
                DispatchQueue.main.asyncAfter(deadline: .now() + 3, execute: silence)
              }
            }
            if result.isFinal {
              guard !text.isEmpty else { self.fail("I didn't hear an expense. Please try again."); return }
              self.finish(.success(text))
              return
            }
          }
          if error != nil { self.fail("I couldn't finish hearing that expense. Nothing was saved. Please try again.") }
        }
      }
      engine.prepare()
      try engine.start()
      update("")
      for name in [UIApplication.didEnterBackgroundNotification, AVAudioSession.interruptionNotification] {
        observers.append(NotificationCenter.default.addObserver(forName: name, object: nil, queue: .main) { [weak self] _ in
          self?.fail("Recording interrupted. Nothing was saved.")
        })
      }
      observers.append(NotificationCenter.default.addObserver(forName: AVAudioSession.mediaServicesWereResetNotification, object: nil, queue: .main) { [weak self] _ in
        self?.fail("Audio was reset. Nothing was saved. Please try again.")
      })
      observers.append(NotificationCenter.default.addObserver(forName: AVAudioSession.routeChangeNotification, object: nil, queue: .main) { [weak self] notification in
        guard let self, !self.ending else { return }
        let reason = notification.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt
        if reason == AVAudioSession.RouteChangeReason.oldDeviceUnavailable.rawValue
            || (reason == AVAudioSession.RouteChangeReason.categoryChange.rawValue && AVAudioSession.sharedInstance().category != .record) {
          self.fail("Your microphone changed. Nothing was saved. Please try again.")
        }
      })
      let timeout = DispatchWorkItem { [weak self] in self?.finishAudio() }
      self.timeout = timeout
      DispatchQueue.main.asyncAfter(deadline: .now() + 25, execute: timeout)
    } catch {
      fail("The microphone is unavailable. Please try again or type your expense.")
    }
  }

  func finishAudio() {
    guard complete != nil, !ending, request != nil else { return }
    ending = true
    silence?.cancel()
    timeout?.cancel()
    stopAudio(releaseSession: false)
    request?.endAudio()
    // Never save an unfinalized partial transcript after a speech error/timeout.
    let timeout = DispatchWorkItem { [weak self] in
      self?.fail("I couldn't finish hearing that expense. Nothing was saved. Please try again.")
    }
    finalTimeout = timeout
    DispatchQueue.main.asyncAfter(deadline: .now() + 5, execute: timeout)
  }

  func fail(_ message: String) {
    finish(.failure(NSError(domain: "StashExpenseDictation", code: 1, userInfo: [NSLocalizedDescriptionKey: message])))
  }

  private func stopAudio(releaseSession: Bool = true) {
    engine.stop()
    if hasTap { engine.inputNode.removeTap(onBus: 0); hasTap = false }
    guard releaseSession else { return }
    if ownsAudio {
      let session = AVAudioSession.sharedInstance()
      if session.category == .record && session.mode == .measurement {
        try? session.setActive(false, options: .notifyOthersOnDeactivation)
      }
      ownsAudio = false
    }
    restoreAudio()
  }

  private func restoreAudio() {
    let session = AVAudioSession.sharedInstance()
    if let previousAudio, session.category == .record && session.mode == .measurement {
      try? session.setCategory(previousAudio.0, mode: previousAudio.1, options: previousAudio.2)
    }
    previousAudio = nil
  }

  private func finish(_ result: Result<String, Error>) {
    guard let completion = complete else { return }
    complete = nil
    silence?.cancel(); timeout?.cancel(); finalTimeout?.cancel()
    observers.forEach(NotificationCenter.default.removeObserver)
    observers.removeAll()
    stopAudio()
    task?.cancel(); task = nil; request = nil; recognizer = nil
    completion(result)
  }
}
