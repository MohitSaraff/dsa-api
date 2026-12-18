import { API_VERSION } from '../../api/lib/api-constants.mjs';

export const patternIntelligence = {
  'arrays-hashing': {
    label: 'Arrays & Hashing',
    interviewFrequency: 10,
    smartHint: 'Track the smallest piece of prior information that makes the current value useful.',
    commonTrap: 'Check duplicates, empty input, and whether original order must be preserved.'
  },
  'two-pointers': {
    label: 'Two Pointers',
    interviewFrequency: 9,
    smartHint: 'Write down what condition makes each pointer move before starting the scan.',
    commonTrap: 'Moving the wrong pointer or skipping valid pairs around duplicate values.'
  },
  'sliding-window': {
    label: 'Sliding Window',
    interviewFrequency: 9,
    smartHint: 'Identify what enters and leaves the window, and what makes it valid.',
    commonTrap: 'Using a sliding window when the validity condition is not monotonic.'
  },
  stack: {
    label: 'Stacks',
    interviewFrequency: 8,
    smartHint: 'Keep only unresolved items on the stack and state exactly when one resolves.',
    commonTrap: 'Popping an empty stack or leaving stale unresolved entries.'
  },
  'binary-search': {
    label: 'Binary Search',
    interviewFrequency: 9,
    smartHint: 'Find a monotonic yes/no condition, then define the first valid boundary.',
    commonTrap: 'Off-by-one bounds or applying binary search without a monotonic condition.'
  },
  'linked-list': {
    label: 'Linked Lists',
    interviewFrequency: 7,
    smartHint: 'Save the next node before changing any link.',
    commonTrap: 'Losing the remaining list while rewiring or mishandling the head node.'
  },
  trees: {
    label: 'Trees',
    interviewFrequency: 9,
    smartHint: 'Define what each recursive call returns before combining child results.',
    commonTrap: 'Missing the empty-tree base case or confusing node depth with height.'
  },
  tries: {
    label: 'Tries',
    interviewFrequency: 6,
    smartHint: 'Separate the path for a prefix from the marker for a complete word.',
    commonTrap: 'Treating an existing prefix as a complete stored word.'
  },
  'heap-priority-queue': {
    label: 'Heaps & Priority Queues',
    interviewFrequency: 8,
    smartHint: 'Decide which candidate must be removed next and choose the heap polarity to match.',
    commonTrap: 'Keeping the wrong side of the heap or mishandling ties.'
  },
  backtracking: {
    label: 'Backtracking',
    interviewFrequency: 7,
    smartHint: 'Make a choice, recurse, and restore exactly the state changed by that choice.',
    commonTrap: 'Failing to undo shared state before exploring the next branch.'
  },
  graphs: {
    label: 'Graphs',
    interviewFrequency: 9,
    smartHint: 'Choose the traversal from the question: reachability, shortest path, or dependency order.',
    commonTrap: 'Marking nodes too late, revisiting cycles, or ignoring disconnected components.'
  },
  'dynamic-programming': {
    label: 'Dynamic Programming',
    interviewFrequency: 10,
    smartHint: 'Name the state in one sentence, then derive transitions from smaller states.',
    commonTrap: 'Using an incomplete state or evaluating transitions before their dependencies.'
  },
  greedy: {
    label: 'Greedy',
    interviewFrequency: 8,
    smartHint: 'Test whether a locally best choice can be justified by an exchange argument.',
    commonTrap: 'Assuming a locally optimal choice is globally optimal without a proof.'
  },
  intervals: {
    label: 'Intervals',
    interviewFrequency: 7,
    smartHint: 'Sort by the endpoint that makes the next overlap decision simplest.',
    commonTrap: 'Mishandling inclusive endpoints or intervals that touch at a boundary.'
  },
  'math-geometry': {
    label: 'Math & Geometry',
    interviewFrequency: 7,
    smartHint: 'Reduce the problem to an invariant or formula before enumerating cases.',
    commonTrap: 'Ignoring sign, overflow, precision, or boundary conditions.'
  },
  'bit-manipulation': {
    label: 'Bit Manipulation',
    interviewFrequency: 6,
    smartHint: 'Write the bit mask explicitly and reason about the intended integer width.',
    commonTrap: 'Mixing signed shifts, bit width, and mask precedence.'
  }
};

export const relatedPatternPairs = [
  ['dynamic-programming', 'graphs'],
  ['binary-search', 'greedy'],
  ['two-pointers', 'sliding-window'],
  ['arrays-hashing', 'trees'],
  ['stack', 'trees'],
  ['heap-priority-queue', 'greedy'],
  ['backtracking', 'graphs'],
  ['intervals', 'greedy'],
  ['math-geometry', 'bit-manipulation'],
  ['linked-list', 'two-pointers'],
  ['tries', 'arrays-hashing']
];

export const apiVersion = API_VERSION;
