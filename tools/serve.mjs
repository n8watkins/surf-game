import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
const types = { html: 'text/html', jpg: 'image/jpeg' };
createServer(async (q, r) => {
  const path = new URL(q.url, 'http://x').pathname;
  try {
    const f = path === '/' ? '/index.html' : path;
    r.writeHead(200, { 'content-type': types[f.split('.').pop()] || 'text/plain' }).end(await readFile(new URL('..' + f, import.meta.url)));
  } catch { r.writeHead(404).end(); }
}).listen(8080, () => console.log('http://localhost:8080'));
