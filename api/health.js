import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const manifestPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public/data/manifest.json');

export default function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=300');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  return res.status(200).json({ status: 'ok', version: manifest.version, totalProblems: manifest.totalProblems });
}
