import { buildHardSet } from '../../../lib/learning.mjs';
import { loadIndex } from '../../../lib/index-store.mjs';
import { getQuery, getRouteParam, parseInteger, parseSolvedSet, resolvePattern } from '../../../lib/query.mjs';
import { createApiHandler } from '../../../lib/response.mjs';

export default createApiHandler(req => {
  const index = loadIndex();
  const topic = getRouteParam(req, 'topic');
  const patternId = resolvePattern(index, topic);
  const solved = parseSolvedSet(req, index);
  const limit = parseInteger(getQuery(req, 'limit'), 'limit', { min: 1, max: 50, fallback: 10 });
  const offset = parseInteger(getQuery(req, 'offset'), 'offset', {
    min: 0,
    max: index.total_problems,
    fallback: 0
  });
  const mode = getQuery(req, 'mode') ?? 'hard';
  const data = buildHardSet(index, patternId, solved, { limit, mode, offset });
  return {
    count: data.returned,
    data,
    cacheControl: solved.size ? 'private, max-age=0, no-store' : undefined
  };
}, 'public, max-age=0, s-maxage=300, stale-while-revalidate=60');
