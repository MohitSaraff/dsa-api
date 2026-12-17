# DSA Static JSON API

This project builds a static, GET-only JSON API and learning drills from the
two files in `raw/`. The build validates cases and executes Python references
locally; Python is not run by the deployed API.

```sh
npm run build:data && npm run verify:data
```

The build writes JSON files beneath `public/data/` and quality reports beneath
`reports/`. Review `reports/audit-report.json` and rewrite any flagged
third-party-derived descriptions before a store release. Set up the Vercel
project with this directory as its root and deploy with `npx vercel --prod`.
For local API testing, run `npm run dev`.

The learning endpoints now use the full problem catalog. Pattern sprint includes
all catalog problems; only Parsons drills are limited to problems with verified
Python judges. Student roadmaps prioritize Easy → Medium → Hard problems, while
professional roadmaps prioritize high-yield interview patterns and Medium → Hard
problems.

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
