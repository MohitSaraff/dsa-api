import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import healthHandler from '../api/health.js';
import dailyHandler from '../api/daily.js';
import randomHandler from '../api/random.js';
import manifestHandler from '../api/manifest.js';
import problemsHandler from '../api/problems.js';
import problemDetailHandler from '../api/problems/[id].js';
import analyzeHandler from '../api/smart/analyze.js';
import roadmapHandler from '../api/roadmaps/[topic].js';
import hardSetHandler from '../api/roadmaps/[topic]/hard-set.js';
import patternSprintHandler from '../api/drills/pattern-sprint.js';
import parsonsHandler from '../api/drills/parsons.js';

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

  const url = new URL(req.url, 'http://localhost');
  const route = decodeURIComponent(url.pathname);
  req.query = Object.fromEntries(url.searchParams);
  const handlers = new Map([
    ['/health', healthHandler],
    ['/api/health', healthHandler],
    ['/daily', dailyHandler],
    ['/api/daily', dailyHandler],
    ['/random', randomHandler],
    ['/api/random', randomHandler],
    ['/api/manifest', manifestHandler],
    ['/api/problems', problemsHandler],
    ['/api/smart/analyze', analyzeHandler],
    ['/api/drills/pattern-sprint', patternSprintHandler],
    ['/api/drills/parsons', parsonsHandler]
  ]);
  if (handlers.has(route)) return handlers.get(route)(req, res);

  const problemMatch = route.match(/^\/api\/problems\/(\d+)$/);
  if (problemMatch) {
    req.query.id = problemMatch[1];
    return problemDetailHandler(req, res);
  }
  const hardSetMatch = route.match(/^\/api\/roadmaps\/([^/]+)\/hard-set$/);
  if (hardSetMatch) {
    req.query.topic = hardSetMatch[1];
    return hardSetHandler(req, res);
  }
  const roadmapMatch = route.match(/^\/api\/roadmaps\/([^/]+)$/);
  if (roadmapMatch) {
    req.query.topic = roadmapMatch[1];
    return roadmapHandler(req, res);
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
