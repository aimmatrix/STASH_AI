// Standalone esbuild build producing a browser-renderable ESM dist for the
// scoped Stash AI presentational atoms, by compiling the app's real React
// Native source through react-native-web.
//
// Run from repo root:  node .design-sync/rnw/build.mjs
// Output:              .design-sync/rnw/dist/index.js  (ESM, react/react-dom external)
//
// esbuild is borrowed from the staged converter deps (.ds-sync/node_modules),
// so this needs the design-sync scripts staged first (see .design-sync/NOTES.md).
import { createRequire } from 'module';
import path from 'path';

const require = createRequire(import.meta.url);
const root = process.cwd();
const esbuild = require(path.resolve(root, '.ds-sync/node_modules/esbuild'));

// Redirect the app contexts that drag in native modules to local stubs.
const stubs = {
  name: 'stash-rnw-stubs',
  setup(b) {
    b.onResolve({ filter: /context\/ProStatusContext$/ }, () => ({
      path: path.resolve(root, '.design-sync/rnw/stubs/ProStatusContext.tsx'),
    }));
  },
};

await esbuild.build({
  entryPoints: [path.resolve(root, '.design-sync/rnw/entry.tsx')],
  bundle: true,
  format: 'esm',
  outfile: path.resolve(root, '.design-sync/rnw/dist/index.js'),
  absWorkingDir: root,
  tsconfig: path.resolve(root, 'tsconfig.json'),
  jsx: 'automatic',
  loader: { '.js': 'jsx', '.ts': 'ts', '.tsx': 'tsx' },
  alias: {
    'react-native': 'react-native-web',
    'lucide-react-native': 'lucide-react',
  },
  // React is provided by the design-sync bundle/_vendor at render time.
  external: ['react', 'react-dom', 'react/jsx-runtime', 'react/jsx-dev-runtime'],
  define: { 'process.env.NODE_ENV': '"production"', __DEV__: 'false' },
  plugins: [stubs],
  logLevel: 'info',
});

console.log('✓ built .design-sync/rnw/dist/index.js');
