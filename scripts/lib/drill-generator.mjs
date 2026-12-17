import { PATTERNS } from './classifier.mjs';

const moduleInfo = {
  'arrays-hashing': ['Arrays & Hashing', 'Use when values must be looked up, counted, or grouped quickly.', 'Track each value once; a set answers membership and a map stores associated state.', 'Handle duplicates, empty input, and whether order matters.', '```python\nseen = set()\ncounts = {}\nfor value in values:\n    counts[value] = counts.get(value, 0) + 1\n```'],
  'two-pointers': ['Two Pointers', 'Use when a sorted sequence or two ends can narrow a search.', 'Move pointers according to a monotonic condition instead of checking every pair.', 'Watch duplicate values, pointer crossing, and sorted-input assumptions.', '```python\nleft, right = 0, len(values) - 1\nwhile left < right:\n    if condition:\n        left += 1\n    else:\n        right -= 1\n```'],
  'sliding-window': ['Sliding Window', 'Use for a contiguous range with a condition that changes as it moves.', 'Expand the right edge, then shrink the left edge until the window is valid.', 'Track empty windows, repeated values, and whether the condition is monotonic.', '```python\nleft = 0\nfor right, value in enumerate(values):\n    add(value)\n    while not valid():\n        remove(values[left])\n        left += 1\n```'],
  stack: ['Stacks', 'Use when the most recent unresolved item must be handled first.', 'Push pending state; pop it when a matching event resolves it.', 'Consider empty stacks, nesting, and leftover entries.', '```python\nstack = []\nfor value in values:\n    while stack and should_pop(stack[-1], value):\n        stack.pop()\n    stack.append(value)\n```'],
  'binary-search': ['Binary Search', 'Use on sorted data or a monotonic yes/no decision space.', 'Discard half the remaining candidates after each comparison.', 'Define inclusive bounds carefully and avoid infinite loops.', '```python\nleft, right = 0, len(values)\nwhile left < right:\n    mid = (left + right) // 2\n    if feasible(mid):\n        right = mid\n    else:\n        left = mid + 1\n```'],
  'linked-list': ['Linked Lists', 'Use when nodes link to successors and in-place pointer changes matter.', 'Keep a reference to the next node before rewiring links.', 'Check empty lists, one node, and whether a dummy head simplifies edges.', '```python\nprevious = None\ncurrent = head\nwhile current:\n    following = current.next\n    current.next = previous\n    previous, current = current, following\n```'],
  trees: ['Trees', 'Use for hierarchical data, path questions, or ordered tree properties.', 'Recursion or an explicit stack explores one subtree at a time.', 'Account for empty roots, skewed trees, and depth constraints.', '```python\ndef visit(node):\n    if node is None:\n        return\n    visit(node.left)\n    visit(node.right)\n```'],
  tries: ['Tries', 'Use when many strings share prefixes or prefix lookup is frequent.', 'Store one edge per character and mark word endings explicitly.', 'Distinguish a valid prefix from a complete stored word.', '```python\nnode = root\nfor char in word:\n    node = node.children.setdefault(char, {})\nnode[\"#\"] = True\n```'],
  'heap-priority-queue': ['Heaps & Priority Queues', 'Use when repeatedly selecting the smallest or largest pending item.', 'Keep only the best candidates when the requested rank is small.', 'Choose min/max behavior deliberately and handle ties.', '```python\nimport heapq\nheap = []\nheapq.heappush(heap, value)\nsmallest = heapq.heappop(heap)\n```'],
  backtracking: ['Backtracking', 'Use to enumerate valid combinations, paths, or arrangements.', 'Choose, recurse, and undo the choice so sibling branches start cleanly.', 'Prune impossible branches early and restore shared state on every path.', '```python\ndef search(state):\n    if complete(state):\n        answer.append(state.copy())\n        return\n    for choice in choices(state):\n        apply(choice)\n        search(state)\n        undo(choice)\n```'],
  graphs: ['Graphs', 'Use for relationships, reachability, components, and dependency ordering.', 'Represent neighbors explicitly and mark nodes when enqueued.', 'Handle disconnected components, cycles, and repeated edges.', '```python\nfrom collections import deque\nqueue = deque([start])\nseen = {start}\nwhile queue:\n    node = queue.popleft()\n    for neighbor in graph[node]:\n        if neighbor not in seen:\n            seen.add(neighbor)\n            queue.append(neighbor)\n```'],
  'dynamic-programming': ['Dynamic Programming', 'Use when choices create overlapping subproblems with reusable results.', 'Define a state that captures exactly what future decisions need.', 'Set base cases first and verify transition order and unreachable states.', '```python\ndp = [base_value] * (n + 1)\nfor i in range(1, n + 1):\n    dp[i] = transition(dp, i)\n```'],
  greedy: ['Greedy', 'Use when a locally best choice can be proven to preserve an optimal solution.', 'Sort or maintain a frontier, then commit to the best safe next choice.', 'A proof or exchange argument is essential; test counterexamples.', '```python\nanswer = 0\nfor choice in sorted(choices, key=priority):\n    if compatible(choice):\n        answer += take(choice)\n```'],
  intervals: ['Intervals', 'Use when ranges overlap, merge, or compete for resources.', 'Sort by a useful endpoint and process each range once.', 'Clarify inclusive endpoints and touching intervals.', '```python\nintervals.sort()\nmerged = []\nfor start, end in intervals:\n    if not merged or start > merged[-1][1]:\n        merged.append([start, end])\n    else:\n        merged[-1][1] = max(merged[-1][1], end)\n```'],
  'math-geometry': ['Math & Geometry', 'Use when the core problem reduces to a numeric identity or geometric relation.', 'Choose a representation that avoids unnecessary enumeration.', 'Check overflow, signs, boundaries, and precision.', '```python\nfrom math import gcd\ncommon = gcd(abs(a), abs(b))\n```'],
  'bit-manipulation': ['Bit Manipulation', 'Use when binary representation encodes flags, parity, or compact state.', 'Use masks to inspect, set, clear, or combine individual bits.', 'Mind signed values and the intended bit width.', '```python\nis_set = (value & (1 << bit)) != 0\nvalue |= 1 << bit\n```']
};

function complexityFor(pattern, problem) {
  const knownTime = problem.optimalTimeComplexity;
  const knownSpace = problem.optimalSpaceComplexity;
  if (knownTime && knownTime !== 'Unknown' && knownTime !== 'O(?)' &&
      knownSpace && knownSpace !== 'Unknown' && knownSpace !== 'O(?)') {
    return [knownTime, knownSpace];
  }
  if (!problem.hasPythonJudge) return [null, null];
  if (pattern === 'arrays-hashing' || pattern === 'stack') return ['O(n)', 'O(n)'];
  if (pattern === 'two-pointers' || pattern === 'linked-list' || pattern === 'bit-manipulation') return ['O(n)', 'O(1)'];
  if (pattern === 'sliding-window') return ['O(n)', 'O(k)'];
  if (pattern === 'binary-search') return ['O(log n)', 'O(1)'];
  if (pattern === 'trees') return ['O(n)', 'O(h)'];
  if (pattern === 'graphs') return ['O(V + E)', 'O(V + E)'];
  if (pattern === 'tries') return ['O(L)', 'O(total characters)'];
  if (pattern === 'heap-priority-queue') return ['O(n log n)', 'O(n)'];
  if (pattern === 'intervals') return ['O(n log n)', 'O(n)'];
  if (pattern === 'backtracking') return ['O(2^n)', 'O(n)'];
  if (pattern === 'dynamic-programming') return ['O(n)', 'O(n)'];
  if (pattern === 'greedy') return ['O(n log n)', 'O(1)'];
  if (pattern === 'math-geometry') return ['O(log n)', 'O(1)'];
  return ['O(n)', 'O(1)'];
}

export function makeRoadmaps(problems) {
  const present = new Set(problems.map(problem => problem.pattern));
  const patterns = PATTERNS.filter(pattern => present.has(pattern));
  const studentDifficultyOrder = ['Easy', 'Medium', 'Hard'];
  const professionalDifficultyOrder = ['Medium', 'Hard', 'Easy'];
  const difficultyRank = (problem, order) => {
    const rank = order.indexOf(problem.difficulty);
    return rank < 0 ? order.length : rank;
  };
  const moduleFor = (pattern, order, audience) => {
    const [title, when, intuition, edges, template] = moduleInfo[pattern];
    const difficultyOrder = audience === 'student'
      ? studentDifficultyOrder
      : professionalDifficultyOrder;
    const orderedProblems = problems
      .filter(problem => problem.pattern === pattern)
      .sort((a, b) => difficultyRank(a, difficultyOrder) - difficultyRank(b, difficultyOrder) ||
        a.title.localeCompare(b.title));
    return {
      id: `mod-${pattern}`,
      title,
      pattern,
      order,
      recommendedDifficultyOrder: difficultyOrder,
      practiceFocus: audience === 'student'
        ? 'Learn the pattern, then move from easier examples to harder applications.'
        : 'Prioritize interview-style medium and hard problems, then review the fundamentals.',
      batchSize: 8,
      totalProblemCount: orderedProblems.length,
      hasMoreProblems: orderedProblems.length > 8,
      conceptCardMd: `## When to Use\n${when}\n\n## Core Intuition\n${intuition}\n\n## Edge Cases\n${edges}`,
      keyTemplatesMd: template,
      problemSlugs: orderedProblems.slice(0, 8).map(problem => problem.slug)
    };
  };
  return [
    {
      id: 'student-foundations',
      title: 'DSA Foundations',
      audience: 'student',
      description: 'Build core DSA skills through a progressive, easy-to-hard path across the full problem catalog.',
      modules: patterns.map((pattern, index) => moduleFor(pattern, index + 1, 'student'))
    },
    {
      id: 'pro-interview-sprint',
      title: 'Pro Interview Sprint',
      audience: 'professional',
      description: 'Review high-yield interview patterns first, with medium and hard problems prioritized.',
      modules: [...patterns].sort((a, b) =>
        Number(['arrays-hashing', 'two-pointers', 'sliding-window', 'binary-search', 'graphs', 'dynamic-programming'].includes(b)) -
        Number(['arrays-hashing', 'two-pointers', 'sliding-window', 'binary-search', 'graphs', 'dynamic-programming'].includes(a)))
        .map((pattern, index) => moduleFor(pattern, index + 1, 'professional'))
    }
  ];
}

export function makePatternDrills(problems) {
  return problems.map((problem, index) => {
    const choices = [problem.pattern];
    for (let offset = 1; choices.length < 4; offset += 1) {
      const candidate = PATTERNS[(PATTERNS.indexOf(problem.pattern) + offset) % PATTERNS.length];
      if (!choices.includes(candidate)) choices.push(candidate);
    }
    const [time, space] = complexityFor(problem.pattern, problem);
    const explanation = moduleInfo[problem.pattern]?.[2] ??
      `Use the ${problem.pattern.replaceAll('-', ' ')} pattern to structure the solution.`;
    return {
      id: `ps-${index + 1}`,
      problemSlug: problem.slug,
      title: problem.title,
      difficulty: problem.difficulty,
      topics: problem.topics,
      statementMd: problem.statementMd,
      hasPythonJudge: Boolean(problem.hasPythonJudge),
      verificationStatus: problem.verificationStatus ??
        (problem.hasPythonJudge ? 'python-judge-verified' : 'unverified'),
      dataQualityStatus: problem.dataQualityStatus ?? 'needs-review',
      qualityFlags: problem.qualityFlags ?? [],
      promptSummaryMd: `Recognize the core ${problem.pattern.replaceAll('-', ' ')} pattern and select an efficient approach.`,
      constraintsMd: problem.constraintsMd,
      options: choices,
      correctPattern: problem.pattern,
      correctTimeComplexity: time,
      correctSpaceComplexity: space,
      explanation
    };
  });
}

function solutionFunction(code) {
  const lines = code.split(/\r?\n/);
  let start = -1;
  for (let i = 0; i < lines.length; i += 1) {
    if (/^def\s+(?!main\b)[A-Za-z_]\w*\s*\(/.test(lines[i])) { start = i; break; }
  }
  if (start < 0) return '';
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i += 1) {
    if (/^(?:def\s|class\s|if __name__)/.test(lines[i])) { end = i; break; }
  }
  return lines.slice(start, end).filter(line => line.trim() || !line).join('\n').trimEnd();
}

export function makeParsonsDrills(problems) {
  const drills = [];
  for (const problem of problems) {
    const code = solutionFunction(problem.solutions.find(solution => solution.language === 'python')?.code ?? '');
    const lines = code.split('\n');
    if (lines.length < 6 || lines.length > 14) continue;
    const chunks = [];
    for (let i = 0; i < lines.length; i += 2) {
      const group = lines.slice(i, Math.min(i + 2, lines.length));
      const nonEmpty = group.filter(line => line.trim());
      const baseline = nonEmpty.length ? Math.min(...nonEmpty.map(line => line.match(/^\s*/)[0].length)) : 0;
      chunks.push({
        code: group.map(line => line.slice(baseline)).join('\n').trimEnd(),
        indentLevel: Math.floor(baseline / 4)
      });
    }
    if (chunks.length < 3) continue;
    const ids = chunks.map((_, index) => `b${index + 1}`);
    const scrambled = [...chunks.keys()];
    const shift = (Number(problem.id) || drills.length + 1) % (scrambled.length - 1) + 1;
    scrambled.push(...scrambled.splice(0, shift));
    drills.push({
      id: `par-${drills.length + 1}`,
      problemSlug: problem.slug,
      title: problem.title,
      difficulty: problem.difficulty,
      pattern: problem.pattern,
      language: 'python',
      promptSummaryMd: `Reassemble the verified Python approach for ${problem.title}.`,
      blocks: scrambled.map(index => ({
        id: ids[index],
        code: chunks[index].code,
        indentLevel: chunks[index].indentLevel
      })),
      correctOrder: ids
    });
  }
  return drills;
}
