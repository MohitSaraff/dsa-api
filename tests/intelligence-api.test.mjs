import assert from 'node:assert/strict';
import test from 'node:test';
import dailyHandler from '../api/daily.js';
import manifestHandler from '../api/manifest.js';
import problemsHandler from '../api/problems.js';
import problemDetailHandler from '../api/problems/[id].js';
import analyzeHandler from '../api/smart/analyze.js';
import roadmapHandler from '../api/roadmaps/[topic].js';
import hardSetHandler from '../api/roadmaps/[topic]/hard-set.js';
import patternSprintHandler from '../api/drills/pattern-sprint.js';
import parsonsHandler from '../api/drills/parsons.js';
import healthHandler from '../api/health.js';
import { loadIndex } from '../api/lib/index-store.mjs';

function responseMock() {
  return {
    headers: {},
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
    end() { this.ended = true; return this; }
  };
}

async function invoke(handler, url, query = {}, method = 'GET') {
  const res = responseMock();
  await handler({ method, url, query }, res);
  return res;
}

test('generated index covers the full catalog with unique IDs and complete graph links', () => {
  const index = loadIndex();
  assert.equal(index.total_problems, 3907);
  assert.equal(index.byId.size, 3907);
  assert.equal(index.bySlug.size, 3907);
  assert.equal(index.integrity.unique_ids, true);
  for (const problem of index.problems) {
    const links = problem.smart_context.next_harder_ids;
    assert.ok(links.length >= 2 && links.length <= 3);
    assert.ok(links.every(id => index.byId.has(id)));
    assert.ok(links.every(id =>
      index.byId.get(id).primary_pattern === problem.primary_pattern &&
      ['Easy', 'Medium', 'Hard'].indexOf(index.byId.get(id).difficulty) >=
        ['Easy', 'Medium', 'Hard'].indexOf(problem.difficulty)
    ));
    if (problem.smart_context.warmup_id !== null) {
      const warmup = index.byId.get(problem.smart_context.warmup_id);
      assert.equal(warmup.primary_pattern, problem.primary_pattern);
      assert.ok(warmup.difficulty_score < problem.difficulty_score);
    }
    assert.ok(problem.difficulty_score >= 1 && problem.difficulty_score <= 10);
    assert.ok(problem.estimated_minutes > 0);
    assert.ok(problem.interview_frequency >= 1 && problem.interview_frequency <= 10);
  }
});

test('problem list uses the envelope, compact fields, and validated pagination cursors', async () => {
  const first = await invoke(problemsHandler, '/api/problems?limit=2&fields=id,title');
  assert.equal(first.statusCode, 200);
  assert.equal(first.body.ok, true);
  assert.equal(first.body.meta.count, 2);
  assert.equal(first.body.data.total, 3907);
  assert.deepEqual(Object.keys(first.body.data.problems[0]).sort(), ['id', 'title']);
  assert.ok(first.body.data.next_cursor);

  const second = await invoke(
    problemsHandler,
    `/api/problems?limit=2&fields=id,title&cursor=${encodeURIComponent(first.body.data.next_cursor)}`
  );
  assert.equal(second.body.ok, true);
  assert.notEqual(first.body.data.problems[0].id, second.body.data.problems[0].id);

  const excluded = await invoke(problemsHandler, '/api/problems?limit=1&solved=1&exclude_solved=true');
  assert.equal(excluded.body.ok, true);
  assert.notEqual(excluded.body.data.problems[0].id, 1);
});

test('detail endpoint loads full data and adds stable smart context', async () => {
  const index = loadIndex();
  const problem = index.problems[0];
  const response = await invoke(problemDetailHandler, `/api/problems/${problem.id}`, { id: String(problem.id) });
  assert.equal(response.statusCode, 200);
  assert.equal(response.body.data.id, problem.id);
  assert.equal(response.body.data.slug, problem.slug);
  assert.ok(response.body.data.statementMd);
  assert.ok(response.body.data.smart_context);

  const selected = await invoke(
    problemDetailHandler,
    `/api/problems/${problem.id}?fields=id,title,smart_context`,
    { id: String(problem.id) }
  );
  assert.deepEqual(Object.keys(selected.body.data).sort(), ['id', 'smart_context', 'title']);
});

test('stateless analysis, topic roadmaps, and hard-set unlocks use solved IDs', async () => {
  const index = loadIndex();
  const analysis = await invoke(analyzeHandler, '/api/smart/analyze?solved=1');
  assert.equal(analysis.body.ok, true);
  assert.ok(analysis.body.data.pattern_mastery.length > 0);
  assert.ok(analysis.body.data.top_recommendations.length <= 5);
  assert.ok(analysis.body.data.top_recommendations.every(item => item.why_recommended));

  const pattern = index.pattern_taxonomy.find(entry =>
    (index.byPattern.get(entry.id) ?? []).some(problem => problem.difficulty === 'Hard')
  );
  const locked = await invoke(
    hardSetHandler,
    `/api/roadmaps/${pattern.id}/hard-set`,
    { topic: pattern.id }
  );
  assert.equal(locked.statusCode, 403);
  assert.equal(locked.body.ok, false);

  const progress = await invoke(
    roadmapHandler,
    `/api/roadmaps/${pattern.id}?solved=${index.roadmaps[0].modules.find(module => module.pattern === pattern.id).problem_ids.join(',')}`,
    { topic: pattern.id }
  );
  assert.equal(progress.body.data.progress.core_complete, true);
  const practice = progress.body.data.stages.find(stage => stage.id === 'practice_medium');
  assert.ok(practice.returned <= 20);
  assert.ok(practice.total >= practice.returned);
  if (practice.next_offset !== null) {
    const nextPractice = await invoke(
      roadmapHandler,
      `/api/roadmaps/${pattern.id}?solved=${index.roadmaps[0].modules.find(module => module.pattern === pattern.id).problem_ids.join(',')}&limit=2&offset=2`,
      { topic: pattern.id }
    );
    const pageIds = nextPractice.body.data.stages
      .find(stage => stage.id === 'practice_medium').problem_ids;
    assert.equal(pageIds.length, 2);
    assert.notEqual(practice.problem_ids[0], pageIds[0]);
  }
  const coreIds = index.roadmaps[0].modules.find(module => module.pattern === pattern.id).problem_ids;
  const hardSet = await invoke(
    hardSetHandler,
    `/api/roadmaps/${pattern.id}/hard-set?solved=${coreIds.join(',')}&limit=3`,
    { topic: pattern.id }
  );
  assert.equal(hardSet.body.ok, true);
  assert.ok(hardSet.body.data.problems.length <= 3);
  assert.ok(hardSet.body.data.problems.every(problem => problem.difficulty === 'Hard'));
  assert.ok(hardSet.body.data.problems.every(problem => !coreIds.includes(problem.id)));

  const firstPage = await invoke(
    hardSetHandler,
    `/api/roadmaps/${pattern.id}/hard-set?solved=${coreIds.join(',')}&limit=1&offset=0`,
    { topic: pattern.id }
  );
  const secondPage = await invoke(
    hardSetHandler,
    `/api/roadmaps/${pattern.id}/hard-set?solved=${coreIds.join(',')}&limit=1&offset=1`,
    { topic: pattern.id }
  );
  assert.notEqual(firstPage.body.data.problems[0].id, secondPage.body.data.problems[0].id);

  const bossPair = index.related_pattern_pairs[0];
  const bossCoreIds = bossPair.flatMap(id =>
    index.roadmaps[0].modules.find(module => module.pattern === id).problem_ids
  );
  const bossMix = await invoke(
    hardSetHandler,
    `/api/roadmaps/${bossPair[0]}/hard-set?solved=${bossCoreIds.join(',')}&mode=boss&limit=4`,
    { topic: bossPair[0] }
  );
  assert.equal(bossMix.body.ok, true);
  assert.equal(bossMix.body.data.mode, 'boss');
  assert.equal(new Set(bossMix.body.data.problems.map(problem => problem.primary_pattern)).size, 2);
});

test('manifest, daily, drills, and health return the common response envelope', async () => {
  for (const [handler, url, query] of [
    [manifestHandler, '/api/manifest'],
    [dailyHandler, '/api/daily'],
    [healthHandler, '/api/health'],
    [patternSprintHandler, '/api/drills/pattern-sprint?topic=dp&count=4'],
    [parsonsHandler, '/api/drills/parsons?count=5']
  ]) {
    const response = await invoke(handler, url, query ?? {});
    assert.equal(response.statusCode, 200);
    assert.equal(response.body.ok, true);
    assert.equal(response.body.meta.version, '1.0.0');
    assert.ok(Object.hasOwn(response.body, 'data'));
  }

  const daily = await invoke(dailyHandler, '/api/daily');
  assert.equal(
    daily.body.data.problem.primary_pattern,
    daily.body.data.hard_bonus.primary_pattern
  );
  const sprint = await invoke(patternSprintHandler, '/api/drills/pattern-sprint?topic=dp&count=4');
  assert.equal(sprint.body.data.items.length, 4);
});

test('API rejects non-GET methods and invalid solved IDs with error envelopes', async () => {
  const method = await invoke(healthHandler, '/api/health', {}, 'POST');
  assert.equal(method.statusCode, 405);
  assert.equal(method.body.ok, false);
  assert.equal(method.body.meta.count, 0);

  const invalid = await invoke(analyzeHandler, '/api/smart/analyze?solved=99999');
  assert.equal(invalid.statusCode, 400);
  assert.equal(invalid.body.ok, false);
  assert.equal(invalid.body.error.code, 'INVALID_SOLVED_IDS');

  const bitmask = await invoke(
    analyzeHandler,
    '/api/smart/analyze?solved_bits=Ag&fields=solved_count'
  );
  assert.equal(bitmask.body.ok, true);
  assert.equal(bitmask.body.data.solved_count, 1);
});
