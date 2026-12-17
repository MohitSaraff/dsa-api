import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import healthHandler from '../api/health.js';
import dailyHandler from '../api/daily.js';
import randomHandler from '../api/random.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const publicDir = path.join(root, 'public');
const port = Number(process.env.PORT ?? 3000);

const server = createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.status = code => {
    res.statusCode = code;
    return res;
  };
  res.json = value => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify(value));
  };

  const route = new URL(req.url, 'http://localhost').pathname;
  if (route === '/health' || route === '/api/health') {
    return healthHandler(req, res);
  }
  if (route === '/daily' || route === '/api/daily') {
    return dailyHandler(req, res);
  }
  if (route === '/random' || route === '/api/random') {
    return randomHandler(req, res);
  }

  const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  const relativePath = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const filePath = path.resolve(publicDir, relativePath);
  if (!filePath.startsWith(`${publicDir}${path.sep}`)) {
    res.statusCode = 403;
    return res.end('Forbidden');
  }

  try {
    const fileStat = await stat(filePath);
    if (!fileStat.isFile()) throw new Error('Not a file');
    const body = await readFile(filePath);
    res.setHeader('Content-Type', filePath.endsWith('.json') ? 'application/json; charset=utf-8' : 'application/octet-stream');
    res.statusCode = 200;
    res.end(body);
  } catch {
    res.statusCode = 404;
    res.end('Not found');
  }
});

server.listen(port, () => {
  console.log(`DSA API available at http://localhost:${port}`);
});
