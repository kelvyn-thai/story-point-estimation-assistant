import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(fileURLToPath(import.meta.url), '..', '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const port = Number(process.env.PORT) || 4173;

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  let path = normalize(url.pathname).replace(/^(\.\.[/\\])+/, '');
  if (path === '/' || path === '') path = '/index.html';
  if (!/^\/(index\.html|styles\.css|src\/[\w.-]+|demo\/[\w.-]+)$/.test(path)) { res.writeHead(404).end('not found'); return; }
  try {
    let body = await readFile(join(root, path));
    if (path === '/index.html' && url.searchParams.has('stub')) {
      body = Buffer.from(body.toString().replace('<script src="src/core.js">', '<script src="demo/stub.js?mode=' + (url.searchParams.get('stub') || 'ok') + '"></script>\n<script src="src/core.js">'));
    }
    res.writeHead(200, { 'content-type': types[extname(path)] || 'text/plain', 'cache-control': 'no-store' }).end(body);
  } catch { res.writeHead(404).end('not found'); }
}).listen(port, '127.0.0.1', () => console.log('http://127.0.0.1:' + port));
