# DSA Static JSON API

This project builds a static, GET-only JSON API and learning drills from the
two files in `raw/`. The build validates cases and executes Python references
locally; Python is not run by the deployed API. Its stateless learning APIs
index all 3,907 catalog entries and need no user database or write endpoints.

```sh
npm run build:data && npm run verify:data
```

The build writes JSON files beneath `public/data/` and quality reports beneath
`reports/`. Review `reports/audit-report.json` and rewrite any flagged
third-party-derived descriptions before a store release. Set up the Vercel
project with this directory as its root and deploy with `npx vercel --prod`.
For local API testing, run `npm run dev`.

The generated intelligence index includes every problem, with a unique catalog
ID, topic and pattern taxonomy, heuristic difficulty/time estimates, and
same-pattern progression links. Metadata such as interview frequency, smart
hints, and common traps is explicitly heuristic rather than measured user or
interview data.

Use `GET /random?count=10&audience=student` to get a random set of catalog
entries. `audience` can be `student` or `professional` (or `pro`); students
default to Easy and Medium problems, while professionals default to Medium and
Hard. Optional `pattern` and `difficulty` filters are supported. `count` must
be between 1 and 50. Each entry contains a `detailPath` for fetching its full
problem data. The random endpoint is also available at `/api/random`.

Each roadmap module includes an initial batch of up to 8 `problemSlugs`, plus
`batchSize`, `totalProblemCount`, and `hasMoreProblems`. To refresh a module
without repeating its initial problems, request `/random` with the module's
`pattern`, roadmap `audience`, `count=8`, and those initial slugs in `exclude`.
Use a stable `seed` and the response's `nextOffset` for later refreshes; this
pages through one randomized order without repeating results. Keep the same seed
and initial `exclude` list for every page, and pass the previous response's
`nextOffset`. When `hasMore` is false, that filtered topic has no more problems
in that sequence.

Example: `/random?count=8&pattern=graphs&audience=student&exclude=known-slug-1,known-slug-2&seed=topic-session-1&offset=0`.
The manifest version is bumped to `2` for the roadmap batch response change.

Catalog entries and pattern drills include `verificationStatus`,
`dataQualityStatus`, and `qualityFlags`; problem detail records also include
`qualityChecks`. `verificationStatus` is `python-judge-verified` only when a
Python reference passes the retained test cases; other problems are marked
`unverified`. The checks report structural presence/format for statements,
tags, solutions, and complexities; they do not claim semantic correctness.
Source-derived content is flagged for human review. Aggregate counts and
per-problem findings are recorded in `reports/audit-report.json`.

## Stateless Intelligent API

The Android client can call these routes under `/api/`. Every dynamic API
response uses the envelope below, including errors:

```json
{
  "ok": true,
  "meta": { "version": "1.0.0", "count": 1, "generated_ms": 0.42 },
  "data": {}
}
```

Error responses set `ok` to `false`, `data` to `null`, and add
`error: { "code": "...", "message": "..." }`. Every route accepts `GET`;
`OPTIONS` returns the same envelope for CORS preflight. Other methods return
`405`. No user progress is stored on the server.

| Route | Purpose |
|---|---|
| `GET /api/health` | Dataset status and generated-index integrity |
| `GET /api/manifest` | Complete topic/pattern taxonomy, counts, and roadmap summaries |
| `GET /api/problems` | Full-catalog filtering, compact field selection, and cursor pagination |
| `GET /api/problems/:id` | Full problem details plus generated `smart_context` |
| `GET /api/smart/analyze` | Mastery, weak spots, readiness tier, ranked next steps |
| `GET /api/roadmaps/:topic` | Learn, Medium practice, Hard, and Boss stages |
| `GET /api/roadmaps/:topic/hard-set` | Unsolved Hard set, or paired-pattern Boss Mix |
| `GET /api/drills/pattern-sprint` | Deterministic pattern-recognition drill |
| `GET /api/drills/parsons` | Code-ordering drill; answer hidden unless requested |
| `GET /api/daily` | UTC-deterministic problem and same-pattern Hard bonus |

`/health`, `/daily`, and `/random` remain compatibility aliases. `/api/random`
also remains available. Static assets under `/data/` continue to return their
raw JSON files rather than the dynamic API envelope.

### Stateless progress and stable IDs

The generated index assigns a unique numeric `id` from the catalog slug order;
it is independent of the source dataset's missing or duplicate IDs. Use those
API IDs in `solved=1,14,89`. The optional `solved_bits` parameter accepts a
base64url-encoded bitset, where bit 0 represents API ID 1. Do not mix the two
formats in one request. Invalid or out-of-range IDs return `400`.

Personalized responses are marked `private, no-store`; catalog and taxonomy
responses use shared cache headers. `/api/problems` supports
`topic`, `pattern`, `difficulty`, `search`, `exclude_solved`, `limit`,
`cursor`, and `fields`. Search covers title, slug, pattern, and topic labels.
The cursor is opaque and bound to the active filters. Limits are capped at 100.
`/api/problems/:id` and `/api/smart/analyze` also accept comma-separated
`fields` for compact responses.
Analysis returns five recommendations by default; `recommendation_limit` may
reduce that to 1–5 for a smaller mobile response.

`/api/smart/analyze` accepts `solved`, `solved_bits`, and optional `fields`.
Roadmaps accept the same progress parameters plus `limit` (1–100, default 20)
and `offset` to page the Medium practice stage; completion counts cover the
full stage. Hard-set routes accept `solved`, `limit` (1–50, default 10),
`offset` (default 0), and `mode=hard|boss`; `mode` defaults to `hard`.
Pattern sprint accepts `topic` or `pattern`,
`difficulty`, `count` (1–50, default 10), `seed`, and solved-state parameters.
Parsons accepts `topic` or `pattern`, `count` (1–5, default 5), and
`reveal=true` to include the answer key. `/api/daily` has no query parameters.

`/api/smart/analyze` returns per-topic and per-pattern mastery, weak patterns,
skipped tiers, a readiness tier, and up to five recommendations with a
`why_recommended` explanation. After a topic's eight-problem Learn (Core) batch
is complete, its Hard Gauntlet becomes available immediately; Medium practice
progress is still included in the roadmap. `mode=boss` requires Learn (Core)
completion in both linked patterns. Both hard-set modes exclude IDs passed in
`solved`.

Difficulty score, estimated time, interview frequency, warmup/next-hard links,
smart hints, and common traps are build-time heuristics. The latter cues are
pattern-level, not individually authored guarantees. A Hard-set
`pattern_twist` lists secondary topic tags from the catalog; those tags are not
proof that a problem combines two algorithms. Quality and judge-verification
flags remain available on list/detail records.

### Example: enriched problem detail

Request: `GET /api/problems/2?fields=id,title,difficulty,primary_pattern,smart_context`

```json
{
  "ok": true,
  "meta": { "version": "1.0.0", "count": 1, "generated_ms": 0.77 },
  "data": {
    "id": 2,
    "title": "1-bit and 2-bit Characters",
    "difficulty": "Easy",
    "primary_pattern": "arrays-hashing",
    "smart_context": {
      "warmup_id": 555,
      "next_harder_ids": [1899, 2563, 3133],
      "smart_hint": "Track the smallest piece of prior information that makes the current value useful.",
      "common_trap": "Check duplicates, empty input, and whether original order must be preserved.",
      "pattern_tags": ["arrays-hashing", "array"],
      "relation_basis": "higher-difficulty-first; same-tier peers fill remaining links"
    }
  }
}
```

### Example: compact stateless analysis

Request: `GET /api/smart/analyze?solved=1&fields=solved_count,current_readiness_tier,top_recommendations&recommendation_limit=1`

```json
{
  "ok": true,
  "meta": { "version": "1.0.0", "count": 1, "generated_ms": 0 },
  "data": {
    "solved_count": 1,
    "current_readiness_tier": "learn_core",
    "top_recommendations": [
      {
        "id": 23,
        "slug": "actors-and-directors-who-cooperated-at-least-three-times",
        "title": "Actors and Directors Who Cooperated At Least Three Times",
        "difficulty": "Easy",
        "primary_pattern": "arrays-hashing",
        "difficulty_score": 2,
        "estimated_minutes": 15,
        "why_recommended": "Continue Learn (Core) for Arrays & Hashing (0% overall mastery)."
      }
    ]
  }
}
```

### Example: unlocked Hard set

Request: `GET /api/roadmaps/arrays-hashing/hard-set?solved=<core-ids>&limit=1`

```json
{
  "ok": true,
  "meta": { "version": "1.0.0", "count": 1, "generated_ms": 0.66 },
  "data": {
    "mode": "hard",
    "topic": "Arrays & Hashing",
    "patterns": [{ "id": "arrays-hashing", "label": "Arrays & Hashing" }],
    "total_available": 126,
    "returned": 1,
    "next_offset": 1,
    "problems": [
      {
        "id": 1332,
        "slug": "first-letter-capitalization",
        "title": "First Letter Capitalization",
        "difficulty": "Hard",
        "primary_pattern": "arrays-hashing",
        "difficulty_score": 8,
        "estimated_minutes": 50,
        "time_target_minutes": 65,
        "interview_frequency": 10,
        "tier": "Approachable Hard",
        "pattern_twist": ["database"],
        "why_recommended": "Unsolved Hard problem selected from the Arrays & Hashing progression."
      }
    ]
  }
}
```

# DSA API Contract

## Overview

The DSA API provides catalog data, curated roadmaps, deterministic daily problems,
and learning drills.

- Protocol: HTTP/HTTPS
- Methods: `GET`
- Content type: `application/json`
- CORS: `Access-Control-Allow-Origin: *`
- Default local base URL: `http://localhost:3000`
- Supported dynamic routes: the `/api/*` endpoints above and compatibility
  aliases `/health`, `/daily`, and `/random`, plus static files under `/data/`

Dynamic endpoints support `OPTIONS` and return a `200` JSON envelope. Every
dynamic success and error uses `{ "ok": ..., "meta": ..., "data": ... }`.

## Endpoints

| Endpoint | Description | Cache behavior |
|---|---|---|
| `GET /api/health` | Dataset status and intelligence-index integrity | 60 seconds browser / 300 seconds shared |
| `GET /api/manifest` | Complete API taxonomy and roadmap summaries | 1 hour shared |
| `GET /api/problems` | Filtered, paginated problem catalog | 5 minutes shared; personalized exclusions are private |
| `GET /api/problems/{id}` | Full problem details and smart context | 1 hour shared |
| `GET /api/smart/analyze` | Stateless mastery and recommendations | Anonymous: 60 seconds shared; solved IDs: no-store |
| `GET /api/roadmaps/{topic}` | Personalized topic progression | Anonymous: 5 minutes shared; solved IDs: no-store |
| `GET /api/roadmaps/{topic}/hard-set` | Hard Gauntlet or Boss Mix | Anonymous: 5 minutes shared; solved IDs: no-store |
| `GET /api/drills/pattern-sprint` | Pattern-recognition drill | 60 seconds shared |
| `GET /api/drills/parsons` | Parsons code-ordering drill | 5 minutes shared; answer reveal is no-store |
| `GET /api/daily` | UTC-deterministic problem and same-pattern Hard bonus | 1 hour / 10-minute stale fallback |
| `GET /api/random` | Filtered or paginated catalog problems | Unseeded: no-store; seeded: 5-minute shared cache |
| `GET /data/manifest.json` | Catalog metadata | 5 minutes / 1 hour shared |
| `GET /data/index.json` | Full catalog summaries | 5 minutes / 1 hour shared |
| `GET /data/intelligence-index.json` | Generated IDs, taxonomy, and static intelligence graph | 5 minutes / 1 hour shared |
| `GET /data/roadmaps.json` | Student and professional roadmaps | 5 minutes / 1 hour shared |
| `GET /data/drills/pattern-sprint.json` | Pattern recognition drills | 5 minutes / 1 hour shared |
| `GET /data/drills/parsons.json` | Verified Python Parsons drills | 5 minutes / 1 hour shared |
| `GET /data/problems/{slug}.json` | Complete problem details | 1 day / 1 week shared |

Compatibility aliases are also available:

- `/api/health`
- `/api/daily`
- `/api/random`
- `/health`
- `/daily`
- `/random`

## `GET /health`

Checks whether the catalog is available and returns the manifest summary.

### Success response

```json
{
  "ok": true,
  "meta": { "version": "1.0.0", "count": 3907, "generated_ms": 0.4 },
  "data": {
    "status": "ok",
    "dataset_loaded": true,
    "dataset_version": 2,
    "total_problems": 3907,
    "integrity": {
      "total_problems": 3907,
      "index_count_matches": true,
      "unique_ids": true,
      "unique_slugs": true,
      "smart_context_complete": true
    }
  }
}
```

| Field | Type | Description |
|---|---|---|
| `status` | `string` | `ok` when the catalog loads successfully |
| `meta.version` | `string` | API contract version |
| `data.dataset_version` | `integer` | Source catalog manifest version |
| `data.total_problems` | `integer` | Number of indexed catalog problems |
| `data.integrity` | `object` | Full-count, unique-ID/slug, and graph checks |

### Status codes

- `200 OK`
- `405 Method Not Allowed`
- `503 Service Unavailable` if the generated index is unavailable or invalid

## `GET /daily`

Returns the catalog problem assigned to the current UTC date and a Hard bonus
from the same primary pattern. The same UTC date always returns the same pair.

### Query parameters

None.

### Success response

```json
{
  "ok": true,
  "meta": { "version": "1.0.0", "count": 2, "generated_ms": 0.2 },
  "data": {
    "date": "2026-12-18",
    "problem": {
      "id": 1231,
      "slug": "find-the-maximum-factor-score-of-array",
      "title": "Find the Maximum Factor Score of Array",
      "difficulty": "Medium",
      "primary_pattern": "math-geometry",
      "difficulty_score": 6,
      "estimated_minutes": 35
    },
    "hard_bonus": {
      "id": 1185,
      "slug": "find-the-count-of-good-integers",
      "title": "Find the Count of Good Integers",
      "difficulty": "Hard",
      "primary_pattern": "math-geometry",
      "difficulty_score": 9,
      "estimated_minutes": 55
    }
  }
}
```

| Field | Type | Description |
|---|---|---|
| `date` | `string` | UTC date in `YYYY-MM-DD` format |
| `data.problem` | `object` | Daily problem summary |
| `data.hard_bonus` | `object \| null` | Same-pattern Hard problem, if available |

### Status codes

- `200 OK`
- `503 Service Unavailable` if the generated index is unavailable or invalid
- `405 Method Not Allowed`

```json
{
  "ok": false,
  "meta": { "version": "1.0.0", "count": 0, "generated_ms": 0.1 },
  "data": null,
  "error": {
    "code": "DATASET_UNAVAILABLE",
    "message": "The generated intelligence index is unavailable."
  }
}
```

## `GET /random`

Returns random catalog entries or deterministic pages.

### Query parameters

| Parameter | Type | Default | Contract |
|---|---|---|---|
| `count` | integer | `10` | Integer from `1` through `50` |
| `audience` | `student`, `professional`, `pro` | No audience filter | `pro` aliases `professional` |
| `pattern` | string | No pattern filter | Must be a supported pattern |
| `difficulty` | `Easy`, `Medium`, `Hard` | No explicit difficulty | Case-insensitive |
| `exclude` | comma-separated slugs | None | Maximum 100 valid lowercase slugs |
| `seed` | string | None | Maximum 64 characters with no whitespace |
| `offset` | integer | `0` | Non-negative integer; requires `seed` |

Without an explicit `difficulty`, `audience=student` includes Easy and Medium
problems, while `audience=professional` or `audience=pro` includes Medium and
Hard problems. An explicit difficulty overrides the audience defaults.

### Supported patterns

- `arrays-hashing`
- `two-pointers`
- `sliding-window`
- `stack`
- `binary-search`
- `linked-list`
- `trees`
- `tries`
- `heap-priority-queue`
- `backtracking`
- `graphs`
- `dynamic-programming`
- `greedy`
- `intervals`
- `math-geometry`
- `bit-manipulation`

### Success response

```json
{
  "ok": true,
  "meta": { "version": "1.0.0", "count": 1, "generated_ms": 0.3 },
  "data": {
    "totalAvailable": 159,
    "remaining": 151,
    "returned": 1,
    "hasMore": true,
    "nextOffset": 8,
    "problems": [
      {
        "id": 1,
        "slug": "example-problem",
        "title": "Example Problem",
        "difficulty": "Medium",
        "pattern": "sliding-window",
        "topics": ["Array", "Sliding Window"],
        "acceptanceRate": 54.25,
        "hasPythonJudge": true,
        "verificationStatus": "python-judge-verified",
        "dataQualityStatus": "needs-review",
        "qualityFlags": ["source-derived-content-review"],
        "detailPath": "/data/problems/example-problem.json"
      }
    ]
  }
}
```

| Field | Type | Description |
|---|---|---|
| `totalAvailable` | `integer` | Matching problems before exclusions |
| `remaining` | `integer` | Matching problems after exclusions |
| `returned` | `integer` | Number of entries returned |
| `hasMore` | `boolean` | Whether more matching entries exist |
| `nextOffset` | `integer \| null` | Offset for the next seeded page |
| `problems` | `CatalogProblem[]` | Selected catalog entries |

### Seeded pagination

Use a stable `seed`, keep the same filters and exclusions, and advance `offset`
with `nextOffset`.

```text
/random?count=8&pattern=graphs&audience=student&exclude=known-slug-1,known-slug-2&seed=topic-session-1&offset=0
```

Pages do not repeat entries for the same seed, pool, exclusions, and offset
sequence. Stop when `hasMore` is `false`. Without a seed, selection is
randomized and `nextOffset` is `null`.

### Validation errors

Invalid filters return `400 Bad Request`:

```json
{
  "ok": false,
  "meta": { "version": "1.0.0", "count": 0, "generated_ms": 0.1 },
  "data": null,
  "error": {
    "code": "INVALID_QUERY",
    "message": "\"count\" must be an integer between 1 and 50."
  }
}
```

## Catalog Problem

Catalog entries are returned from `/data/index.json` and by `/random`. The
legacy file retains source IDs; `/api/*` endpoints use the unique generated IDs
described above.

```json
{
  "id": 1,
  "slug": "array-contains-duplicate",
  "title": "Array Contains Duplicate",
  "difficulty": "Easy",
  "pattern": "arrays-hashing",
  "topics": ["Array", "Hash Table"],
  "acceptanceRate": 63.0984,
  "hasPythonJudge": true,
  "verificationStatus": "python-judge-verified",
  "dataQualityStatus": "needs-review",
  "qualityFlags": [
    "complexity-needs-review",
    "source-derived-content-review"
  ],
  "detailPath": "/data/problems/array-contains-duplicate.json"
}
```

| Field | Type | Description |
|---|---|---|
| `id` | `integer` | Catalog identifier |
| `slug` | `string` | Stable, URL-safe identifier |
| `title` | `string` | Display title |
| `difficulty` | `Easy \| Medium \| Hard` | Difficulty |
| `pattern` | `string` | Supported pattern identifier |
| `topics` | `string[]` | Problem topics |
| `acceptanceRate` | `number \| null` | Acceptance rate if available |
| `hasPythonJudge` | `boolean` | Whether a retained Python judge passed |
| `verificationStatus` | `python-judge-verified \| unverified` | Judge verification status |
| `dataQualityStatus` | `string` | Content quality status |
| `qualityFlags` | `string[]` | Quality warnings |
| `detailPath` | `string` | Relative JSON detail path |

## Problem Details

Problem details are available at:

```text
GET /data/problems/{slug}.json
```

Important fields:

| Field | Type | Description |
|---|---|---|
| `id` | `integer` | Problem identifier |
| `slug` | `string` | Stable slug |
| `title` | `string` | Problem title |
| `difficulty` | `string` | `Easy`, `Medium`, or `Hard` |
| `pattern` | `string` | Classified pattern |
| `topics` | `string[]` | Topics |
| `statementMd` | `string` | Markdown problem statement |
| `constraintsMd` | `string` | Markdown constraints |
| `optimalTimeComplexity` | `string` | Reported time complexity |
| `optimalSpaceComplexity` | `string` | Reported space complexity |
| `hints` | `object[]` | Hint entries |
| `starterCodes` | `object` | Starter code by language |
| `exampleTestCases` | `object[]` | Example test cases |
| `hiddenTestCases` | `object[]` | Hidden test cases |
| `solutions` | `object[]` | Reference solutions |
| `similarSlugs` | `string[]` | Related problem slugs |
| `hasPythonJudge` | `boolean` | Whether a Python judge passed |
| `verificationStatus` | `string` | Judge verification status |
| `dataQualityStatus` | `string` | Content quality status |
| `qualityFlags` | `string[]` | Quality warnings |
| `qualityChecks` | `object` | Structural and quality findings |

## Manifest

Available at `GET /data/manifest.json`.

```json
{
  "version": 2,
  "generatedAt": "2026-12-17T07:51:39.581Z",
  "totalProblems": 3907,
  "totalVerifiedPythonJudges": 27,
  "totalRoadmaps": 2,
  "totalPatternDrills": 3907,
  "totalParsonsDrills": 1,
  "totalUnverifiedProblems": 3880,
  "totalProblemsNeedingReview": 3907,
  "intelligenceIndex": "/data/intelligence-index.json",
  "intelligenceIndexSchemaVersion": 1,
  "totalCatalogTopics": 88,
  "files": {
    "index": "/data/index.json",
    "roadmaps": "/data/roadmaps.json",
    "patternSprint": "/data/drills/pattern-sprint.json",
    "parsons": "/data/drills/parsons.json"
  }
}
```

## Roadmaps

Available at `GET /data/roadmaps.json`.

Each roadmap contains:

```json
{
  "id": "student-foundations",
  "title": "DSA Foundations",
  "audience": "student",
  "description": "Build core DSA skills through a progressive, easy-to-hard path.",
  "modules": []
}
```

Each module contains:

- `id`
- `title`
- `pattern`
- `order`
- `recommendedDifficultyOrder`
- `practiceFocus`
- `batchSize`
- `totalProblemCount`
- `hasMoreProblems`
- `conceptCardMd`
- `keyTemplatesMd`
- `problemSlugs`

To retrieve another batch for a module:

```text
/random?count=8&pattern={pattern}&audience={audience}&exclude={problemSlugs}&seed={sessionSeed}&offset=0
```

Keep the same seed and exclude list for later pages.

## Pattern Drills

Available at `GET /data/drills/pattern-sprint.json`.

Each drill contains:

- `id`
- `problemSlug`
- `title`
- `difficulty`
- `topics`
- `statementMd`
- `hasPythonJudge`
- `verificationStatus`
- `dataQualityStatus`
- `qualityFlags`
- `promptSummaryMd`
- `constraintsMd`
- `options`
- `correctPattern`
- `correctTimeComplexity`
- `correctSpaceComplexity`
- `explanation`

## Parsons Drills

Available at `GET /data/drills/parsons.json`.

Each drill contains:

- `id`
- `problemSlug`
- `title`
- `difficulty`
- `pattern`
- `language`
- `promptSummaryMd`
- `blocks`
- `correctOrder`

Example block:

```json
{
  "id": "b1",
  "code": "def contains_duplicates(nums):\n    seen = set()",
  "indentLevel": 0
}
```

## Error Contract

Dynamic endpoints return JSON errors using:

```json
{
  "ok": false,
  "meta": { "version": "1.0.0", "count": 0, "generated_ms": 0.1 },
  "data": null,
  "error": { "code": "INVALID_QUERY", "message": "Error message" }
}
```

Unsupported methods return `405`:

```json
{
  "ok": false,
  "meta": { "version": "1.0.0", "count": 0, "generated_ms": 0.1 },
  "data": null,
  "error": { "code": "METHOD_NOT_ALLOWED", "message": "Only GET requests are supported." }
}
```

The local static server returns `404 Not Found` with the plain-text body
`Not found` for missing files.

## Quality Semantics

Judge verification and content quality are separate guarantees:

- `python-judge-verified` means a Python reference passed retained test cases.
- `unverified` means no verified Python judge is available.
- `dataQualityStatus` describes source and structural review status.
- `qualityFlags` identifies known quality concerns.
- `qualityChecks` reports structural presence and formatting checks.
- Structural checks do not guarantee statement or solution correctness.
- Source-derived content can require human review.
