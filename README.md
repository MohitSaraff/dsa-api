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

## Static data

The generated files are plain JSON under `/data/`; no application routes or
endpoint behavior are changed. The build creates the full question catalog,
per-topic and per-difficulty files, a deterministic drill catalog, and
prerequisite-aware learning-plan data.
