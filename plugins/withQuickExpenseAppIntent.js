const fs = require('fs');
const path = require('path');
const {
  withAppDelegate,
  withDangerousMod,
  withXcodeProject,
} = require('@expo/config-plugins');

const SWIFT_FILE_NAME = 'QuickExpenseAppIntent.swift';
const APP_DELEGATE_MARKER = 'StashAIAppShortcuts.updateAppShortcutParameters()';
const APP_DELEGATE_RETURN =
  'return super.application(application, didFinishLaunchingWithOptions: launchOptions)';

const SWIFT_SOURCE = `import AppIntents
import UIKit

@available(iOS 16.0, *)
struct QuickExpenseAppIntent: AppIntent {
  static var title: LocalizedStringResource = "Quick Expense"
  static var description = IntentDescription("Open Stash AI's quick expense form.")
  static var openAppWhenRun: Bool = true

  @MainActor
  func perform() async throws -> some IntentResult {
    if let url = URL(string: "stashai://quick-expense") {
      await UIApplication.shared.open(url)
    }

    return .result(dialog: "Opening Quick Expense")
  }
}

@available(iOS 16.0, *)
struct QuickSubscriptionAppIntent: AppIntent {
  static var title: LocalizedStringResource = "Quick Subscription"
  static var description = IntentDescription("Open Stash AI's quick subscription form to track a new recurring charge or free trial.")
  static var openAppWhenRun: Bool = true

  @MainActor
  func perform() async throws -> some IntentResult {
    if let url = URL(string: "stashai://quick-subscription") {
      await UIApplication.shared.open(url)
    }

    return .result(dialog: "Opening Quick Subscription")
  }
}

@available(iOS 16.0, *)
struct StashAIAppShortcuts: AppShortcutsProvider {
  static var shortcutTileColor: ShortcutTileColor = .teal

  static var appShortcuts: [AppShortcut] {
    AppShortcut(
      intent: QuickExpenseAppIntent(),
      phrases: [
        "Quick expense in \\(.applicationName)",
        "Log expense in \\(.applicationName)",
        "Add expense in \\(.applicationName)",
        "Open quick expense in \\(.applicationName)",
      ],
      shortTitle: "Quick Expense",
      systemImageName: "bolt.fill"
    )
    AppShortcut(
      intent: QuickSubscriptionAppIntent(),
      phrases: [
        "Quick subscription in \\(.applicationName)",
        "Track subscription in \\(.applicationName)",
        "Add subscription in \\(.applicationName)",
        "New free trial in \\(.applicationName)",
        "Track free trial in \\(.applicationName)",
      ],
      shortTitle: "Quick Subscription",
      systemImageName: "creditcard.fill"
    )
  }
}
`;

function withQuickExpenseSwiftFile(config) {
  return withDangerousMod(config, [
    'ios',
    async (modConfig) => {
      // Derive source root directly from project config to avoid AppDelegate filesystem lookup,
      // which fails on a fresh EAS prebuild before native files are generated.
      const sourceRoot = path.join(
        modConfig.modRequest.platformProjectRoot,
        modConfig.modRequest.projectName
      );
      const swiftPath = path.join(sourceRoot, SWIFT_FILE_NAME);
      await fs.promises.writeFile(swiftPath, SWIFT_SOURCE);
      return modConfig;
    },
  ]);
}

function withQuickExpenseAppDelegate(config) {
  return withAppDelegate(config, (modConfig) => {
    if (modConfig.modResults.language !== 'swift') {
      throw new Error('Quick Expense App Shortcut requires a Swift AppDelegate.');
    }

    if (modConfig.modResults.contents.includes(APP_DELEGATE_MARKER)) {
      return modConfig;
    }

    if (!modConfig.modResults.contents.includes(APP_DELEGATE_RETURN)) {
      throw new Error('Could not find the AppDelegate launch return line for Quick Expense App Shortcut setup.');
    }

    modConfig.modResults.contents = modConfig.modResults.contents.replace(
      APP_DELEGATE_RETURN,
      `if #available(iOS 16.0, *) {\n      ${APP_DELEGATE_MARKER}\n    }\n\n    ${APP_DELEGATE_RETURN}`,
    );

    return modConfig;
  });
}

function withQuickExpenseXcodeProject(config) {
  return withXcodeProject(config, (modConfig) => {
    const project = modConfig.modResults;
    const projectName = modConfig.modRequest.projectName;
    const targetUuid = project.getFirstTarget().uuid;
    const groupKey =
      project.findPBXGroupKey({ name: projectName }) ??
      project.findPBXGroupKey({ path: projectName });
    const filePath = `${projectName}/${SWIFT_FILE_NAME}`;

    if (!groupKey) {
      throw new Error(`Could not find the ${projectName} Xcode group for Quick Expense App Shortcut setup.`);
    }

    if (!project.hasFile(filePath)) {
      project.addSourceFile(
        filePath,
        { target: targetUuid, lastKnownFileType: 'sourcecode.swift' },
        groupKey,
      );
    }

    return modConfig;
  });
}

module.exports = function withQuickExpenseAppIntent(config) {
  config = withQuickExpenseSwiftFile(config);
  config = withQuickExpenseAppDelegate(config);
  config = withQuickExpenseXcodeProject(config);
  return config;
};
