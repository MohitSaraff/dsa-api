import { htmlToMarkdown } from './html-to-md.mjs';
import { classifyPattern } from './classifier.mjs';

export function parseLoose(value) {
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value);
  } catch {
    // Continue with the small Python-literal reader used by this dataset.
  }

  let at = 0;
  const text = value;
  const ws = () => { while (/\s/.test(text[at] ?? '')) at += 1; };
  const string = () => {
    const quote = text[at++];
    let result = '';
    while (at < text.length) {
      const char = text[at++];
      if (char === quote) return result;
      if (char !== '\\') {
        result += char;
        continue;
      }
      const escaped = text[at++];
      const codes = { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', v: '\v', '\\': '\\', "'": "'", '"': '"' };
      if (escaped === 'u' || escaped === 'x') {
        const length = escaped === 'u' ? 4 : 2;
        const code = text.slice(at, at + length);
        if (!new RegExp(`^[0-9a-fA-F]{${length}}$`).test(code)) throw new Error('Invalid escaped code point');
        result += String.fromCodePoint(parseInt(code, 16));
        at += length;
      } else {
        result += codes[escaped] ?? escaped;
      }
    }
    throw new Error('Unterminated string');
  };
  const valueAt = () => {
    ws();
    const char = text[at];
    if (char === "'" || char === '"') return string();
    if (char === '[' || char === '(') {
      const end = char === '[' ? ']' : ')';
      at += 1;
      const values = [];
      ws();
      while (text[at] !== end) {
        values.push(valueAt());
        ws();
        if (text[at] === ',') { at += 1; ws(); }
        else if (text[at] !== end) throw new Error(`Expected comma or ${end}`);
      }
      at += 1;
      return values;
    }
    if (char === '{') {
      at += 1;
      const result = {};
      ws();
      while (text[at] !== '}') {
        const key = valueAt();
        ws();
        if (text[at++] !== ':') throw new Error('Expected colon');
        result[key] = valueAt();
        ws();
        if (text[at] === ',') { at += 1; ws(); }
        else if (text[at] !== '}') throw new Error('Expected comma or }');
      }
      at += 1;
      return result;
    }
    const token = /^[^,\]\)}\s:]+/.exec(text.slice(at))?.[0];
    if (!token) throw new Error('Unsupported Python literal');
    at += token.length;
    if (token === 'True') return true;
    if (token === 'False') return false;
    if (token === 'None') return null;
    if (/^-?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(token)) return Number(token);
    return token;
  };

  const result = valueAt();
  ws();
  if (at !== text.length) throw new Error('Trailing data in Python literal');
  return result;
}

export function slugify(value) {
  return String(value ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

export function normalizedTitle(value) {
  return slugify(value).replace(/-(?:variant|duplicate|copy)-?\d*$/, '');
}

const knownAliases = new Map([
  ['check-for-duplicates', 'array-contains-duplicate'],
  ['contains-duplicate', 'array-contains-duplicate']
]);

export function canonicalSlug(record) {
  const slug = slugify(record.slug || record.title);
  return knownAliases.get(slug) ?? slug;
}

export function cleanStarterCode(code) {
  const source = String(code ?? '');
  const logicLines = source.split(/\r?\n/).map(line => line.trim())
    .filter(line => line && !line.startsWith('#') && !/^(class\s|def\s|pass\s*$)/.test(line));
  if (/\bpass\b/.test(source) && logicLines.length <= 4) return source.endsWith('\n') ? source : `${source}\n`;
  const signature = source.match(/^\s*def\s+solve\s*\([^)]*\)\s*(?:->\s*[^:]+)?\s*:/m)?.[0];
  if (!signature) return 'class Solution:\n    def solve(self, *args, **kwargs):\n        # Write your code here\n        pass\n';
  const indent = source.match(/^\s*def\s+solve/m)?.[0].match(/^\s*/)?.[0] ?? '    ';
  return `class Solution:\n${indent}${signature.trim()}\n${indent}    # Write your code here\n${indent}    pass\n`;
}

function parseStdin(stdin) {
  if (typeof stdin !== 'string') return JSON.stringify(stdin);
  try {
    JSON.parse(stdin);
    return stdin;
  } catch {
    return JSON.stringify(parseLoose(stdin));
  }
}

function malformedInput(input, title = '') {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return 'stdin must be a JSON object';
  const visit = (value, path = '$') => {
    if (Array.isArray(value)) {
      const primitiveTypes = new Set(value.filter(item => item === null || typeof item !== 'object').map(item =>
        item === null ? 'null' : typeof item));
      if (primitiveTypes.size > 1) return `${path} contains mixed primitive types`;
      if (value.length > 0 && value.every(item => typeof item === 'string') &&
          value.some(item => /^-?\d+$/.test(item))) return `${path} contains numeric strings in an array`;
      if (/container with most water/i.test(title) && /\.height/.test(path) &&
          value.some(item => typeof item === 'number' && item > 10_000)) {
        return `${path} exceeds the problem's documented height limit`;
      }
      for (let i = 0; i < value.length; i += 1) {
        const error = visit(value[i], `${path}[${i}]`);
        if (error) return error;
      }
    } else if (value && typeof value === 'object') {
      for (const [key, nested] of Object.entries(value)) {
        const error = visit(nested, `${path}.${key}`);
        if (error) return error;
      }
    }
    return null;
  };
  return visit(input);
}

export function normalizeCases(value, fallbackHidden = false, title = '') {
  let parsed;
  try { parsed = parseLoose(value); } catch { return { cases: [], rejected: ['test case list is malformed'] }; }
  if (!Array.isArray(parsed)) return { cases: [], rejected: ['test case list is not an array'] };
  const cases = [];
  const rejected = [];
  for (const [index, raw] of parsed.entries()) {
    try {
      if (!raw || typeof raw !== 'object') throw new Error('case is not an object');
      const stdin = parseStdin(raw.stdin);
      const input = JSON.parse(stdin);
      const badInput = malformedInput(input, title);
      if (badInput) throw new Error(badInput);
      const expected = String(raw.expected_stdout ?? raw.expectedStdout ?? '').trim();
      if (!expected) throw new Error('expected_stdout is empty');
      if ((expected === '[]' || expected === '{}') &&
          /return\s+(?:1|0|true|false)\b|return\s+an?\s+boolean/i.test(String(title))) {
        throw new Error(`corrupt expected_stdout ${JSON.stringify(expected)} on a boolean problem`);
      }
      cases.push({
        order: Number.isInteger(raw.order) ? raw.order : index,
        stdin: JSON.stringify(input),
        expectedStdout: expected,
        isHidden: typeof raw.is_hidden === 'boolean' ? raw.is_hidden : fallbackHidden
      });
    } catch (error) {
      rejected.push(`case ${index}: ${error.message}`);
    }
  }
  return { cases, rejected };
}

function parseList(value) {
  if (value == null) return [];
  const result = parseLoose(value);
  if (!Array.isArray(result)) throw new Error('Expected a JSON array in source metadata.');
  return result;
}

function splitStatement(statement) {
  const markdown = htmlToMarkdown(statement);
  const constraints = markdown.match(/(?:^|\n)(?:#{1,6}\s*)?Constraints\s*\n([\s\S]*?)(?=\n#{1,6}\s|\n##? Examples|\s*$)/i)?.[1]?.trim() ?? '';
  const statementMd = markdown
    .replace(/\n#{1,6}\s*Examples\b[\s\S]*$/i, '')
    .replace(/\n#{1,6}\s*Constraints\b[\s\S]*$/i, '')
    .trim();
  return { statementMd, constraintsMd: constraints };
}

function normalizedHints(rawHints, metadataHints, pattern) {
  const hints = [...parseList(metadataHints), ...parseList(rawHints)]
    .map(item => htmlToMarkdown(typeof item === 'string' ? item : item?.text ?? ''))
    .filter(Boolean);
  const defaults = [
    `Identify the repeated work or property that determines whether the result is valid.`,
    `Choose a ${pattern === 'arrays-hashing' ? 'set or map' : pattern.replaceAll('-', ' ')} to track the useful state.`,
    `Process the input once while maintaining that state, then handle the relevant edge cases.`
  ];
  return [0, 1, 2].map(index => ({
    level: index + 1,
    label: ['Intuition', 'Data Structure', 'Algorithm'][index],
    text: hints[index] ?? defaults[index]
  }));
}

export function normalizeProblem(record, metadata, slug) {
  const pattern = classifyPattern(record, metadata);
  const statement = splitStatement(record.statement ?? metadata.description ?? '');
  const validationContext = `${record.title ?? ''} ${record.statement ?? ''}`;
  const exampleResult = normalizeCases(record.example_test_cases ?? [], false, validationContext);
  const hiddenResult = normalizeCases(record.hidden_test_cases ?? [], true, validationContext);
  const allTests = [...exampleResult.cases, ...hiddenResult.cases]
    .sort((a, b) => a.order - b.order);
  const solutionList = parseList(record.solutions);
  const pythonSolution = solutionList.find(solution =>
    String(solution.language ?? '').toLowerCase().startsWith('python') && solution.code);
  const starterPython = cleanStarterCode(record.starter_code_python ?? record.starter_codes?.python);
  const topics = Array.isArray(metadata.topics) ? metadata.topics :
    Array.isArray(record.tags) ? record.tags.map(tag => String(tag).replace(/[-_]/g, ' ')) : [];
  const metaSimilar = parseList(metadata.similar_questions);
  const similarSlugs = metaSimilar.map(item => slugify(item.titleSlug ?? item.slug ?? ''))
    .filter(Boolean);
  const sourceCode = pythonSolution?.code ?? metadata.solution_code_python ?? '';
  const code = String(sourceCode).replaceAll('path.clone()', 'path.copy()');
  const solution = code ? [{
    approach: pythonSolution?.approach ?? 'Reference solution',
    language: 'python',
    code,
    timeComplexity: pythonSolution?.time_complexity ?? null,
    spaceComplexity: pythonSolution?.space_complexity ?? null,
    explanationMd: htmlToMarkdown(pythonSolution?.explanation ?? '')
  }] : [];
  const alternateSourceCode = String(metadata.solution_code_python ?? '')
    .replaceAll('path.clone()', 'path.copy()');
  for (const [language, codeField] of [['java', 'solution_code_java'], ['cpp', 'solution_code_cpp']]) {
    const source = String(metadata[codeField] ?? '').trim();
    if (source) {
      solution.push({
        approach: 'Reference solution',
        language,
        code: source,
        timeComplexity: null,
        spaceComplexity: null,
        explanationMd: ''
      });
    }
  }
  const detail = {
    id: Number(record.frontend_id ?? record.id) || 0,
    slug,
    title: String(record.title ?? metadata.title ?? slug),
    difficulty: ['Easy', 'Medium', 'Hard'].includes(record.difficulty) ? record.difficulty :
      (['Easy', 'Medium', 'Hard'].includes(metadata.difficulty) ? metadata.difficulty : 'Medium'),
    pattern,
    topics: [...new Set(topics.map(topic => String(topic).trim()).filter(Boolean))].slice(0, 12),
    statementMd: statement.statementMd,
    constraintsMd: statement.constraintsMd,
    optimalTimeComplexity: pythonSolution?.time_complexity ?? 'Unknown',
    optimalSpaceComplexity: pythonSolution?.space_complexity ?? 'Unknown',
    hints: normalizedHints(record.hints, metadata.hints, pattern),
    starterCodes: { python: starterPython, java: null, cpp: null },
    exampleTestCases: exampleResult.cases.map(({ isHidden, ...test }) => test),
    hiddenTestCases: hiddenResult.cases.map(({ isHidden, ...test }) => test),
    solutions: solution,
    similarSlugs: [...new Set(similarSlugs)],
    hasPythonJudge: false
  };
  const rejectedTests = [...new Set([...exampleResult.rejected, ...hiddenResult.rejected])];
  return {
    detail,
    tests: allTests.map(({ order, stdin, expectedStdout }) => ({ order, stdin, expectedStdout })),
    sourceCode: code,
    alternateSourceCode: alternateSourceCode !== code ? alternateSourceCode : '',
    rejectedTests,
    needsRewrite: Boolean(statement.statementMd)
  };
}

export function parseMetadata(value) {
  const parsed = parseLoose(value);
  return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
}

export function selectRecordGroup(records) {
  const chosen = [...records].sort((a, b) =>
    ((parseList(b.example_test_cases).length + parseList(b.hidden_test_cases).length) -
      (parseList(a.example_test_cases).length + parseList(a.hidden_test_cases).length)))[0];
  const examples = new Map();
  const hidden = new Map();
  for (const record of records) {
    for (const test of parseList(record.example_test_cases)) {
      examples.set(JSON.stringify([test.stdin, test.expected_stdout]), test);
    }
    for (const test of parseList(record.hidden_test_cases)) {
      hidden.set(JSON.stringify([test.stdin, test.expected_stdout]), test);
    }
  }
  return {
    ...chosen,
    example_test_cases: [...examples.values()],
    hidden_test_cases: [...hidden.values()]
  };
}
