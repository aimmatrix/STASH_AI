const fs = require('fs');
const path = require('path');

/** Resolve lucide export names (incl. aliases) to dist/esm/icons/* paths. */
function buildLucideIconPathMap() {
    const barrelPath = path.join(
        __dirname,
        'node_modules/lucide-react-native/dist/esm/lucide-react-native.js',
    );
    const source = fs.readFileSync(barrelPath, 'utf8');
    const map = {};
    const exportRe = /export \{([^}]+)\} from '\.\/icons\/([^']+)'/g;
    let match;
    while ((match = exportRe.exec(source)) !== null) {
        const [, namesBlock, iconPath] = match;
        const iconRel = iconPath.replace(/\.js$/, '');
        for (const part of namesBlock.split(',')) {
            const nameMatch = part.match(/default as (\w+)/);
            if (nameMatch) {
                map[nameMatch[1]] = iconRel;
            }
        }
    }
    return map;
}

const lucideIconPaths = buildLucideIconPathMap();

module.exports = function (api) {
    api.cache(true);
    return {
        presets: [
            'babel-preset-expo',
            'nativewind/babel'
        ],
        plugins: [
            ['transform-imports', {
                'lucide-react-native': {
                    transform: (importName) => {
                        const rel = lucideIconPaths[importName];
                        if (!rel) {
                            throw new Error(`babel-plugin-transform-imports: unknown lucide icon "${importName}"`);
                        }
                        return `lucide-react-native/dist/esm/icons/${rel}`;
                    },
                },
            }],
        ],
    };
};
