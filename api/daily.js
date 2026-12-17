import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const indexPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public/data/index.json');

function utcDate() {
  return new Date().toISOString().slice(0, 10);
}

function hashDate(date) {
  let hash = 2166136261;
  for (const character of date) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export default function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=600');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  const date = utcDate();
  const index = JSON.parse(readFileSync(indexPath, 'utf8'));
  const verified = index.filter(problem => problem.hasPythonJudge);
  if (!verified.length) return res.status(503).json({ error: 'No verified problems are available' });
  const problem = verified[hashDate(date) % verified.length];
  return res.status(200).json({
    date,
    problemSlug: problem.slug,
    title: problem.title,
    difficulty: problem.difficulty,
    pattern: problem.pattern
  });
}
