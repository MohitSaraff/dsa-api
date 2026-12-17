import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { QueryValidationError, selectRandomProblems } from '../scripts/lib/question-selection.mjs';

const indexPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public/data/index.json');

export default function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });

  const query = req.query ?? Object.fromEntries(new URL(req.url, 'http://localhost').searchParams);
  try {
    const index = JSON.parse(readFileSync(indexPath, 'utf8'));
    const result = selectRandomProblems(index, query);
    return res.status(200).json({
      totalAvailable: result.totalAvailable,
      remaining: result.remaining,
      returned: result.problems.length,
      hasMore: result.hasMore,
      nextOffset: result.nextOffset,
      problems: result.problems
    });
  } catch (error) {
    if (error instanceof QueryValidationError) {
      return res.status(400).json({ error: error.message });
    }
    throw error;
  }
}
