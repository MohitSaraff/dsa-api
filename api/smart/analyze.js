import { analyzeLearner } from '../../lib/learning.mjs';
import { loadIndex } from '../../lib/index-store.mjs';
import { getQuery, parseFields, parseInteger, parseSolvedSet } from '../../lib/query.mjs';
import { createApiHandler } from '../../lib/response.mjs';

const analysisFields = new Set([
  'solved_count',
  'topic_mastery',
  'pattern_mastery',
  'weakest_patterns',
  'current_readiness_tier',
  'top_recommendations'
]);

export default createApiHandler(req => {
  const index = loadIndex();
  const solved = parseSolvedSet(req, index);
  const fields = parseFields(req, analysisFields);
  const analysis = analyzeLearner(index, solved);
  const recommendationLimit = parseInteger(
    getQuery(req, 'recommendation_limit'),
    'recommendation_limit',
    { min: 1, max: 5, fallback: 5 }
  );
  analysis.top_recommendations = analysis.top_recommendations.slice(0, recommendationLimit);
  const data = fields
    ? Object.fromEntries([...fields].map(field => [field, analysis[field]]))
    : analysis;
  return {
    count: 1,
    data,
    cacheControl: solved.size
      ? 'private, max-age=0, no-store'
      : 'public, max-age=0, s-maxage=60, stale-while-revalidate=30'
  };
});
