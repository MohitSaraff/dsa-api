import { PATTERNS } from './classifier.mjs';

const difficultyNames = new Map([
  ['easy', 'Easy'],
  ['medium', 'Medium'],
  ['hard', 'Hard']
]);

const audienceDifficulties = {
  student: new Set(['Easy', 'Medium']),
  professional: new Set(['Medium', 'Hard'])
};

export class QueryValidationError extends Error {}

function normalizeDifficulty(value) {
  if (value == null || value === '') return null;
  const difficulty = difficultyNames.get(String(value).trim().toLowerCase());
  if (!difficulty) throw new QueryValidationError('difficulty must be Easy, Medium, or Hard');
  return difficulty;
}

export function selectRandomProblems(index, options = {}, random = Math.random) {
  const countValue = options.count ?? 10;
  const count = Number(countValue);
  if (!Number.isSafeInteger(count) || count < 1 || count > 50) {
    throw new QueryValidationError('count must be an integer between 1 and 50');
  }

  const rawAudience = options.audience == null ? '' : String(options.audience).trim().toLowerCase();
  const audience = rawAudience === 'pro' ? 'professional' : rawAudience;
  if (audience && !Object.hasOwn(audienceDifficulties, audience)) {
    throw new QueryValidationError('audience must be student or professional');
  }

  const pattern = options.pattern == null ? '' : String(options.pattern).trim().toLowerCase();
  if (pattern && !PATTERNS.includes(pattern)) {
    throw new QueryValidationError(`pattern must be one of: ${PATTERNS.join(', ')}`);
  }

  const difficulty = normalizeDifficulty(options.difficulty);
  const allowedDifficulties = difficulty
    ? new Set([difficulty])
    : audience ? audienceDifficulties[audience] : null;
  const pool = index.filter(problem =>
    (!pattern || problem.pattern === pattern) &&
    (!allowedDifficulties || allowedDifficulties.has(problem.difficulty))
  );

  const selected = [...pool];
  const resultCount = Math.min(count, selected.length);
  for (let index = 0; index < resultCount; index += 1) {
    const swapIndex = index + Math.floor(random() * (selected.length - index));
    [selected[index], selected[swapIndex]] = [selected[swapIndex], selected[index]];
  }

  return {
    totalAvailable: pool.length,
    problems: selected.slice(0, resultCount)
  };
}
