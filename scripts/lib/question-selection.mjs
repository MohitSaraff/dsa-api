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

function hashSeed(seed, slug) {
  let hash = 2166136261;
  for (const character of `${seed}:${slug}`) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function createQuestionIndex(problems) {
  const byPatternDifficulty = new Map();
  for (const problem of problems) {
    const key = `${problem.pattern}:${problem.difficulty}`;
    const group = byPatternDifficulty.get(key) ?? [];
    group.push(problem);
    byPatternDifficulty.set(key, group);
  }
  return { problems, patterns: PATTERNS, byPatternDifficulty };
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
  const allProblems = Array.isArray(index) ? index : index.problems;
  let candidates = allProblems;
  if (!Array.isArray(index) && (pattern || allowedDifficulties)) {
    const patterns = pattern ? [pattern] : index.patterns;
    const difficulties = allowedDifficulties
      ? [...allowedDifficulties]
      : ['Easy', 'Medium', 'Hard'];
    candidates = patterns.flatMap(candidatePattern =>
      difficulties.flatMap(candidateDifficulty =>
        index.byPatternDifficulty.get(`${candidatePattern}:${candidateDifficulty}`) ?? []
      )
    );
  }
  const matching = candidates.filter(problem =>
    (!pattern || problem.pattern === pattern) &&
    (!allowedDifficulties || allowedDifficulties.has(problem.difficulty))
  );
  const rawExclude = options.exclude == null ? '' : String(options.exclude).trim();
  const excludedSlugs = rawExclude ? rawExclude.split(',').map(slug => slug.trim()).filter(Boolean) : [];
  if (excludedSlugs.length > 100 ||
      excludedSlugs.some(slug => !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))) {
    throw new QueryValidationError('exclude must contain up to 100 comma-separated problem slugs');
  }
  const excluded = new Set(excludedSlugs);
  const pool = matching.filter(problem => !excluded.has(problem.slug));

  const rawSeed = options.seed == null ? '' : String(options.seed).trim();
  if (rawSeed.length > 64 || /\s/.test(rawSeed)) {
    throw new QueryValidationError('seed must be at most 64 characters and contain no spaces');
  }
  const offset = Number(options.offset ?? 0);
  if (!Number.isSafeInteger(offset) || offset < 0) {
    throw new QueryValidationError('offset must be a non-negative integer');
  }
  if (!rawSeed && offset !== 0) {
    throw new QueryValidationError('offset requires a seed');
  }

  let selected;
  let nextOffset = null;
  let hasMore;
  if (rawSeed) {
    const ordered = [...pool].sort((a, b) =>
      hashSeed(rawSeed, a.slug) - hashSeed(rawSeed, b.slug) ||
      a.slug.localeCompare(b.slug));
    selected = ordered.slice(offset, offset + count);
    const pageEnd = offset + selected.length;
    hasMore = pageEnd < ordered.length;
    if (hasMore) nextOffset = pageEnd;
  } else {
    selected = [...pool];
    const resultCount = Math.min(count, selected.length);
    for (let index = 0; index < resultCount; index += 1) {
      const swapIndex = index + Math.floor(random() * (selected.length - index));
      [selected[index], selected[swapIndex]] = [selected[swapIndex], selected[index]];
    }
    selected = selected.slice(0, resultCount);
    hasMore = selected.length < pool.length;
  }

  return {
    totalAvailable: matching.length,
    remaining: pool.length,
    hasMore,
    nextOffset,
    problems: selected
  };
}
