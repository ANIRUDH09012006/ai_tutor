# Current feature status

This document supersedes the initial prototype status matrix. See [README](../README.md) for architecture, setup, limitations and a judge verification checklist. Status means a code path exists, not that a hosted integration test passed.

| Capability | Current status | Evidence / limitation |
|---|---|---|
| Notebook library, persistence, deletion | Implemented | dist/app.js; filesystem deletion; browser-local state |
| PDF/image/text and pasted material | Implemented | materials.mjs; local DOCX and web import restricted in hosted mode |
| Automatic/incremental roadmap | Implemented | plan.mjs, learn-progress.mjs; exact duplicate detection and probabilistic overlap handling |
| Deep teaching and source continuity | Implemented | gemini-chat.mjs, tutor-intelligence.mjs; coverage not guaranteed |
| Deterministic command routing | Implemented | learn-intent.mjs; supported phrases rather than full semantic classification |
| Hybrid RAG and direct-page lessons | Implemented | retrieval.mjs, gemini-chat.mjs; bounded semantic candidates |
| RAG evaluation harness | Implemented | eval/rag; offline metrics and synthetic smoke fixture tested; live Gemini embedding and answer evaluation still pending |
| Main/side tutors and source scope | Implemented | separate conversations; source-grounded and explicitly external modes |
| Unsupported-answer handling | Partial | grounded prompt and checks; unsupported replies can become generic validation errors |
| Free-text reasoning questions and marking | Implemented | assessment.mjs; provider integration not verified here |
| Weak-topic practice and mastery | Implemented | learn-assessment.mjs; heuristic thresholds, browser-local history |
| Bilingual tutor and assessments | Implemented | English/Hindi settings; live Hindi evaluation pending |
| Voice dictation | Implemented | learn-ui.mjs; browser/service/permission dependent |
| PDF viewing and rich mathematics | Implemented | learn-pdf.mjs and tutor-render.mjs; extraction/rendering limits |
| Resizable UI, themes, fullscreen and scroll | Implemented | dist/app.js, dist/learn.css |
| Response review, optional fallback, diagnostics | Implemented | gemini-chat.mjs and ai-providers.mjs; alternative adapters unverified live |
| Render deployment | Configured | render.yaml, deployment.mjs; public URL and live end-to-end run not verified here |
| Production authentication/durable database | Not implemented | anonymous in-memory sessions and ephemeral demo storage |

