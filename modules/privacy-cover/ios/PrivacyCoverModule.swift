// Local Expo module backing the app-switcher cover in components/BiometricVault.tsx.
//
// iOS takes the app-switcher card when the app RESIGNS ACTIVE (swipe up and
// hold never reaches "background"), and it does not wait for React to render.
// A JS overlay driven by AppState therefore arrives after the snapshot. This
// module shows the cover synchronously on the main thread inside the
// willResignActive notification, in its own window above every other window,
// so presented screens and <Modal>s are hidden too.

import ExpoModulesCore
import UIKit

public class PrivacyCoverModule: Module {
  private var enabled = false
  private var coverWindow: UIWindow?
  private var observers: [NSObjectProtocol] = []

  public func definition() -> ModuleDefinition {
    Name("PrivacyCover")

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
        self?.hide()
      },
    ]
  }

  private func show() {
    guard coverWindow == nil,
      let scene = UIApplication.shared.connectedScenes
        .compactMap({ $0 as? UIWindowScene })
        .first(where: { $0.activationState != .unattached })
    else { return }

    let controller = UIViewController()
    controller.view.backgroundColor = UIColor(red: 17 / 255, green: 24 / 255, blue: 39 / 255, alpha: 1)

    let label = UILabel()
    label.attributedText = NSAttributedString(string: "STASH AI", attributes: [
      .font: UIFont.systemFont(ofSize: 20, weight: .bold),
      .foregroundColor: UIColor.white,
      .kern: 2,
    ])
    label.translatesAutoresizingMaskIntoConstraints = false
    controller.view.addSubview(label)
    NSLayoutConstraint.activate([
      label.centerXAnchor.constraint(equalTo: controller.view.centerXAnchor),
      label.centerYAnchor.constraint(equalTo: controller.view.centerYAnchor),
    ])

    let window = UIWindow(windowScene: scene)
    window.windowLevel = .alert + 1
    window.rootViewController = controller
    // Visible without becoming key, so focus and the keyboard are untouched.
    window.isHidden = false
    coverWindow = window
  }

  private func hide() {
    coverWindow?.isHidden = true
    coverWindow = nil
  }
}
