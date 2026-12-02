#!/usr/bin/env node
/*
 * AestheticIQ smoke test (zero dependencies).
 * Verifies the front-end modules concatenate into valid JS and the build
 * produces both outputs. Run: node scripts/smoke-test.js  (or npm test)
 */
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
let failures = 0;
const ok = (m) => console.log('  ✓ ' + m);
const bad = (m) => { console.error('  ✗ ' + m); failures++; };

console.log('AestheticIQ smoke test\n');

// 1. all JS modules parse
const JS = ['01-data.js','02-core.js','03-render-slide.js','04-load.js','05-engine.js','06-cv.js','07-pptx.js'];
let concat = '';
for (const m of JS) {
  const src = fs.readFileSync(path.join(ROOT, 'src/js', m), 'utf8');
  concat += src + '\n';
  try { new Function(src); ok(`${m} parses`); }
  catch (e) { bad(`${m} parse error: ${e.message}`); }
}
// 2. concatenation parses (module order is valid)
try { new Function(concat); ok('modules concatenate into valid JS'); }
catch (e) { bad('concatenation error: ' + e.message); }

// 3. data sanity: 10 principles, 40 brands
const data = fs.readFileSync(path.join(ROOT, 'src/js/01-data.js'), 'utf8');
const brands = (data.match(/mol:\s*"/g) || []).length;
const prins = (data.match(/\bpr:"P\d+"/g) || data.match(/pr:"P/g) || []).length;
brands === 40 ? ok('40 brands defined') : bad(`expected 40 brands, found ${brands}`);

// 4. build runs and emits both outputs
try {
  execSync('node scripts/build.js', { cwd: ROOT, stdio: 'ignore' });
  ['dist/index.html', 'dist/AestheticIQ.html', 'dist/css/styles.css', 'dist/js/07-pptx.js']
    .forEach(f => fs.existsSync(path.join(ROOT, f)) ? ok(`built ${f}`) : bad(`missing ${f}`));
  // single file must inline styles + script
  const single = fs.readFileSync(path.join(ROOT, 'dist/AestheticIQ.html'), 'utf8');
  single.includes('<style>') ? ok('single file inlines CSS') : bad('single file missing inlined CSS');
  single.includes('buildPptx') ? ok('single file inlines PPTX engine') : bad('single file missing JS');
} catch (e) { bad('build failed: ' + e.message); }

console.log('\n' + (failures ? `FAILED (${failures})` : 'ALL PASSED'));
process.exit(failures ? 1 : 0);
