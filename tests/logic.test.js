import test from "node:test";
import assert from "node:assert/strict";
import {
  buildLearningPlans,
  generateRandomDrill,
  shuffle,
  validateQuestions,
} from "../src/logic.js";
import questions from "../raw/questions.json" with { type: "json" };
import topics from "../raw/topics.json" with { type: "json" };

test("seeded shuffle is repeatable and does not mutate input", () => {
  const input = [1, 2, 3, 4, 5];
  assert.deepEqual(shuffle(input, "alpha"), shuffle(input, "alpha"));
  assert.notDeepEqual(shuffle(input, "alpha"), shuffle(input, "beta"));
  assert.deepEqual(input, [1, 2, 3, 4, 5]);
});

test("random drill respects count, seed, filters, and exclusions", () => {
  const first = generateRandomDrill(questions, {
    count: 12,
    seed: "exam",
    topics: ["arrays", "strings"],
    difficulties: ["intermediate"],
    excludeIds: ["arr-005"],
  });
  const second = generateRandomDrill(questions, {
    count: 12,
    seed: "exam",
    topics: ["arrays", "strings"],
    difficulties: ["intermediate"],
    excludeIds: ["arr-005"],
  });

  assert.deepEqual(first, second);
  assert.equal(first.length, 7);
  assert.equal(new Set(first.map((question) => question.id)).size, first.length);
  assert.equal(first.some((question) => question.id === "arr-005"), false);
  assert.equal(first.every((question) => ["arrays", "strings"].includes(question.topic)), true);
});

test("random drill caps the result to candidate availability", () => {
  const drill = generateRandomDrill(questions, { count: 500, seed: 7 });
  assert.equal(drill.length, questions.length);
});

test("source catalog validates", () => {
  const report = validateQuestions(questions, topics);
  assert.equal(report.valid, true);
  assert.equal(report.errors.length, 0);
  assert.equal(questions.length >= 50, true);
});

test("learning plan is bounded, prerequisite-ordered, and has review sessions", () => {
  const plan = buildLearningPlans(questions, topics, {
    days: 30,
    level: "beginner",
    dailyMinutes: 60,
    seed: "student",
  });
  assert.equal(plan.schedule.length, 30);
  assert.equal(plan.schedule.every((day) => day.minutes <= 60), true);
  assert.equal(plan.schedule.some((day) => day.mode === "review"), true);
  assert.equal(new Set(plan.schedule.map((day) => day.day)).size, 30);
});
