// Rebuilds html.js from web/index.html. Run: npm run build:html
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'web', 'index.html'), 'utf8');
fs.writeFileSync(path.join(__dirname, '..', 'html.js'),
  '// AnswerPass web app, packed for the native shell. Generated from web/index.html.\nexport default ' + JSON.stringify(src) + ';\n');
console.log('html.js written,', src.length, 'characters');
