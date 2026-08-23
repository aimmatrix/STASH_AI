/**
 * Jest mock for @bacons/apple-targets. The real module's compiled
 * ExtensionStorage.js dereferences the `expo` global (installed by
 * expo-modules-core at runtime), which doesn't exist under jest — importing
 * it throws ReferenceError and takes down every suite that transitively pulls
 * lib/widgetSnapshot.ts. Widgets are iOS-runtime-only; tests only need the
 * shape.
 */
class ExtensionStorage {
  constructor(appGroup) { this.appGroup = appGroup; }
  set() {}
  get() { return null; }
  remove() {}
  static reloadWidget() {}
  static reloadControls() {}
}
module.exports = { __esModule: true, ExtensionStorage };
