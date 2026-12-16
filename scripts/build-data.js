import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  buildLearningPlans,
  generateRandomDrill,
  validateQuestions,
} from "../src/logic.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const rawDir = path.join(root, "raw");
const outDir = path.join(root, "public", "data");

await mkdir(outDir, { recursive: true });

const questions = JSON.parse(await readFile(path.join(rawDir, "questions.json"), "utf8"));
const topics = JSON.parse(await readFile(path.join(rawDir, "topics.json"), "utf8"));

const report = validateQuestions(questions, topics);
if (!report.valid) {
  throw new Error(`Invalid question data:\n${report.errors.join("\n")}`);
}

const topicIndex = Object.fromEntries(
  topics.map((topic) => [
    topic.id,
    {
      id: topic.id,
      name: topic.name,
      description: topic.description,
      prerequisites: topic.prerequisites,
    },
  ]),
);

const counts = Object.fromEntries(
  topics.map((topic) => [
    topic.id,
    questions.filter((question) => question.topic === topic.id).length,
  ]),
);

const catalog = {
  generatedAt: new Date().toISOString(),
  count: questions.length,
  topics: counts,
  items: questions,
};

await writeFile(
  path.join(outDir, "questions.json"),
  `${JSON.stringify(catalog, null, 2)}\n`,
);

for (const topic of topics) {
  const items = questions.filter((question) => question.topic === topic.id);
  await writeJson(path.join(outDir, "topics", `${topic.id}.json`), {
    topic: topicIndex[topic.id],
    count: items.length,
    items,
  });
}

for (const difficulty of ["beginner", "intermediate", "advanced"]) {
  const items = questions.filter((question) => question.difficulty === difficulty);
  await writeJson(path.join(outDir, "difficulty", `${difficulty}.json`), {
    difficulty,
    count: items.length,
    items,
  });
}

const randomCatalog = { drills: [] };
for (const count of [5, 10, 15, 20]) {
  for (let seed = 1; seed <= 20; seed += 1) {
    const items = generateRandomDrill(questions, { count, seed });
    const id = `${count}-${seed}`;
    await writeJson(path.join(outDir, "drills", `${id}.json`), {
      id,
      count: items.length,
      seed,
      items,
    });
    randomCatalog.drills.push({ id, count: items.length, seed });
  }
}
await writeJson(path.join(outDir, "drills.json"), randomCatalog);

const planCatalog = { plans: [] };
for (const days of [7, 14, 30, 60]) {
  for (const level of ["beginner", "intermediate", "advanced"]) {
    for (let seed = 1; seed <= 4; seed += 1) {
      const plan = buildLearningPlans(questions, topics, {
        days,
        level,
        dailyMinutes: level === "beginner" ? 60 : 90,
        seed,
      });
      const id = `${days}-${level}-${seed}`;
      await writeJson(path.join(outDir, "plans", `${id}.json`), plan);
      planCatalog.plans.push({ id, days, level, seed });
    }
  }
}
await writeJson(path.join(outDir, "plans.json"), planCatalog);

await writeJson(path.join(outDir, "index.json"), {
  name: "DSA Static JSON API",
  version: 1,
  questionCount: questions.length,
  endpoints: {
    catalog: "questions.json",
    topics: "topics.json",
    drills: "drills.json",
    plans: "plans.json",
  },
  topics: topicIndex,
});
await writeJson(path.join(outDir, "topics.json"), {
  count: topics.length,
  items: topics,
});

await writeJson(path.join(root, "reports", "audit-report.json"), {
  valid: report.valid,
  questionCount: questions.length,
  topicCount: topics.length,
  errors: report.errors,
  warnings: report.warnings,
});

async function writeJson(filePath, value) {
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`);
}
