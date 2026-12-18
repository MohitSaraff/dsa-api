import { loadIndex } from '../../lib/index-store.mjs';
import { getQuery, parseBoolean, parseInteger, resolvePattern, resolveTopic } from '../../lib/query.mjs';
import { createApiHandler } from '../../lib/response.mjs';

export default createApiHandler(req => {
  const index = loadIndex();
  const topicValue = getQuery(req, 'topic');
  const patternValue = getQuery(req, 'pattern');
  const topic = resolveTopic(index, topicValue);
  const pattern = resolvePattern(index, patternValue);
  const count = parseInteger(getQuery(req, 'count'), 'count', { min: 1, max: 5, fallback: 5 });
  const reveal = parseBoolean(getQuery(req, 'reveal'), 'reveal');
  let drills = index.parsons_drills;
  if (pattern) drills = drills.filter(drill => drill.pattern === pattern);
  if (topic?.pattern_id) {
    drills = drills.filter(drill => drill.pattern === topic.pattern_id);
  } else if (topic) {
    const topicIds = new Set((index.byTopic.get(topic.name) ?? []).map(problem => problem.id));
    drills = drills.filter(drill => topicIds.has(drill.problem_id));
  }
  const totalAvailable = drills.length;
  drills = drills.slice(0, count).map(drill => {
    const { correct_order: correctOrder, ...publicDrill } = drill;
    return reveal ? { ...publicDrill, correct_order: correctOrder } : publicDrill;
  });
  return {
    count: drills.length,
    data: { total_available: totalAvailable, items: drills },
    cacheControl: reveal
      ? 'private, max-age=0, no-store'
      : 'public, max-age=0, s-maxage=300, stale-while-revalidate=60'
  };
});
