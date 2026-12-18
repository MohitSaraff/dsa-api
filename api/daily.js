import { loadIndex } from '../lib/index-store.mjs';
import { createApiHandler } from '../lib/response.mjs';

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

function summary(problem) {
  return {
    id: problem.id,
    slug: problem.slug,
    title: problem.title,
    difficulty: problem.difficulty,
    primary_pattern: problem.primary_pattern,
    difficulty_score: problem.difficulty_score,
    estimated_minutes: problem.estimated_minutes
  };
}

export default createApiHandler(() => {
  const index = loadIndex();
  const date = utcDate();
  const problem = index.problems[hashDate(date) % index.total_problems];
  const hardProblems = (index.byPattern.get(problem.primary_pattern) ?? [])
    .filter(candidate => candidate.difficulty === 'Hard' && candidate.id !== problem.id);
  const hardBonus = hardProblems.length
    ? hardProblems[hashDate(`${date}:hard`) % hardProblems.length]
    : null;
  return {
    count: hardBonus ? 2 : 1,
    data: {
      date,
      problem: summary(problem),
      hard_bonus: hardBonus ? summary(hardBonus) : null
    }
  };
}, 'public, max-age=0, s-maxage=3600, stale-while-revalidate=600');
