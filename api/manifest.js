import { loadIndex } from '../lib/index-store.mjs';
import { createApiHandler } from '../lib/response.mjs';

export default createApiHandler(() => {
  const index = loadIndex();
  return {
    count: index.total_problems,
    data: {
      api_version: index.api_version,
      dataset_version: index.dataset_version,
      generated_at: index.generated_at,
      total_problems: index.total_problems,
      difficulty_counts: index.difficulty_counts,
      topic_taxonomy: index.topic_taxonomy,
      pattern_taxonomy: index.pattern_taxonomy,
      related_pattern_pairs: index.related_pattern_pairs,
      roadmap_summaries: index.roadmaps.map(roadmap => ({
        id: roadmap.id,
        title: roadmap.title,
        audience: roadmap.audience,
        modules: roadmap.modules.length
      }))
    }
  };
}, 'public, max-age=60, s-maxage=3600, stale-while-revalidate=600');
