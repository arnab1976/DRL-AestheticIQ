#!/usr/bin/env node
/*
 * AestheticIQ build script (zero dependencies).
 *
 * Produces TWO things in dist/:
 *   1. dist/index.html          — modular build (links css/ and js/ files)
 *   2. dist/AestheticIQ.html    — single self-contained file (CSS + JS inlined)
 *
 * The single-file output is byte-for-byte the "one HTML" deliverable:
 * open it in any browser with no server. The modular output is for local
 * development with the dev server (npm run dev).
 *
 * Run:  node scripts/build.js      (or: npm run build)
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'src');
const DIST = path.join(ROOT, 'dist');

// JS modules, in load order
const JS_MODULES = [
  '01-data.js', '02-core.js', '03-render-slide.js',
  '04-load.js', '05-engine.js', '06-cv.js', '07-pptx.js',
  '08-regression.js', '09-report.js', '10-persist.js', '11-harden.js',
];

function read(p) { return fs.readFileSync(p, 'utf8'); }

function clean() {
  fs.rmSync(DIST, { recursive: true, force: true });
  fs.mkdirSync(path.join(DIST, 'css'), { recursive: true });
  fs.mkdirSync(path.join(DIST, 'js'), { recursive: true });
}

function copyModular() {
  // CSS
  fs.copyFileSync(path.join(SRC, 'css/styles.css'), path.join(DIST, 'css/styles.css'));
  // JS modules
  JS_MODULES.forEach(m => fs.copyFileSync(path.join(SRC, 'js', m), path.join(DIST, 'js', m)));
  // assets (home imagery etc.)
  const assetsSrc = path.join(SRC, 'assets');
  const assetsDist = path.join(DIST, 'assets');
  if (fs.existsSync(assetsSrc)) {
    fs.mkdirSync(assetsDist, { recursive: true });
    fs.readdirSync(assetsSrc).forEach(f => {
      fs.copyFileSync(path.join(assetsSrc, f), path.join(assetsDist, f));
    });
  }
  // index.html
  fs.copyFileSync(path.join(SRC, 'index.html'), path.join(DIST, 'index.html'));
  console.log('✓ dist/index.html           (modular build)');
}

function buildSingleFile() {
  const css = read(path.join(SRC, 'css/styles.css'));
  const js = JS_MODULES.map(m => read(path.join(SRC, 'js', m))).join('\n\n');
  let html = read(path.join(SRC, 'index.html'));

  // inline CSS
  html = html.replace(
    '<link rel="stylesheet" href="css/styles.css">',
    '<style>\n' + css + '\n</style>'
  );
  // remove the module <script src> tags
  html = html.replace(/<!-- App modules[\s\S]*?11-harden\.js"><\/script>/,
    '<!-- App (inlined) -->\n<script>\n' + js + '\n</script>');
  // the boot <script> stays as-is

  fs.writeFileSync(path.join(DIST, 'AestheticIQ.html'), html);
  console.log('✓ dist/AestheticIQ.html     (single self-contained file)');
}

clean();
copyModular();
buildSingleFile();
console.log('\nBuild complete → ' + path.relative(process.cwd(), DIST));
console.log('Open dist/AestheticIQ.html directly, or run `npm run dev` for the modular version.');
