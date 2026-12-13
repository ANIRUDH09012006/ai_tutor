# Build status — historical initial prototype snapshot

> Historical record: this describes an early development slice, not the current submission. For current architecture and implementation status, read [README](../README.md) and [FEATURE-STATUS](FEATURE-STATUS.md).

Date: 13 December 2026

## Current slice

Implemented a buildless, runnable local prototype at `dist/` with persisted browser state, plus an M0 TypeScript scaffold for the future web/worker application. The prototype demonstrates the product workspace and interaction contract using a labelled local sample mode. The deterministic domain rules and schemas are now in `src/` and have unit tests prepared. Gemini is now the selected primary runtime provider; the key is intentionally not present.

## Verified locally

- `dist/index.html`, `dist/styles.css`, and `dist/app.js` exist and are self-contained.
- Browser state persists through `localStorage` under a namespaced key.
- Pace/language/mode selectors update state.
- Progress updates from checkpoint actions.
- Plan, source, and new-notebook dialogs open and close.
- Main and side composers append separate messages.
- Fullscreen request has a user gesture and an in-app focus fallback.
- `src/domain/progress.ts` contains deterministic checkpoint, progress, mastery, adaptation and review rules.
- `src/contracts/notebook.ts` contains strict notebook and checkpoint request schemas.
- `package.json` and `tsconfig.json` define the Next.js/worker build contract.
- `server.mjs` provides a dependency-free Node local server so the prototype can run with `npm run dev` while package installation is unavailable.
- Gemini provider adapter, runtime configuration, evidence envelope and planning/lesson/grading prompt builders are present under `src/server/ai`.

## Not yet implemented

The prototype does not yet contain the Node/Postgres/object-storage backend, real PDF/OCR/handwriting/URL ingestion, retrieval, validated question generation/grading endpoints, speech transcription, authentication, durable server progress, deletion pipeline, or deployment. The provider adapter is implemented but has not been exercised because no Gemini key is configured. Dependencies have not been installed in this workspace, so TypeScript/Vitest/Next execution is pending. The dependency-free Node prototype server is runnable. It must not be presented as a completed hackathon submission.

## Next bounded slice

Install the committed dependencies, run typecheck and the deterministic unit tests, then add Drizzle migrations, a real guest session, and notebook CRUD APIs. Keep the current `dist/` prototype intact as the UI reference or migrate its interactions into the chosen app framework with an ADR.
