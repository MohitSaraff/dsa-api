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
