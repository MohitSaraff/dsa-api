export function hashString(value) {
  let hash = 2166136261;
  for (const character of String(value)) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function seededRandom(seed) {
  let state = (typeof seed === "string" ? hashString(seed) : Number(seed) || 1) >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let result = state;
    result = Math.imul(result ^ (result >>> 15), result | 1);
    result ^= result + Math.imul(result ^ (result >>> 7), result | 61);
    return ((result ^ (result >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle(items, seed) {
  const random = seededRandom(seed);
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const target = Math.floor(random() * (index + 1));
    [result[index], result[target]] = [result[target], result[index]];
  }
  return result;
}

export function generateRandomDrill(
  questions,
  {
    count = 10,
    seed = "dsa",
    topics = [],
    difficulties = [],
    excludeIds = [],
  } = {},
) {
  const excluded = new Set(excludeIds);
  let candidates = questions.filter((question) => !excluded.has(question.id));

  if (topics.length) {
    candidates = candidates.filter((question) => topics.includes(question.topic));
  }
  if (difficulties.length) {
    candidates = candidates.filter((question) => difficulties.includes(question.difficulty));
  }

  const requested = Math.max(0, Math.min(Math.trunc(count), candidates.length));
  const groups = new Map();
  for (const question of shuffle(candidates, seed)) {
    if (!groups.has(question.topic)) groups.set(question.topic, []);
    groups.get(question.topic).push(question);
  }

  const selected = [];
  const topicIds = shuffle([...groups.keys()], `${seed}:topics`);
  const difficultyCounts = new Map();
  let cursor = 0;
  while (selected.length < requested && cursor < requested * topicIds.length) {
    for (const topicId of topicIds) {
      const list = groups.get(topicId);
      if (list && list.length) {
        list.sort((left, right) => {
          const leftCount = difficultyCounts.get(left.difficulty) ?? 0;
          const rightCount = difficultyCounts.get(right.difficulty) ?? 0;
          return leftCount - rightCount;
        });
        const next = list.shift();
        selected.push(next);
        difficultyCounts.set(
          next.difficulty,
          (difficultyCounts.get(next.difficulty) ?? 0) + 1,
        );
        if (selected.length === requested) break;
      }
    }
    cursor += 1;
  }

  return selected.map((question) => ({ ...question }));
}

export function validateQuestions(questions, topics) {
  const errors = [];
  const warnings = [];
  const ids = new Set();
  const topicIds = new Set(topics.map((topic) => topic.id));

  if (!Array.isArray(questions) || questions.length === 0) {
    errors.push("questions.json must contain at least one question");
  }

  for (const question of questions ?? []) {
    if (!question.id) errors.push("Question is missing an id");
    if (ids.has(question.id)) errors.push(`Duplicate question id: ${question.id}`);
    ids.add(question.id);
    if (!topicIds.has(question.topic)) errors.push(`Unknown topic for ${question.id}: ${question.topic}`);
    if (!["beginner", "intermediate", "advanced"].includes(question.difficulty)) {
      errors.push(`Invalid difficulty for ${question.id}: ${question.difficulty}`);
    }
    if (!Number.isInteger(question.estimatedMinutes) || question.estimatedMinutes < 5) {
      errors.push(`Invalid estimatedMinutes for ${question.id}`);
    }
  }

  for (const topic of topics) {
    if (!topic.prerequisites.every((id) => topicIds.has(id))) {
      errors.push(`Unknown prerequisite for topic ${topic.id}`);
    }
  }

  for (const topic of topics) {
    const count = (questions ?? []).filter((question) => question.topic === topic.id).length;
    if (count < 3) warnings.push(`Topic ${topic.id} has only ${count} questions`);
  }

  return { valid: errors.length === 0, errors, warnings };
}

export function buildLearningPlans(questions, topics, options = {}) {
  const {
    days = 30,
    level = "intermediate",
    dailyMinutes = 90,
    seed = "dsa",
  } = options;

  const duration = Math.max(1, Math.trunc(days));
  const difficultyForLevel = {
    beginner: ["beginner", "beginner", "intermediate"],
    intermediate: ["beginner", "intermediate", "advanced"],
    advanced: ["intermediate", "advanced", "advanced"],
  }[level] ?? ["beginner", "intermediate", "advanced"];

  const orderedTopics = [];
  const topicMap = new Map(topics.map((topic) => [topic.id, topic]));
  const visit = (topicId) => {
    const topic = topicMap.get(topicId);
    if (!topic || orderedTopics.includes(topicId)) return;
    for (const prerequisite of topic.prerequisites ?? []) visit(prerequisite);
    orderedTopics.push(topicId);
  };
  for (const topic of shuffle(topics, `${seed}:plan-topics`)) visit(topic.id);

  const levelIndex = level === "beginner" ? 0 : level === "advanced" ? 2 : 1;
  const pool = shuffle(questions, `${seed}:plan-questions`);
  const schedule = [];
  let questionIndex = 0;

  for (let day = 1; day <= duration; day += 1) {
    if (day % 7 === 6) {
      schedule.push({
        day,
        title: "Review and revision",
        minutes: Math.max(30, Math.round(dailyMinutes * 0.75)),
        questionIds: [],
        mode: "review",
      });
      continue;
    }

    const topic = topicMap.get(orderedTopics[(day - 1) % orderedTopics.length]);
    const preferredDifficulty = difficultyForLevel[
      Math.min(2, levelIndex + (day % 3 === 0 ? 1 : 0))
    ];
    const eligible = pool.filter(
      (question) =>
        question.topic === topic.id &&
        (question.difficulty === preferredDifficulty ||
          question.difficulty === difficultyForLevel[1]),
    );
    const available = eligible.length ? eligible : pool.filter((question) => question.topic === topic.id);
    const capacity = Math.max(2, Math.floor(dailyMinutes / 20));
    const selected = [];

    for (let offset = 0; selected.length < capacity && offset < available.length; offset += 1) {
      const question = available[(questionIndex + offset) % available.length];
      if (!selected.some((item) => item.id === question.id)) selected.push(question);
    }
    questionIndex += capacity;

    schedule.push({
      day,
      title: topic.name,
      minutes: dailyMinutes,
      questionIds: selected.map((question) => question.id),
      mode: day % 7 === 0 ? "mixed-practice" : "learning",
    });
  }

  const topicSections = orderedTopics.map((topicId) => {
    const topic = topicMap.get(topicId);
    const orderedProblems = shuffle(
      questions.filter((question) => question.topic === topicId),
      `${seed}:topic:${topicId}`,
    ).map((question) => ({
      id: question.id,
      title: question.title,
      difficulty: question.difficulty,
      estimatedMinutes: question.estimatedMinutes,
      tags: question.tags ?? [],
    }));
    return {
      id: topic.id,
      name: topic.name,
      description: topic.description,
      prerequisites: topic.prerequisites ?? [],
      count: orderedProblems.length,
      orderedProblems,
    };
  });

  return {
    id: `${duration}-${level}-${seed}`,
    days: duration,
    level,
    dailyMinutes,
    seed,
    count: schedule.reduce((sum, day) => sum + day.questionIds.length, 0),
    topics: topicSections,
    schedule,
  };
}
