import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', jpg: 'image/jpeg', png: 'image/png' }, port = +process.argv[2] || 8080;
createServer(async (q, r) => {
  const path = new URL(q.url, 'http://x').pathname, f = path.endsWith('/') ? path + 'index.html' : path;
  try { const d = await readFile(new URL('..' + f, import.meta.url)); r.writeHead(200, { 'content-type': types[f.split('.').pop()] || 'text/plain', 'cache-control': 'no-store' }).end(d); } catch { r.writeHead(404).end(); }
}).listen(port, () => console.log('http://localhost:' + port));
