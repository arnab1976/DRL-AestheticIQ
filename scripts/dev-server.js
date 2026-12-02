#!/usr/bin/env node
/*
 * Minimal static dev server (zero dependencies) for the modular src/ build.
 * Serves src/ so you can edit js/css files and refresh the browser.
 *
 * Run:  node scripts/dev-server.js   (or: npm run dev)
 * Then open http://localhost:4173
 */
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', 'src');
const PORT = process.env.PORT || 4173;
const TYPES = {
  '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript',
  '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml',
};

http.createServer((req, res) => {
  let rel = decodeURIComponent(req.url.split('?')[0]);
  if (rel === '/') rel = '/index.html';
  const file = path.join(ROOT, path.normalize(rel));
  if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end('Forbidden'); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found: ' + rel); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  });
}).listen(PORT, () => {
  console.log(`AestheticIQ dev server → http://localhost:${PORT}`);
  console.log('Serving src/ · edit js/ or css/ and refresh the browser.');
});
