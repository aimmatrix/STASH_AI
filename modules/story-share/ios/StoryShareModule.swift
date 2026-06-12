// Local Expo module backing lib/storyShare.ts.
//
// Instagram Stories and Snapchat Creative Kit both receive content the same
// way: the sharing app writes image data (+ metadata) to UIPasteboard under
// app-specific keys, then opens a URL scheme; the target app reads the
// pasteboard on launch. There is no SDK requirement for this App-to-App flow —
// only the pasteboard keys and scheme, which the JS layer supplies.

import ExpoModulesCore
import UIKit

public class StoryShareModule: Module {
  public func definition() -> ModuleDefinition {
    Name("StoryShare")

    // True when the scheme's app is installed. Requires the scheme to be
    // listed in LSApplicationQueriesSchemes (app.json ios.infoPlist).
    AsyncFunction("canOpen") { (urlString: String, promise: Promise) in
      guard let url = URL(string: urlString) else {
        promise.resolve(false)
        return
      }
      promise.resolve(UIApplication.shared.canOpenURL(url))
    }.runOnQueue(.main)

    // Writes the image (file path or file:// URI) to the general pasteboard
    // under `imageKey`, appends any extra string entries (e.g. Snapchat's
    // clientID key) as SEPARATE pasteboard items per the Creative Kit contract,
    // then opens `urlString`. Pasteboard content expires after 5 minutes so
    // stale captures never leak into later pastes.
    AsyncFunction("shareToStory") { (urlString: String, imagePath: String, imageKey: String, extraItems: [String: String], promise: Promise) in
      guard let url = URL(string: urlString) else {
        promise.reject("ERR_URL", "Invalid URL: \(urlString)")
        return
      }
      guard UIApplication.shared.canOpenURL(url) else {
        promise.resolve(false)
        return
      }
      let cleanPath = imagePath.hasPrefix("file://")
        ? String(imagePath.dropFirst("file://".count))
        : imagePath
      guard let imageData = FileManager.default.contents(atPath: cleanPath) else {
        promise.reject("ERR_IMAGE", "Could not read image at \(cleanPath)")
        return
      }

      var items: [[String: Any]] = [[imageKey: imageData]]
      for (key, value) in extraItems {
        items.append([key: value])
      }

      let options: [UIPasteboard.OptionsKey: Any] = [
        .expirationDate: Date().addingTimeInterval(60 * 5),
      ]
      UIPasteboard.general.setItems(items, options: options)

      UIApplication.shared.open(url, options: [:]) { success in
        promise.resolve(success)
      }
    }.runOnQueue(.main)
  }
}
