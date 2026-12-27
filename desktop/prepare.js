// Builds the app's pages into desktop/web. Run from the project folder: node desktop/prepare.js
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const web = path.join(__dirname, 'web');
fs.rmSync(web, { recursive: true, force: true });
execSync(`npx expo export --platform web --output-dir "${web}"`, { cwd: root, stdio: 'inherit' });
fs.copyFileSync(path.join(root, 'node_modules/canvaskit-wasm/bin/full/canvaskit.wasm'), path.join(web, 'canvaskit.wasm'));
fs.copyFileSync(path.join(root, 'assets/icon.png'), path.join(__dirname, 'icon.png'));
