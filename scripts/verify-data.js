import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = path.join(root, "public", "data");
const required = [
  "index.json",
  "questions.json",
  "drills.json",
  "plans.json",
];

const errors = [];
for (const file of required) {
  try {
    await stat(path.join(dataDir, file));
  } catch {
    errors.push(`Missing ${file}`);
  }
}

if (!errors.length) {
  const catalog = JSON.parse(await readFile(path.join(dataDir, "questions.json"), "utf8"));
  const ids = new Set(catalog.items.map((question) => question.id));
  if (ids.size !== catalog.items.length) errors.push("Duplicate generated question IDs");
  if (catalog.count !== catalog.items.length) errors.push("Question count does not match items");
  if (catalog.count < 50) errors.push("Catalog should contain at least 50 questions");

  const drills = JSON.parse(await readFile(path.join(dataDir, "drills.json"), "utf8"));
  if (drills.drills.length < 80) errors.push("Random drill catalog is incomplete");

  const plans = JSON.parse(await readFile(path.join(dataDir, "plans.json"), "utf8"));
  if (plans.plans.length < 48) errors.push("Learning plan catalog is incomplete");
}

if (errors.length) {
  throw new Error(`Data verification failed:\n${errors.join("\n")}`);
}

console.log("Data verification passed.");
