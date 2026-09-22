/* global __dirname */
const fs = require('fs');
const path = require('path');
const {
  withAppDelegate,
  withDangerousMod,
  withXcodeProject,
  withInfoPlist,
} = require('@expo/config-plugins');

const SWIFT_FILE_NAME = 'QuickExpenseAppIntent.swift';
const APP_DELEGATE_MARKER = 'StashAIAppShortcuts.updateAppShortcutParameters()';
const APP_DELEGATE_RETURN =
  'return super.application(application, didFinishLaunchingWithOptions: launchOptions)';

const SWIFT_SOURCE = fs.readFileSync(path.join(__dirname, 'siri/StashAppIntents.swift'), 'utf8');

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
  config = withInfoPlist(config, modConfig => {
    modConfig.modResults.NSSpeechRecognitionUsageDescription = 'Stash turns your spoken purchase into an expense. Audio may be processed by Apple when on-device recognition is unavailable.';
    // NSMicrophoneUsageDescription is NOT set here: expo-camera and
    // expo-image-picker run later (mods apply in reverse order) and overwrite it,
    // so its wording lives in their microphonePermission options in app.json.
    // A real app-name synonym lets the applicationName token match "Stash it".
    const names = modConfig.modResults.INAlternativeAppNames ?? [];
    if (!names.some(item => item.INAlternativeAppName === 'Stash')) {
      modConfig.modResults.INAlternativeAppNames = [...names, { INAlternativeAppName: 'Stash', INAlternativeAppNamePronunciationHint: 'stash' }];
    }
    return modConfig;
  });
  config = withQuickExpenseSwiftFile(config);
  config = withQuickExpenseAppDelegate(config);
  config = withQuickExpenseXcodeProject(config);
  return config;
};
