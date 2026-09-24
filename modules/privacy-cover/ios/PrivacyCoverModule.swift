// Local Expo module backing the app-switcher cover in components/BiometricVault.tsx.
//
// iOS takes the app-switcher card when the app RESIGNS ACTIVE (swipe up and
// hold never reaches "background"), and it does not wait for React to render.
// A JS overlay driven by AppState therefore arrives after the snapshot. This
// module shows the cover synchronously on the main thread inside the
// willResignActive notification, in its own window above every other window,
// so presented screens and <Modal>s are hidden too.
//
// While the vault is locked the cover stays up after the app becomes active
// again and shows its own unlock button: the JS lock screen lives in the root
// view, so an open <Modal> would otherwise draw on top of it.

import ExpoModulesCore
import UIKit

public class PrivacyCoverModule: Module {
  private var enabled = false
  private var locked = false
  private var coverWindow: UIWindow?
  private var unlockControls: UIView?
  private var observers: [NSObjectProtocol] = []

  public func definition() -> ModuleDefinition {
    Name("PrivacyCover")

    Events("onUnlockPress")

    OnCreate {
      DispatchQueue.main.async { self.observe() }
    }

    OnDestroy {
      DispatchQueue.main.async {
        self.observers.forEach { NotificationCenter.default.removeObserver($0) }
        self.observers.removeAll()
        self.hide()
      }
    }

    // JS turns this on while the Face ID lock is on, and off when it's off
    // or the user signs out.
    Function("setEnabled") { (enabled: Bool) in
      DispatchQueue.main.async {
        self.enabled = enabled
        if !enabled { self.hide() }
      }
    }

    // Mirrors the vault's lock. Locking never shows the cover by itself (a
    // cold start keeps the JS lock screen and splash); it only keeps an
    // existing cover up when the app comes back. Unlocking removes it.
    Function("setLocked") { (locked: Bool) in
      DispatchQueue.main.async {
        self.locked = locked
        if locked {
          self.unlockControls?.isHidden = false
        } else {
          self.hide()
        }
      }
    }
  }

  private func observe() {
    guard observers.isEmpty else { return }
    let center = NotificationCenter.default
    let show: (Notification) -> Void = { [weak self] _ in
      guard let self = self, self.enabled else { return }
      self.show()
    }
    observers = [
      center.addObserver(forName: UIApplication.willResignActiveNotification, object: nil, queue: .main, using: show),
      // Belt and braces: if the cover was enabled after resign-active fired.
      center.addObserver(forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: .main, using: show),
      center.addObserver(forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main) { [weak self] _ in
        guard let self = self, !self.locked else { return }
        self.hide()
      },
    ]
  }

  private func show() {
    guard coverWindow == nil,
      let scene = UIApplication.shared.connectedScenes
        .compactMap({ $0 as? UIWindowScene })
        .first(where: { $0.activationState != .unattached })
    else { return }

    let green = UIColor(red: 16 / 255, green: 185 / 255, blue: 129 / 255, alpha: 1)
    let controller = UIViewController()
    let root = controller.view!
    root.backgroundColor = UIColor(red: 17 / 255, green: 24 / 255, blue: 39 / 255, alpha: 1)

    let title = UILabel()
    title.attributedText = NSAttributedString(string: "STASH AI", attributes: [
      .font: UIFont.systemFont(ofSize: 20, weight: .bold),
      .foregroundColor: UIColor.white,
      .kern: 2,
    ])

    let lockedLabel = UILabel()
    lockedLabel.text = "Vault Locked"
    lockedLabel.textColor = .white
    lockedLabel.font = UIFont.systemFont(ofSize: 24, weight: .semibold)

    var config = UIButton.Configuration.plain()
    config.title = "Tap to Unlock"
    config.baseForegroundColor = green
    config.contentInsets = NSDirectionalEdgeInsets(top: 12, leading: 32, bottom: 12, trailing: 32)
    config.titleTextAttributesTransformer = UIConfigurationTextAttributesTransformer { attrs in
      var attrs = attrs
      attrs.font = UIFont.systemFont(ofSize: 16, weight: .semibold)
      return attrs
    }
    let button = UIButton(configuration: config, primaryAction: UIAction { [weak self] _ in
      self?.sendEvent("onUnlockPress")
    })
    button.layer.cornerRadius = 24
    button.layer.borderWidth = 1
    button.layer.borderColor = green.cgColor
    button.backgroundColor = green.withAlphaComponent(0.1)
    button.accessibilityLabel = "Unlock with Face ID"

    let controls = UIStackView(arrangedSubviews: [lockedLabel, button])
    controls.axis = .vertical
    controls.alignment = .center
    controls.spacing = 32
    controls.isHidden = !locked

    let stack = UIStackView(arrangedSubviews: [title, controls])
    stack.axis = .vertical
    stack.alignment = .center
    stack.spacing = 48
    stack.translatesAutoresizingMaskIntoConstraints = false
    root.addSubview(stack)
    NSLayoutConstraint.activate([
      stack.centerXAnchor.constraint(equalTo: root.centerXAnchor),
      stack.centerYAnchor.constraint(equalTo: root.centerYAnchor),
    ])

    let window = UIWindow(windowScene: scene)
    window.windowLevel = .alert + 1
    window.rootViewController = controller
    // Visible without becoming key, so focus and the keyboard are untouched.
    window.isHidden = false
    coverWindow = window
    unlockControls = controls
  }

  private func hide() {
    coverWindow?.isHidden = true
    coverWindow = nil
    unlockControls = nil
  }
}
