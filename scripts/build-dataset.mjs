import { mkdir, readFile, readdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { classifyPattern } from './lib/classifier.mjs';
import {
  canonicalSlug,
  normalizedTitle,
  normalizeProblem,
  parseMetadata,
  selectRecordGroup
} from './lib/cleaner.mjs';
import { makeParsonsDrills, makePatternDrills, makeRoadmaps } from './lib/drill-generator.mjs';
import { assessProblemQuality } from './lib/quality.mjs';
import { verifyDataset } from './verify-dataset.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rawDir = path.join(root, 'raw');
const dataDir = path.join(root, 'public/data');
const problemsDir = path.join(dataDir, 'problems');
const drillsDir = path.join(dataDir, 'drills');
const readJson = async file => JSON.parse(await readFile(path.join(rawDir, file), 'utf8'));
const writeJson = async (file, value) =>
  writeFile(file, `${JSON.stringify(value, null, 2)}\n`);

function metadataIndex(items) {
  const bySlug = new Map();
  const byTitle = new Map();
  for (const item of items) {
    if (item.titleSlug) bySlug.set(item.titleSlug, item);
    if (item.title) byTitle.set(normalizedTitle(item.title), item);
  }
  return { bySlug, byTitle };
}

function findMetadata(record, index) {
  return index.bySlug.get(canonicalSlug(record)) ??
    index.bySlug.get(record.slug) ??
    index.byTitle.get(normalizedTitle(record.title)) ??
    {};
}

function acceptanceRateFor(item) {
  const direct = item.acceptance_rate == null || item.acceptance_rate === ''
    ? Number.NaN : Number(item.acceptance_rate);
  if (Number.isFinite(direct)) return direct;
  const stats = parseMetadata(item.stats);
  const parsed = Number.parseFloat(String(stats.acRate ?? ''));
  return Number.isFinite(parsed) ? parsed : null;
}

function mergeDuplicateGroups(records) {
  const parent = records.map((_, index) => index);
  const find = value => {
    if (parent[value] !== value) parent[value] = find(parent[value]);
    return parent[value];
  };
  const union = (a, b) => { parent[find(b)] = find(a); };
  const firstByKey = new Map();
  records.forEach((record, index) => {
    for (const key of [`slug:${canonicalSlug(record)}`, `title:${normalizedTitle(record.title)}`]) {
      if (firstByKey.has(key)) union(index, firstByKey.get(key));
      else firstByKey.set(key, index);
    }
  });
  const groups = new Map();
  records.forEach((record, index) => {
    const rootIndex = find(index);
    if (!groups.has(rootIndex)) groups.set(rootIndex, []);
    groups.get(rootIndex).push(record);
  });
  return [...groups.values()].map(group => {
    const selected = selectRecordGroup(group);
    const canonical = canonicalSlug(selected);
    const preferred = group.find(record => record.slug === canonical);
    const representative = [...group].sort((a, b) =>
      Number(a.frontend_id ?? a.id) - Number(b.frontend_id ?? b.id))[0];
    return {
      ...selected,
      id: representative.id,
      frontend_id: representative.frontend_id,
      ...(preferred ? { title: preferred.title } : {})
    };
  });
}

async function clearGeneratedProblems() {
  await mkdir(problemsDir, { recursive: true });
  for (const name of await readdir(problemsDir)) {
    if (name.endsWith('.json')) await unlink(path.join(problemsDir, name));
  }
}

const [rawRecords, metadataRecords] = await Promise.all([
  readJson('dsa_questions_dataset.json'),
  readJson('question_v2.json')
]);
if (!Array.isArray(rawRecords) || !Array.isArray(metadataRecords)) {
  throw new Error('Both source files must contain JSON arrays.');
}

const metadata = metadataIndex(metadataRecords);
const deduplicated = mergeDuplicateGroups(rawRecords);
const slugs = new Set();
const candidates = [];
const auditEntries = [];

for (const record of deduplicated) {
  const slug = canonicalSlug(record);
  if (!slug) continue;
  if (slugs.has(slug)) {
    auditEntries.push({ slug, needsRewrite: true, reason: 'duplicate slug collision omitted' });
    continue;
  }
  slugs.add(slug);
  const sourceMetadata = findMetadata(record, metadata);
  const normalized = normalizeProblem(record, sourceMetadata, slug);
  if (!normalized.detail.statementMd) {
    normalized.rejectedTests.push('statement is empty after cleaning');
  }
  normalized.detail.pattern = classifyPattern(record, sourceMetadata);
  candidates.push(normalized);
  auditEntries.push({
    id: normalized.detail.id,
    slug,
    title: normalized.detail.title,
    needsRewrite: normalized.needsRewrite,
    flaggedFields: ['statementMd', 'hints', ...(normalized.detail.solutions.length ? ['solutions'] : [])],
    reason: 'Source problem text or hints are derived from third-party material; rewrite before store release.'
  });
}

for (const metadataRecord of metadataRecords) {
  const slug = canonicalSlug({
    slug: metadataRecord.titleSlug,
    title: metadataRecord.title
  });
  if (!slug || slugs.has(slug)) continue;
  slugs.add(slug);
  const normalized = normalizeProblem({}, metadataRecord, slug);
  normalized.rejectedTests.push('no executable source record or verified test cases were available');
  candidates.push(normalized);
  auditEntries.push({
    id: normalized.detail.id,
    slug,
    title: normalized.detail.title,
    needsRewrite: normalized.needsRewrite,
    flaggedFields: ['statementMd', 'hints', ...(normalized.detail.solutions.length ? ['solutions'] : [])],
    reason: 'Source problem text or hints are derived from third-party material; rewrite before store release.'
  });
}

await mkdir(dataDir, { recursive: true });
await mkdir(drillsDir, { recursive: true });
await mkdir(path.join(root, 'reports'), { recursive: true });
await clearGeneratedProblems();

const { verified, quarantined } = await verifyDataset(candidates, { rootDir: root });
const verifiedSlugs = new Set(verified.map(problem => problem.slug));
for (const candidate of candidates) {
  candidate.detail.hasPythonJudge = verifiedSlugs.has(candidate.detail.slug);
  Object.assign(candidate.detail, assessProblemQuality(candidate.detail));
  await writeJson(path.join(problemsDir, `${candidate.detail.slug}.json`), candidate.detail);
}

const summaries = candidates.map(candidate => {
  const problem = candidate.detail;
  const sourceMetadata = metadataRecords.find(item =>
    canonicalSlug({ slug: item.titleSlug, title: item.title }) === problem.slug
  ) ?? {};
  const sourceRecord = deduplicated.find(record => canonicalSlug(record) === problem.slug);
  return {
    id: problem.id,
    slug: problem.slug,
    title: problem.title,
    difficulty: problem.difficulty,
    pattern: problem.pattern,
    topics: problem.topics,
    acceptanceRate: acceptanceRateFor(sourceMetadata.acceptance_rate != null
      ? sourceMetadata
      : findMetadata(sourceRecord ?? {}, metadata)),
    hasPythonJudge: verifiedSlugs.has(problem.slug),
    verificationStatus: problem.verificationStatus,
    dataQualityStatus: problem.dataQualityStatus,
    qualityFlags: problem.qualityFlags,
    detailPath: `/data/problems/${problem.slug}.json`
  };
});
const roadmaps = makeRoadmaps(candidates.map(candidate => candidate.detail));
const patternDrills = makePatternDrills(candidates.map(candidate => candidate.detail));
const parsons = makeParsonsDrills(verified);

await writeJson(path.join(dataDir, 'index.json'), summaries);
await writeJson(path.join(dataDir, 'roadmaps.json'), roadmaps);
await writeJson(path.join(drillsDir, 'pattern-sprint.json'), patternDrills);
await writeJson(path.join(drillsDir, 'parsons.json'), parsons);
await writeJson(path.join(dataDir, 'manifest.json'), {
  version: 2,
  generatedAt: new Date().toISOString(),
  totalProblems: candidates.length,
  totalVerifiedPythonJudges: verified.length,
  totalRoadmaps: roadmaps.length,
  totalPatternDrills: patternDrills.length,
  totalParsonsDrills: parsons.length,
  totalUnverifiedProblems: candidates.length - verified.length,
  totalProblemsNeedingReview: candidates.filter(candidate =>
    candidate.detail.dataQualityStatus === 'needs-review').length,
  files: {
    index: '/data/index.json',
    roadmaps: '/data/roadmaps.json',
    patternSprint: '/data/drills/pattern-sprint.json',
    parsons: '/data/drills/parsons.json'
  }
});

await writeJson(path.join(root, 'reports/audit-report.json'), {
  generatedAt: new Date().toISOString(),
  totalInputProblems: rawRecords.length,
  totalAfterDeduplication: deduplicated.length,
  totalCatalogProblems: candidates.length,
  totalVerifiedPythonJudges: verified.length,
  totalUnverifiedProblems: candidates.length - verified.length,
  totalPublished: candidates.length,
  totalQuarantined: quarantined.length,
  qualitySummary: {
    totalProblems: candidates.length,
    judgeVerified: verified.length,
    unverified: candidates.length - verified.length,
    needsReview: candidates.filter(candidate =>
      candidate.detail.dataQualityStatus === 'needs-review').length,
    flagCounts: Object.fromEntries([...new Set(candidates.flatMap(candidate =>
      candidate.detail.qualityFlags))].map(flag => [
      flag,
      candidates.filter(candidate => candidate.detail.qualityFlags.includes(flag)).length
    ]))
  },
  qualityReview: candidates.map(candidate => ({
    id: candidate.detail.id,
    slug: candidate.detail.slug,
    verificationStatus: candidate.detail.verificationStatus,
    dataQualityStatus: candidate.detail.dataQualityStatus,
    qualityFlags: candidate.detail.qualityFlags,
    qualityChecks: candidate.detail.qualityChecks
  })),
  needsRewrite: auditEntries.filter(entry => entry.needsRewrite),
  notes: [
    'Only Python reference solutions passing every retained example and hidden case are published as judges.',
    'Invalid individual test cases are omitted and detailed in reports/quarantined.json when the containing problem is quarantined.',
    'All source-derived statement and hint text is flagged for human rewrite before store release.'
  ]
});

console.log(`Built ${verified.length} verified problems from ${rawRecords.length} input records; quarantined ${quarantined.length}.`);
