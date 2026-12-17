export const PATTERNS = [
  'arrays-hashing',
  'two-pointers',
  'sliding-window',
  'stack',
  'binary-search',
  'linked-list',
  'trees',
  'tries',
  'heap-priority-queue',
  'backtracking',
  'graphs',
  'dynamic-programming',
  'greedy',
  'intervals',
  'math-geometry',
  'bit-manipulation'
];

const aliases = new Map([
  ['arrays', 'arrays-hashing'],
  ['hashing', 'arrays-hashing'],
  ['sorting', 'arrays-hashing'],
  ['recursion', 'backtracking'],
  ['trie', 'tries'],
  ['heap', 'heap-priority-queue'],
  ['dp-general', 'dynamic-programming'],
  ['dp', 'dynamic-programming'],
  ['math', 'math-geometry'],
  ['geometry', 'math-geometry']
]);

export function classifyPattern(record, metadata = {}) {
  const rawPattern = String(record.pattern_category ?? '').toLowerCase().trim();
  if (PATTERNS.includes(rawPattern) && rawPattern !== 'two-pointers') return rawPattern;

  const topicText = [
    ...(Array.isArray(metadata.topics) ? metadata.topics : []),
    ...(Array.isArray(record.tags) ? record.tags : [])
  ].join(' ').toLowerCase();
  const text = `${record.title ?? ''} ${record.slug ?? ''} ${topicText}`.toLowerCase();
  const direct = aliases.get(rawPattern);
  if (direct && rawPattern !== 'arrays' && rawPattern !== 'sorting') return direct;

  if (/sliding.?window|substring|subarray|window/.test(text)) return 'sliding-window';
  if (/two.?pointer|container with most water|3sum|4sum|two sum ii/.test(text)) return 'two-pointers';
  if (/stack|parentheses|monotonic/.test(text)) return 'stack';
  if (/binary.?search|search insert|search in rotated/.test(text)) return 'binary-search';
  if (/linked.?list|listnode/.test(text)) return 'linked-list';
  if (/\b(tree|trees|bst|binary tree|lowest common ancestor)\b/.test(text)) return 'trees';
  if (/trie|prefix tree/.test(text)) return 'tries';
  if (/heap|priority.?queue|kth largest|top k/.test(text)) return 'heap-priority-queue';
  if (/backtrack|permutation|combination|subsets|word search/.test(text)) return 'backtracking';
  if (/graph|course schedule|island|shortest path|union.?find|topological/.test(text)) return 'graphs';
  if (/interval|meeting rooms/.test(text)) return 'intervals';
  if (/greedy|jump game|gas station/.test(text)) return 'greedy';
  if (/bit.?manipulation|xor|bitwise/.test(text)) return 'bit-manipulation';
  if (/math|geometry|prime|roman|integer|factorial|power of/.test(text)) return 'math-geometry';
  if (/dp-general|dynamic.?programming|subsequence|knapsack|coin change|decode ways|house robber/.test(text)) return 'dynamic-programming';
  if (/array|hash|duplicate|frequency|sum|anagram/.test(text)) return 'arrays-hashing';
  return direct && PATTERNS.includes(direct) ? direct : 'arrays-hashing';
}
