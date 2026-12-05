#!/usr/bin/env node
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HOST = process.env.HOST ?? '127.0.0.1';
const PORT = Number.parseInt(process.env.PORT ?? '8000', 10);
const INDEX_FILE = 'index.html';
const NOT_FOUND = 'Not Found\n';
const BAD_REQUEST = 'Bad Request\n';

const MIME_TYPES = new Map(Object.entries({
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
}));

function sendText(res, status, body) {
  res.writeHead(status, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(body);
}

async function resolveFile(pathname) {
  const relative = path.normalize(pathname).replace(/^[/\\]+/, '');
  const absolute = path.resolve(ROOT_DIR, relative);
  const insideRoot = absolute === ROOT_DIR || absolute.startsWith(`${ROOT_DIR}${path.sep}`);

  if (!insideRoot || absolute.includes('\0')) {
    return null;
  }

  let info;

  try {
    info = await stat(absolute);
  } catch {
    return null;
  }

  if (info.isDirectory()) {
    const index = path.join(absolute, INDEX_FILE);

    try {
      const indexInfo = await stat(index);
      return indexInfo.isFile() ? { file: index, size: indexInfo.size } : null;
    } catch {
      return null;
    }
  }

  return info.isFile() ? { file: absolute, size: info.size } : null;
}

const server = createServer(async (req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    sendText(res, 405, 'Method Not Allowed\n');
    return;
  }

  let pathname;

  try {
    pathname = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname);
  } catch {
    sendText(res, 400, BAD_REQUEST);
    return;
  }

  const target = await resolveFile(pathname);

  if (!target) {
    sendText(res, 404, NOT_FOUND);
    return;
  }

  const type = MIME_TYPES.get(path.extname(target.file).toLowerCase()) ?? 'application/octet-stream';
  const headers = {
    'Content-Type': type,
    'Content-Length': target.size,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  };

  if (req.method === 'HEAD') {
    res.writeHead(200, headers);
    res.end();
    return;
  }

  const stream = createReadStream(target.file);
  stream.on('error', () => res.destroy());
  res.writeHead(200, headers);
  stream.pipe(res);
});

server.listen(PORT, HOST, () => {
  console.log(`Nook servido em http://localhost:${PORT}/`);
});

server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    console.error(`porta ${PORT} em uso — escolha outra com PORT=<porta> npm run dev`);
  } else {
    console.error(error.message);
  }
  process.exitCode = 1;
});
