import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildLearningPlans, generateRandomDrill } from "../src/logic.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const publicDir = path.join(root, "public");
const port = Number(process.env.PORT) || 3000;

const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url, `http://${request.headers.host ?? "localhost"}`);
    if (request.method !== "GET") return send(response, 405, { error: "Only GET requests are supported" });

    if (url.pathname === "/api/random") {
      const questions = await readJson(path.join(publicDir, "data", "questions.json"));
      const count = boundedInteger(url.searchParams.get("count"), 1, 50, 10);
      const seed = url.searchParams.get("seed") ?? "dsa";
      const topics = url.searchParams.getAll("topic");
      const difficulties = url.searchParams.getAll("difficulty");
      const excludeIds = url.searchParams.getAll("exclude");
      const items = generateRandomDrill(questions.items, {
        count,
        seed,
        topics,
        difficulties,
        excludeIds,
      });
      return send(response, 200, { count: items.length, seed, items });
    }

    if (url.pathname === "/api/plan") {
      const [questions, topics] = await Promise.all([
        readJson(path.join(publicDir, "data", "questions.json")),
        readJson(path.join(root, "raw", "topics.json")),
      ]);
      const plan = buildLearningPlans(questions.items, topics, {
        days: boundedInteger(url.searchParams.get("days"), 1, 365, 30),
        level: ["beginner", "intermediate", "advanced"].includes(url.searchParams.get("level"))
          ? url.searchParams.get("level")
          : "intermediate",
        dailyMinutes: boundedInteger(url.searchParams.get("dailyMinutes"), 15, 360, 90),
        seed: url.searchParams.get("seed") ?? "dsa",
      });
      return send(response, 200, plan);
    }

    const relativePath = url.pathname === "/" ? "index.html" : url.pathname.replace(/^\/+/, "");
    let filePath = path.resolve(publicDir, relativePath);
    if (!filePath.startsWith(`${publicDir}${path.sep}`) && filePath !== publicDir) {
      return send(response, 403, { error: "Forbidden" });
    }
    await stat(filePath);
    const body = await readFile(filePath);
    response.writeHead(200, {
      "Content-Type": contentType(filePath),
      "Cache-Control": "public, max-age=300",
    });
    response.end(body);
  } catch (error) {
    const status = error.code === "ENOENT" ? 404 : 500;
    send(response, status, { error: status === 404 ? "Not found" : "Internal server error" });
  }
});

server.listen(port, () => {
  console.log(`DSA API listening at http://localhost:${port}`);
});

async function readJson(filePath) {
  return JSON.parse(await readFile(filePath, "utf8"));
}

function boundedInteger(value, minimum, maximum, fallback) {
  const number = Number(value);
  return Number.isFinite(number)
    ? Math.max(minimum, Math.min(maximum, Math.trunc(number)))
    : fallback;
}

function send(response, status, value) {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  response.end(`${JSON.stringify(value, null, 2)}\n`);
}

function contentType(filePath) {
  if (filePath.endsWith(".json")) return "application/json; charset=utf-8";
  if (filePath.endsWith(".html")) return "text/html; charset=utf-8";
  if (filePath.endsWith(".js")) return "text/javascript; charset=utf-8";
  if (filePath.endsWith(".css")) return "text/css; charset=utf-8";
  return "application/octet-stream";
}
