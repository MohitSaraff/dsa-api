import assert from 'node:assert/strict';
import test from 'node:test';
import randomHandler from '../api/random.js';
import { makePatternDrills, makeRoadmaps } from '../scripts/lib/drill-generator.mjs';
import { QueryValidationError, selectRandomProblems } from '../scripts/lib/question-selection.mjs';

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
  assert.deepEqual(professional.modules[0].problemSlugs, ['medium-arrays', 'easy-arrays']);
  assert.equal(student.modules[0].recommendedDifficultyOrder[0], 'Easy');
  assert.equal(professional.modules[0].recommendedDifficultyOrder[0], 'Medium');
  assert.equal(professional.modules[1].pattern, 'graphs');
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

test('random endpoint returns catalog entries with filters and disables caching', () => {
  const response = {
    headers: {},
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
    end() { this.ended = true; return this; }
  };
  randomHandler({
    method: 'GET',
    query: { count: '3', pattern: 'graphs', audience: 'professional' }
  }, response);

  assert.equal(response.statusCode, 200);
  assert.equal(response.headers['Cache-Control'], 'no-store');
  assert.equal(response.body.returned, response.body.problems.length);
  assert.ok(response.body.returned <= 3);
  assert.ok(response.body.problems.every(problem => problem.pattern === 'graphs'));
  assert.ok(response.body.problems.every(problem => problem.difficulty === 'Medium' || problem.difficulty === 'Hard'));
});
