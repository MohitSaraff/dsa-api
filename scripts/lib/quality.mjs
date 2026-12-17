import { PATTERNS } from './classifier.mjs';

const supportedLanguages = new Set(['python', 'java', 'cpp']);
const validComplexity = value =>
  typeof value === 'string' && /^[OΘΩ]\(.{1,80}\)$/u.test(value.trim());

export function assessProblemQuality(problem, { sourceDerived = true } = {}) {
  const flags = [];
  const statement = typeof problem.statementMd === 'string' ? problem.statementMd.trim() : '';
  const statementNeedsReview = !statement || statement.length < 20;
  if (!statement) flags.push('missing-statement');
  else if (statementNeedsReview) flags.push('short-statement-review');

  const difficultyValid = ['Easy', 'Medium', 'Hard'].includes(problem.difficulty);
  if (!difficultyValid) {
    flags.push('invalid-difficulty');
  }
  const patternValid = PATTERNS.includes(problem.pattern);
  if (!patternValid) flags.push('unknown-pattern');

  const topics = Array.isArray(problem.topics) ? problem.topics : [];
  const topicsValid = topics.length > 0 &&
    !topics.some(topic => typeof topic !== 'string' || !topic.trim() || topic.length > 60);
  if (!topics.length) flags.push('missing-topics');
  else if (!topicsValid) {
    flags.push('invalid-topics');
  }

  const solutions = Array.isArray(problem.solutions) ? problem.solutions : [];
  const hasSolution = solutions.some(solution =>
    supportedLanguages.has(String(solution.language).toLowerCase()) &&
    typeof solution.code === 'string' && solution.code.trim()
  );
  if (!hasSolution) flags.push('missing-solution');

  const timeKnown = validComplexity(problem.optimalTimeComplexity);
  const spaceKnown = validComplexity(problem.optimalSpaceComplexity);
  const complexityKnown = timeKnown && spaceKnown;
  if (!complexityKnown) flags.push('complexity-needs-review');

  if (!problem.hasPythonJudge) flags.push('python-judge-unverified');
  if (sourceDerived) flags.push('source-derived-content-review');

  return {
    verificationStatus: problem.hasPythonJudge ? 'python-judge-verified' : 'unverified',
    dataQualityStatus: flags.some(flag => flag !== 'python-judge-unverified')
      ? 'needs-review'
      : 'checks-passed',
    qualityFlags: flags,
    qualityChecks: {
      statement: statementNeedsReview ? 'needs-review' : 'present',
      difficulty: difficultyValid ? 'valid' : 'needs-review',
      pattern: patternValid ? 'recognized' : 'needs-review',
      topics: topicsValid ? 'present' : 'needs-review',
      solution: problem.hasPythonJudge
        ? 'python-judge-verified'
        : hasSolution ? 'present-unverified' : 'missing',
      complexity: complexityKnown ? 'present' : 'needs-review',
      pythonJudge: problem.hasPythonJudge ? 'verified' : 'unverified',
      sourceContent: sourceDerived ? 'human-review-required' : 'not-applicable'
    }
  };
}
