# Decisions

## D-001 — First slice is buildless

The workspace had no app scaffold. A buildless HTML/CSS/JS slice was created first so the user can run and inspect the product shape immediately. It uses local sample mode and makes no claim of backend or live-AI completion. The next slice should establish the specified TypeScript modular monolith.

## D-002 — Main and side chat remain visually separate

The side mode is explicit and its local sample response is labelled as exploration. The main tutor copy says it answers from the active notebook and will abstain when unsupported. The backend must enforce these boundaries; UI labels alone are insufficient.

## D-003 — Primary runtime model provider

Use the Gemini API as the primary provider for the first live implementation. It is the best fit for this product because the official Gemini documentation supports direct PDF/document understanding and structured output, which are central to source extraction, plans, lessons and evidence-shaped responses. Keep the provider behind an adapter so Groq can be used for fast text generation or grading experiments and Ollama can be used for local development later. The app must not silently fall back between providers; the selected provider/model is explicit configuration.

Required environment names for the first provider adapter: `GEMINI_API_KEY`, `GEMINI_TEXT_MODEL`, and `GEMINI_EMBEDDING_MODEL` (if embeddings are implemented by Gemini). The key belongs in the developer's private `.env.local`; never paste it into chat, commit it, or place it in browser code. The exact model IDs and current limits must be verified from the official Gemini documentation during implementation and recorded in the actual README.
