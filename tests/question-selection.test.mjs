import assert from 'node:assert/strict';
import test from 'node:test';
import randomHandler from '../api/random.js';
import { makePatternDrills, makeRoadmaps } from '../scripts/lib/drill-generator.mjs';
import { createQuestionIndex, QueryValidationError, selectRandomProblems } from '../scripts/lib/question-selection.mjs';
import { assessProblemQuality } from '../scripts/lib/quality.mjs';

const problems = [
  { slug: 'easy-arrays', title: 'Easy Arrays', difficulty: 'Easy', pattern: 'arrays-hashing' },
  { slug: 'medium-arrays', title: 'Medium Arrays', difficulty: 'Medium', pattern: 'arrays-hashing' },
  { slug: 'hard-graphs', title: 'Hard Graphs', difficulty: 'Hard', pattern: 'graphs' },
  { slug: 'medium-graphs', title: 'Medium Graphs', difficulty: 'Medium', pattern: 'graphs' }
];

test('random question selection filters by audience and returns unique problems', () => {
  const student = selectRandomProblems(problems, { audience: 'student', count: '10' }, () => 0);
  assert.equal(student.totalAvailable, 3);
  assert.deepEqual(student.problems.map(problem => problem.slug), [
    'easy-arrays',
    'medium-arrays',
    'medium-graphs'
  ]);

  const professional = selectRandomProblems(problems, { audience: 'pro', pattern: 'graphs' }, () => 0);
  assert.deepEqual(professional.problems.map(problem => problem.slug), ['hard-graphs', 'medium-graphs']);
});

test('pre-indexed catalog selection matches full catalog selection', () => {
  const options = { audience: 'professional', pattern: 'graphs', count: 1, seed: 'index-test' };
  assert.deepEqual(
    selectRandomProblems(createQuestionIndex(problems), options),
    selectRandomProblems(problems, options)
  );
});

test('random question selection supports an explicit difficulty and rejects invalid filters', () => {
  const result = selectRandomProblems(problems, { difficulty: 'hard', count: 1 }, () => 0);
  assert.deepEqual(result.problems.map(problem => problem.slug), ['hard-graphs']);
  assert.throws(
    () => selectRandomProblems(problems, { count: '51' }),
    QueryValidationError
  );
  assert.throws(
    () => selectRandomProblems(problems, { audience: 'beginner' }),
    QueryValidationError
  );
  assert.throws(
    () => selectRandomProblems(problems, { offset: 1 }),
    QueryValidationError
  );
  assert.throws(
    () => selectRandomProblems(problems, { exclude: 'not a slug' }),
    QueryValidationError
  );
});

test('seeded question pages do not repeat and can skip the initial roadmap batch', () => {
  const first = selectRandomProblems(problems, {
    count: 1,
    pattern: 'graphs',
    exclude: 'hard-graphs',
    seed: 'topic-session',
    offset: 0
  });
  assert.deepEqual(first.problems.map(problem => problem.slug), ['medium-graphs']);
  assert.equal(first.hasMore, false);

  const pageOne = selectRandomProblems(problems, {
    count: 1,
    pattern: 'graphs',
    seed: 'topic-session',
    offset: 0
  });
  const pageTwo = selectRandomProblems(problems, {
    count: 1,
    pattern: 'graphs',
    seed: 'topic-session',
    offset: pageOne.nextOffset
  });
  assert.notEqual(pageOne.problems[0].slug, pageTwo.problems[0].slug);
  assert.equal(pageOne.hasMore, true);
  assert.equal(pageTwo.hasMore, false);
});

test('student and professional roadmaps order the full problem pool differently', () => {
  const source = [
    { ...problems[0], statementMd: 'Easy statement', topics: ['Array'] },
    { ...problems[1], statementMd: 'Medium statement', topics: ['Array'] },
    { ...problems[2], statementMd: 'Hard statement', topics: ['Graph'] }
  ];
  const roadmaps = makeRoadmaps(source);
  const student = roadmaps.find(roadmap => roadmap.audience === 'student');
  const professional = roadmaps.find(roadmap => roadmap.audience === 'professional');

  assert.deepEqual(student.modules[0].problemSlugs, ['easy-arrays', 'medium-arrays']);
  assert.equal(student.modules[0].batchSize, 8);
  assert.equal(student.modules[0].totalProblemCount, 2);
  assert.equal(student.modules[0].hasMoreProblems, false);
  assert.deepEqual(professional.modules[0].problemSlugs, ['medium-arrays', 'easy-arrays']);
  assert.equal(student.modules[0].recommendedDifficultyOrder[0], 'Easy');
  assert.equal(professional.modules[0].recommendedDifficultyOrder[0], 'Medium');
  assert.equal(professional.modules[1].pattern, 'graphs');
});

test('roadmap modules expose only an initial batch of eight problems', () => {
  const source = Array.from({ length: 10 }, (_, index) => ({
    slug: `arrays-${index + 1}`,
    title: `Array Problem ${index + 1}`,
    difficulty: 'Easy',
    pattern: 'arrays-hashing'
  }));
  const [roadmap] = makeRoadmaps(source);
  const [module] = roadmap.modules;

  assert.equal(module.problemSlugs.length, 8);
  assert.equal(module.totalProblemCount, 10);
  assert.equal(module.hasMoreProblems, true);
});

test('pattern drills retain the full question context and judge-verification status', () => {
  const source = [{
    ...problems[0],
    id: 1,
    topics: ['Array'],
    statementMd: 'Find duplicate values.',
    constraintsMd: '1 <= n <= 100',
    hasPythonJudge: false
  }];
  const [drill] = makePatternDrills(source);

  assert.equal(drill.problemSlug, 'easy-arrays');
  assert.equal(drill.statementMd, 'Find duplicate values.');
  assert.deepEqual(drill.topics, ['Array']);
  assert.equal(drill.hasPythonJudge, false);
  assert.equal(drill.correctTimeComplexity, null);
});

test('random endpoint caches seeded responses but not unseeded responses', async () => {
  const response = {
    headers: {},
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
    end() { this.ended = true; return this; }
  };
  await randomHandler({
    method: 'GET',
    query: { count: '3', pattern: 'graphs', audience: 'professional' }
  }, response);

  assert.equal(response.statusCode, 200);
  assert.equal(response.headers['Cache-Control'], 'no-store');
  assert.equal(response.body.ok, true);
  assert.equal(response.body.data.returned, response.body.data.problems.length);
  assert.ok(response.body.data.returned <= 3);
  assert.equal(response.body.data.hasMore, true);
  assert.equal(response.body.data.nextOffset, null);
  assert.ok(response.body.data.problems.every(problem => problem.pattern === 'graphs'));
  assert.ok(response.body.data.problems.every(problem => problem.difficulty === 'Medium' || problem.difficulty === 'Hard'));

  const seededResponse = {
    headers: {},
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
    end() { this.ended = true; return this; }
  };
  await randomHandler({
    method: 'GET',
    query: { count: '1', pattern: 'graphs', seed: 'cache-test', offset: '0' }
  }, seededResponse);
  assert.equal(seededResponse.statusCode, 200);
  assert.equal(
    seededResponse.headers['Cache-Control'],
    'public, max-age=0, s-maxage=300, stale-while-revalidate=60'
  );
});

test('quality assessment distinguishes judge verification from content review', () => {
  const assessed = assessProblemQuality({
    statementMd: 'A sufficiently detailed problem statement.',
    difficulty: 'Easy',
    pattern: 'arrays-hashing',
    topics: ['Array'],
    solutions: [{ language: 'python', code: 'def solve(): return 1' }],
    optimalTimeComplexity: 'O(n)',
    optimalSpaceComplexity: 'O(n)',
    hasPythonJudge: false
  });

  assert.equal(assessed.verificationStatus, 'unverified');
  assert.equal(assessed.dataQualityStatus, 'needs-review');
  assert.ok(assessed.qualityFlags.includes('python-judge-unverified'));
  assert.ok(assessed.qualityFlags.includes('source-derived-content-review'));
  assert.equal(assessed.qualityChecks.statement, 'present');
  assert.equal(assessed.qualityChecks.solution, 'present-unverified');
  assert.equal(assessed.qualityChecks.pythonJudge, 'unverified');
  assert.equal(assessProblemQuality({
    statementMd: 'A sufficiently detailed problem statement.',
    difficulty: 'Easy',
    pattern: 'arrays-hashing',
    topics: ['Array'],
    solutions: [{ language: 'python', code: 'def solve(): return 1' }],
    optimalTimeComplexity: 'O(n)',
    optimalSpaceComplexity: 'O(n)',
    hasPythonJudge: true
  }).qualityChecks.solution, 'python-judge-verified');
});
