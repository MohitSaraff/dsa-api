import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  apiVersion,
  patternIntelligence,
  relatedPatternPairs
} from './lib/pattern-intelligence.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = path.join(root, 'public/data');
const detailDir = path.join(dataDir, 'problems');
const readJson = file => JSON.parse(readFileSync(path.join(dataDir, file), 'utf8'));
const compareText = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const slugify = value => String(value)
  .normalize('NFKD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-|-$/g, '');
const difficultyBase = { Easy: 2, Medium: 5, Hard: 8 };
const difficultyOrder = { Easy: 1, Medium: 2, Hard: 3 };
const estimatedBase = { Easy: 20, Medium: 35, Hard: 55 };
const genericTopics = new Set(['dataset', 'problem', 'leetcode']);

function difficultyScore(difficulty, acceptanceRate) {
  const base = difficultyBase[difficulty];
  if (!base) throw new Error(`Unknown difficulty: ${difficulty}`);
  if (!Number.isFinite(acceptanceRate)) return base + 1;
  const adjustment = Math.max(-1, Math.min(1, Math.round((55 - acceptanceRate) / 30)));
  return Math.max(1, Math.min(10, base + 1 + adjustment));
}

function topicSimilarity(a, b) {
  const unionSize = new Set([...a.topics, ...b.topics]).size;
  if (!unionSize) return 0;
  let intersection = 0;
  for (const topic of a.topics) {
    if (b._topic_set.has(topic)) intersection += 1;
  }
  return intersection / unionSize;
}

function build() {
  const summaries = readJson('index.json');
  const sourceManifest = readJson('manifest.json');
  const roadmapsSource = readJson('roadmaps.json');
  const parsonsSource = readJson('drills/parsons.json');
  if (!Array.isArray(summaries) || summaries.length !== sourceManifest.totalProblems) {
    throw new Error('Catalog index is incomplete or disagrees with manifest.totalProblems');
  }

  const slugs = new Set();
  for (const summary of summaries) {
    if (!summary.slug || slugs.has(summary.slug)) {
      throw new Error(`Catalog has a missing or duplicate slug: ${summary.slug ?? '(missing)'}`);
    }
    if (!patternIntelligence[summary.pattern]) {
      throw new Error(`No static intelligence metadata for pattern ${summary.pattern}`);
    }
    slugs.add(summary.slug);
  }

  const orderedSummaries = [...summaries].sort((a, b) => compareText(a.slug, b.slug));
  const problems = [];
  const bySlug = new Map();
  const topicCounts = new Map();
  const patternCounts = new Map();
  const difficultyCounts = { Easy: 0, Medium: 0, Hard: 0 };

  for (let position = 0; position < orderedSummaries.length; position += 1) {
    const summary = orderedSummaries[position];
    const detailPath = path.join(detailDir, `${summary.slug}.json`);
    let detail;
    try {
      detail = JSON.parse(readFileSync(detailPath, 'utf8'));
    } catch (error) {
      throw new Error(`Missing or invalid detail file for ${summary.slug}`, { cause: error });
    }
    if (detail.slug !== summary.slug || detail.title !== summary.title) {
      throw new Error(`Summary/detail mismatch for ${summary.slug}`);
    }

    const topics = [...new Set((summary.topics ?? [])
      .filter(topic => typeof topic === 'string' && !genericTopics.has(topic.toLowerCase()))
      .sort((a, b) => a.localeCompare(b)))];
    const subPatterns = topics.map(slugify).filter(Boolean);
    const score = difficultyScore(summary.difficulty, summary.acceptanceRate);
    const estimatedMinutes = Math.max(10, Math.round(
      estimatedBase[summary.difficulty] + (score - difficultyBase[summary.difficulty] - 1) * 5
    ));
    const metadata = patternIntelligence[summary.pattern];
    const problem = {
      id: position + 1,
      source_id: Number.isSafeInteger(summary.id) ? summary.id : null,
      slug: summary.slug,
      title: summary.title,
      difficulty: summary.difficulty,
      primary_pattern: summary.pattern,
      sub_patterns: subPatterns,
      pattern_tags: [summary.pattern, ...subPatterns],
      topics,
      difficulty_score: score,
      estimated_minutes: estimatedMinutes,
      interview_frequency: metadata.interviewFrequency,
      interview_frequency_basis: 'pattern_heuristic',
      acceptance_rate: summary.acceptanceRate,
      has_python_judge: summary.hasPythonJudge,
      verification_status: summary.verificationStatus,
      data_quality_status: summary.dataQualityStatus,
      quality_flags: summary.qualityFlags ?? [],
      detail_path: `/data/problems/${summary.slug}.json`,
      search_text: `${summary.slug} ${summary.title} ${summary.pattern} ${topics.join(' ')}`.toLowerCase(),
      _topic_set: new Set(topics),
      _difficulty_order: difficultyOrder[summary.difficulty]
    };
    problems.push(problem);
    bySlug.set(problem.slug, problem);
    difficultyCounts[problem.difficulty] += 1;
    patternCounts.set(problem.primary_pattern, (patternCounts.get(problem.primary_pattern) ?? 0) + 1);
    for (const topic of topics) topicCounts.set(topic, (topicCounts.get(topic) ?? 0) + 1);
  }

  const byPattern = new Map();
  for (const problem of problems) {
    const group = byPattern.get(problem.primary_pattern) ?? [];
    group.push(problem);
    byPattern.set(problem.primary_pattern, group);
  }

  for (const problem of problems) {
    const peers = byPattern.get(problem.primary_pattern) ?? [];
    const easier = peers.filter(candidate => candidate.difficulty_score < problem.difficulty_score)
      .sort((a, b) =>
        b.difficulty_score - a.difficulty_score ||
        topicSimilarity(problem, b) - topicSimilarity(problem, a) ||
        a.id - b.id);
    const harder = peers.filter(candidate =>
      candidate._difficulty_order > problem._difficulty_order ||
      (candidate._difficulty_order === problem._difficulty_order &&
        candidate.difficulty_score > problem.difficulty_score)
    )
      .sort((a, b) =>
        (a._difficulty_order - problem._difficulty_order) - (b._difficulty_order - problem._difficulty_order) ||
        (a.difficulty_score - problem.difficulty_score) - (b.difficulty_score - problem.difficulty_score) ||
        topicSimilarity(problem, b) - topicSimilarity(problem, a) ||
        b.interview_frequency - a.interview_frequency ||
        a.id - b.id);
    const harderIds = new Set(harder.map(candidate => candidate.id));
    const nextHarder = [
      ...harder,
      ...peers.filter(candidate =>
        candidate.id !== problem.id &&
        candidate._difficulty_order === problem._difficulty_order &&
        !harderIds.has(candidate.id)
      ).sort((a, b) =>
        b.difficulty_score - a.difficulty_score ||
        topicSimilarity(problem, b) - topicSimilarity(problem, a) ||
        (a.acceptance_rate ?? 101) - (b.acceptance_rate ?? 101) ||
        a.id - b.id)
    ].slice(0, 3);
    const metadata = patternIntelligence[problem.primary_pattern];
    problem.smart_context = {
      warmup_id: easier[0]?.id ?? null,
      next_harder_ids: nextHarder.map(candidate => candidate.id),
      smart_hint: metadata.smartHint,
      common_trap: metadata.commonTrap,
      pattern_tags: problem.pattern_tags,
      relation_basis: 'higher-difficulty-first; same-tier peers fill remaining links'
    };
  }
  for (const problem of problems) {
    delete problem._topic_set;
    delete problem._difficulty_order;
  }

  const roadmaps = roadmapsSource.map(roadmap => ({
    id: roadmap.id,
    title: roadmap.title,
    audience: roadmap.audience,
    description: roadmap.description,
    modules: roadmap.modules.map(module => {
      const problemIds = module.problemSlugs.map(slug => bySlug.get(slug)?.id);
      if (problemIds.some(id => !Number.isSafeInteger(id))) {
        throw new Error(`Roadmap ${module.id} references a missing catalog problem`);
      }
      return {
        id: module.id,
        title: module.title,
        pattern: module.pattern,
        order: module.order,
        recommended_difficulty_order: module.recommendedDifficultyOrder,
        practice_focus: module.practiceFocus,
        batch_size: module.batchSize,
        total_problem_count: module.totalProblemCount,
        has_more_problems: module.hasMoreProblems,
        concept_card_md: module.conceptCardMd,
        key_templates_md: module.keyTemplatesMd,
        problem_ids: problemIds
      };
    })
  }));
  const parsonsDrills = parsonsSource.map(drill => {
    const problem = bySlug.get(drill.problemSlug);
    if (!problem) throw new Error(`Parsons drill references missing problem ${drill.problemSlug}`);
    return {
      id: drill.id,
      problem_id: problem.id,
      title: drill.title,
      difficulty: drill.difficulty,
      pattern: drill.pattern,
      language: drill.language,
      prompt_summary_md: drill.promptSummaryMd,
      blocks: drill.blocks,
      correct_order: drill.correctOrder
    };
  });

  const patternTaxonomy = Object.entries(patternIntelligence).map(([pattern, metadata]) => ({
    id: pattern,
    label: metadata.label,
    interview_frequency: metadata.interviewFrequency,
    interview_frequency_basis: 'pattern_heuristic',
    problem_count: patternCounts.get(pattern) ?? 0,
    difficulty_counts: Object.fromEntries(
      ['Easy', 'Medium', 'Hard'].map(difficulty => [
        difficulty,
        (byPattern.get(pattern) ?? []).filter(problem => problem.difficulty === difficulty).length
      ])
    )
  }));
  const topicTaxonomy = [...topicCounts]
    .map(([name, problemCount]) => ({ name, slug: slugify(name), problem_count: problemCount }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const result = {
    api_version: apiVersion,
    schema_version: 1,
    dataset_version: sourceManifest.version,
    generated_at: new Date().toISOString(),
    total_problems: problems.length,
    source_generated_at: sourceManifest.generatedAt,
    scoring_notes: {
      difficulty_score: 'Heuristic 1-10 score from catalog difficulty and acceptance rate.',
      estimated_minutes: 'Heuristic estimate, not measured learner time.',
      interview_frequency: 'Pattern-level heuristic, not measured interview data.',
      smart_context: 'Pattern-level cues; higher tiers first and same-tier peers fill remaining links.'
    },
    difficulty_counts: difficultyCounts,
    pattern_taxonomy: patternTaxonomy,
    topic_taxonomy: topicTaxonomy,
    related_pattern_pairs: relatedPatternPairs,
    roadmaps,
    parsons_drills: parsonsDrills,
    problems
  };

  const outputPath = path.join(dataDir, 'intelligence-index.json');
  writeFileSync(outputPath, `${JSON.stringify(result)}\n`);
  const updatedManifest = {
    ...sourceManifest,
    intelligenceIndex: '/data/intelligence-index.json',
    intelligenceIndexSchemaVersion: result.schema_version,
    totalCatalogTopics: topicTaxonomy.length
  };
  writeFileSync(path.join(dataDir, 'manifest.json'), `${JSON.stringify(updatedManifest, null, 2)}\n`);
  console.log(`Built ${problems.length} problem records and ${topicTaxonomy.length} topics: ${outputPath}`);
}

build();
