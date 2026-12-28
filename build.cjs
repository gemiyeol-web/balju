// Node 22+, no npm install. Keep script order, shared scope and whitespace.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
process.chdir(__dirname);
const file = 'orderdesk.html';
const token = /\{\{desk:([a-zA-Z0-9_./-]+)\}\}/g;
// The exact text matters inside scripts, styles and inline templates.
const {createHash} = require('node:crypto');
const pins = JSON.parse(fs.readFileSync('src/shared/lock.json', 'utf8'));
const sharedToken = /\{\{shared:([\w-]+\.(?:js|css))\}\}/g;
const sharedFiles = new Set();
function includeShared(_, name) {
  const source = fs.readFileSync(path.join('src/shared', name), 'utf8').replace(/\r\n/g, '\n');
  const digest = createHash('sha256').update(source).digest('hex');
  if (digest !== pins[name]) throw Error('Run shared sync for ' + name);
  sharedFiles.add(name);
  return source;
}
const used = new Set();
function read(name) {
  if (!/^(html|css|js|vendor|data)\/[\w.-]+\.(html|css|js|json)$/.test(name) || used.has(name))
    throw Error('Invalid or duplicate include: ' + name);
  used.add(name);
  return fs.readFileSync(path.join('src', name), 'utf8').replace(/\r\n/g, '\n').replace(sharedToken, includeShared);
}
const template = fs.readFileSync('src/index.html', 'utf8').replace(/\r\n/g, '\n');
const html = template.replace(token, (_, name) => read(name));
if (sharedFiles.size !== Object.keys(pins).length || html.includes('{{shared:')) throw Error('Check shared module list');
if (!used.size || html.includes('{{desk:') || !/<\/html>/i.test(html) || Buffer.byteLength(html) > 32*1024*1024)
  throw Error('Invalid HTML output');
for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
  if (/\btype\s*=\s*["'](?!text\/javascript|application\/javascript)/i.test(match[1])) continue;
  new vm.Script(match[2], {filename:file+'@'+match.index});
}
if (process.argv.includes('--check')) {
  if (!Buffer.from(html).equals(fs.readFileSync(file))) throw Error(file+' differs from build');
} else {
  fs.writeFileSync(file, html);
}
console.log(file, used.size, 'parts', Buffer.byteLength(html), 'bytes');
