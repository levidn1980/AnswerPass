// Rebuilds html.js (the app inside the iPhone shell) and docs/a/index.html (the page people open from a QR code)
// from web/index.html and docs/a/config.js. Run: npm run build:html
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(root, 'web', 'index.html'), 'utf8');
let cfg = '';
try { cfg = fs.readFileSync(path.join(root, 'docs', 'a', 'config.js'), 'utf8'); } catch (e) { console.log('No docs/a/config.js: online answers stay off'); }
const at = src.indexOf('<script>');
if (at < 0) throw new Error('web/index.html has no <script>');
const app = src.slice(0, at) + '<script>' + cfg.replace(/<\/script/gi, '<\\/script') + '</script>\n' + src.slice(at);
fs.writeFileSync(path.join(root, 'html.js'),
  '// AnswerPass web app, packed for the native shell. Generated from web/index.html.\nexport default ' + JSON.stringify(app) + ';\n');
const page = src.slice(0, at) + '<script src="config.js"></script>\n<script>window.AP_PAGE = 1</script>\n' + src.slice(at);
fs.mkdirSync(path.join(root, 'docs', 'a'), { recursive: true });
fs.writeFileSync(path.join(root, 'docs', 'a', 'index.html'), page);
console.log('html.js and docs/a/index.html written,', src.length, 'characters');
