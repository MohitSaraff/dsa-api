import { buildRoadmap } from '../../lib/learning.mjs';
import { loadIndex } from '../../lib/index-store.mjs';
import { getQuery, getRouteParam, parseInteger, parseSolvedSet } from '../../lib/query.mjs';
import { createApiHandler } from '../../lib/response.mjs';

export default createApiHandler(req => {
  const index = loadIndex();
  const topic = getRouteParam(req, 'topic');
  const solved = parseSolvedSet(req, index);
  const limit = parseInteger(getQuery(req, 'limit'), 'limit', { min: 1, max: 100, fallback: 20 });
  const offset = parseInteger(getQuery(req, 'offset'), 'offset', {
    min: 0,
    max: index.total_problems,
    fallback: 0
  });
  return {
    count: 4,
    data: buildRoadmap(index, topic, solved, { limit, offset }),
    cacheControl: solved.size ? 'private, max-age=0, no-store' : undefined
  };
}, 'public, max-age=0, s-maxage=300, stale-while-revalidate=60');
