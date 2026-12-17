# Learn — An intelligent, source-grounded study workspace

> **Edvinci AI Hackathon 2026 | AI for Learning**
> Turn your own notes into a structured course, learn with a source-linked tutor, prove your understanding, and practise what you still find difficult.

Learn is a learning orchestration system, not simply a chat interface connected to a large language model. It combines deterministic course control, source retrieval, context-aware teaching, structured learner memory, response verification and rubric-based assessment in a single workspace. The model generates explanations; application logic governs what should be taught, what evidence should be used, how progress changes and how results are checked.

**[Watch the narrated product demo (~100 seconds)](demo/Learn-demo.mp4)** · [Implementation status](docs/FEATURE-STATUS.md) · [RAG evaluation harness](eval/rag/README.md) · [Development history](https://github.com/ANIRUDH09012006/ai_tutor/commits/intelligence-upgrade/) · [Deployment instructions](#10-deployment-on-render)

The repository contains the runnable application and the demo recording. The recorded demo predates the final assessment additions; see the live Practice & weak topics workflow for those features. A public Render URL should be supplied in the hackathon submission after successful end-to-end verification; this document does not invent a deployment URL.

## 1. Problem and motivation

Students often have dozens of lecture PDFs, fragmented notes and difficult technical concepts but no structured way to move from reading to understanding. A generic AI chat can summarize material, yet may lose the current lesson, misunderstand a short command, skip equations or cite something that is not in the supplied notes. Reading an explanation also does not prove that a student can apply it.

| Learning problem | Learn's solution |
|---|---|
| Scattered and unstructured course material | Automatic source-linked roadmap from uploaded or pasted material |
| Summaries omit mechanisms, assumptions or derivations | Deep teaching instructions with source-order coverage and a second-pass review |
| Short commands such as `next` are ambiguous to a model | Deterministic intent recognition and explicit course state |
| Student loses the place while asking a question | Independent Main Tutor and Explore Deeper conversations |
| Difficult to verify an explanation | Exact source quotations, page metadata and synchronized original documents |
| Adding new notes disrupts the study sequence | Incremental planning, duplicate detection and stable page identifiers |
| Recall questions reward memorization | Causal, counterfactual, own-words and error-diagnosis questions |
| Students do not know what they misunderstand | Free-text assessment, per-criterion feedback and weak-topic practice |
| AI outages interrupt learning | Lexical fallback, validation and repair, optional provider fallback, preserved learning position |
| Long answers and repetitive typing create friction | Continuous voice dictation, answer-start scrolling, formatted math and resizable workspace |

**Who returns to Learn?** A student preparing for an exam can upload each lecture as it arrives, work through the roadmap, revisit difficult ideas in the side tutor, answer conceptual questions, and return to a prioritized weak-topic list. The value accumulates with the student's learning history instead of resetting at every chat.

## 2. Mandatory feature traceability

| Hackathon requirement | Implementation | Where to demonstrate |
|---|---|---|
| Upload or paste PDF/plain text and process into visible topics | PDF/image extraction, TXT/Markdown import, pasted notes, automatic incremental roadmap | Materials → Study plan |
| Questions testing understanding rather than recall | Four reasoning styles, source-linked criteria, no answer revealed before submission | Practice & weak topics → Generate question |
| Mark free-text answers with score, correct/missing ideas and quotation/page reference | Three server-held rubric criteria, bounded scoring and exact quote validation | Practice → Mark my answer |
| Updating weak-topic view and targeted practice | Recent assessment averages, weak-topic ranking and lowest-score selection | Practice & weak topics → Practise my weak topics |
| Honest response outside uploaded material | Grounded mode, evidence validation and explicit Beyond my material option | Explore Deeper → From my material |
| At least two languages for questions and feedback | Independent English/Hindi assessment selector; tutor language setting | Practice language selector / notebook toolbar |

All six have corresponding code paths. This is implementation traceability, not a claim that all six have passed live hosted tests. In particular, the current chat loop can turn an explicit model `unsupported` response into a generic validation error after unsuccessful repair; an improved dedicated abstention path remains desirable.

## 3. Product walkthrough

1. **Create a notebook.** Give a subject and learning goal; keep each course's materials, chats and progress separate.
2. **Add study material.** Upload a PDF, text file, Markdown or image, or paste notes directly. Local mode additionally supports DOCX and public HTTPS web pages.
3. **Inspect the roadmap.** Topics are generated automatically and linked to source document/page anchors. New uploads extend the existing plan.
4. **Start studying.** Type `Start` in Main Tutor. The application selects the unfinished page and requests a detailed lesson.
5. **Read alongside the original source.** Open the PDF panel, check the quotation and navigate to the cited page.
6. **Resolve doubts independently.** Ask why an equation uses a particular exponent in Explore Deeper, then ask a short follow-up. The main course position stays unchanged.
7. **Confirm or re-explain.** Choose Yes or No, explain again; alternatively type `Next` or `Explain again`.
8. **Test understanding.** Open Practice & weak topics, choose a topic and language, generate a question, enter a free-text answer and receive scored feedback.
9. **Target weaknesses.** Practise the lowest-scoring topic and observe the updated recent average. Upload later lectures without resetting earlier work.

### Workspace features

- Searchable notebook library, per-notebook progress, direct deletion with confirmation and independent browser-persisted conversations.
- Compact top toolbar with study plan, materials, practice, progress, language, theme, PDF, notes/chat and fullscreen controls.
- Three-panel workspace: Main Tutor, original source viewer and Explore Deeper; adjustable horizontal and vertical dividers with saved dimensions.
- Two source scopes in side chat: **From my material** for grounded exploration and **Beyond my material** for explicitly external general knowledge.
- English/Hindi tutor output, browser-supported voice dictation in both composers, editable transcription and manual send.
- Rich structured responses with headings, lists, bold concepts, code and supported LaTeX/MathML rendering; new answers scroll to their beginning.
- Light/high-contrast dark themes, responsive layout, keyboard controls and reduced-motion styles.

## 4. System architecture

```mermaid
flowchart TD
    A[Typed message or browser speech transcription] --> B[Intent recognition]
    B --> C{Task type}
    C -->|Start / Next / Re-explain| D[Deterministic course state]
    C -->|Question / Follow-up| E[Contextual query expansion]
    C -->|Practice / Mark| F[Assessment service]
    D --> G[Direct current-page evidence]
    E --> H[Hybrid retrieval: BM25 + embeddings + RRF]
    G --> I[Task-specific prompt and learning memory]
    H --> I
    I --> J[Configured language model]
    J --> K{Schema and source validation}
    K -->|Valid| L[Structured response and source display]
    K -->|Invalid / review| M[Targeted AI repair]
    M --> K
    M -->|Failed| N[Optional configured provider fallback or error]
    N --> K
    F --> O[Source-linked question and server-held rubric]
    O --> P[Free-text learner answer]
    P --> Q[Criterion-level evaluation and bounded score]
    Q --> R[Topic history and weak-topic ranking]
    L --> S[Browser notebook state and progress]
    R --> S
```

The diagram is a logical view; retry loops are bounded in the implementation. Assessment is a separate API and currently uses Gemini directly. Ordinary chat supports optional alternative providers.

### 4.1 Runtime and technology stack

| Layer | Technology / implementation |
|---|---|
| Frontend | Buildless HTML, CSS, ES modules and browser DOM APIs in `dist/` |
| Backend | Node.js HTTP server, asynchronous file APIs and native fetch |
| Material ingestion | Gemini multimodal extraction; direct text import; local Python DOCX extraction; local HTTPS website import |
| Retrieval | Structure-aware overlapping spans, BM25, embeddings, cosine similarity, Reciprocal Rank Fusion |
| Generation | Structured model replies, task-specific prompts, model review and bounded provider attempts |
| Assessment | Source-linked question generation, server-held rubrics, criterion-level AI marking and deterministic score calculation |
| PDF viewer | Optional PDF.js runtime, lazy canvas rendering, native browser fallback |
| Speech | Browser speech-recognition API, continuous dictation and editable transcript |
| Math rendering | Local Markdown-like and supported LaTeX-to-MathML renderer |
| State | Browser localStorage and server filesystem; session-scoped storage for public demo |
| Deployment | Render Node web service, environment variables, health endpoint |

The `src/` TypeScript/Next.js/worker scaffold is retained from early development. The submitted runtime is the buildless Node application served by `server.mjs`, not an unfinished Next.js application. Do not use `next build` to deploy this runtime.

## 5. AI engineering: how intelligence is organized

### 5.1 Material ingestion and source preservation

Uploaded PDF/image bytes are checked against supported file signatures and size limits. The extraction prompt asks the model to transcribe readable text, equations, table cells, code, handwriting and meaningful diagram labels while preserving page boundaries. Extraction responses are parsed and validated; long/truncated extraction is rejected rather than treated as complete. Original visual bytes are stored for viewing and lesson context. Text and Markdown are ingested directly. The public deployment accepts PDF, supported images, TXT, Markdown and pasted text; DOCX and URL imports are restricted to local mode.

```mermaid
flowchart LR
    A[File or pasted text] --> B[Type and size validation]
    B --> C[Extract page text and metadata]
    C --> D[Store source and original visuals]
    D --> E[Exact-span passages]
    E --> F[Plan generation / retrieval]
    D --> G[Original document viewer]
```

Source identity is retained as material ID, page number, label, chunk index and original character span. This is what lets retrieval and the viewer refer back to the same educational material. AI extraction is not guaranteed to transcribe every visual element accurately.

### 5.2 Incremental planning without resetting progress

Planning is a separate operation from chat. The client supplies newly uploaded material IDs, previously planned IDs, existing topics and completed source labels. The backend computes fingerprints for byte-identical visual files or identical extracted text, removes exact duplicates, and requests only the new roadmap segment. Each generated topic must reference an existing source passage ID. The client appends validated topics and reconciles progress using stable `materialId:page` keys.

The model is instructed to avoid redundant topics and prioritize new concepts or extensions in overlapping material. This is **probabilistic overlap handling**, not guaranteed semantic deduplication. Exact duplicate detection is deterministic. Existing chats, assessment history, completed/skipped pages and the first unfinished page are preserved.

### 5.3 Deterministic intent recognition and navigation

Unlike a raw chatbot, Learn recognizes common application commands before requesting an AI explanation. Normalization and anchored patterns map input to explicit task types. The same logic processes typed and transcribed input.

| Input | Application behavior |
|---|---|
| `Start`, `Begin`, `Continue` | Teach the current unfinished page |
| `Next`, `Explain next`, `Start next`, `Explain next topic` | Advance only when the current page has a recorded successful lesson |
| `Explain again`, `I didn't understand` | Keep the current page and record a difficulty signal |
| `Explain page 7` | Resolve a specific page when the document can be identified; do not advance course state |
| `Derive this`, `Give an example` | Route to mathematical or worked-example instructions |
| `Ask me questions`, `What have we covered?` | Route to assessment-style or revision instructions in chat |
| Ambiguous or longer request | Treat as contextual question, not an automatic navigation command |

Buttons and supported typed commands use the same navigation pathway. A failed generation on a new page does not make subsequent Next skip that untaught page. Progress changes are application decisions, not arbitrary model output. Self-reported comprehension is kept distinct from assessed mastery. Current progression is page-by-page; a topic may span multiple pages.

### 5.4 Hybrid RAG (Retrieval-Augmented Generation)

Ordinary questions use retrieval rather than attaching all notebook text indiscriminately.

1. **Structure-aware chunking:** approximately 1,800-character chunks with approximately 220-character overlap, preferring paragraph, newline and sentence boundaries where available. Exact source spans are retained.
2. **Lexical ranking:** BM25 with term-frequency saturation and document-length normalization; rare technical terms and symbols remain useful.
3. **Semantic candidate retrieval:** Gemini embeddings for the query and a bounded passage pool (default up to 48 candidates, configurable in code). Larger notebooks use high lexical ranks plus distributed samples.
4. **Cosine similarity:** compare query and passage vectors.
5. **Reciprocal Rank Fusion (RRF):** combine lexical and semantic rank positions rather than mixing incompatible raw scores.
6. **Evidence selection:** bounded result count, per-page diversity limit and adjacent same-page context when room remains.
7. **Embedding cache and graceful degradation:** bounded in-memory cache; lexical ranking remains available when embeddings are disabled or fail.

The implemented fusion uses rank constant 30 and semantic weight 1.2: lexical contribution `1/(30 + lexicalRank)` for positive lexical matches, plus semantic contribution `1.2/(30 + semanticRank)` where available. Ranks are zero-based in code. This is a practical bounded hybrid retrieval design, not exhaustive vector search, learned cross-encoder reranking or full semantic-boundary chunking.

### 5.5 Direct-page teaching

Start, Next and Re-explain already have a known source page. For these commands, the backend bypasses unnecessary hybrid retrieval and provides the validated current page directly. When original visual bytes are available, the Gemini lesson request can also include them with an instruction to teach the selected page only. The model cannot independently mutate the page pointer. This reduces search ambiguity and avoids unnecessary embedding work; a long original PDF may still consume model context.

### 5.6 Context-aware follow-ups and learning memory

A short question such as “Why 3?” is difficult to retrieve in isolation. The application combines the original query with recent conversational context and current topic; compound questions can contribute additional retrieval queries. The original user text remains available to the model.

| Memory | Current implementation |
|---|---|
| Short-term conversation | Last 12 turns with bounded text per turn, separately scoped by chat/mode |
| Historical relevance | Up to six earlier turns selected by word overlap from bounded notebook history |
| Source/course memory | Topic titles, source anchors, current topic and studied-source labels |
| Progress | Completed/skipped pages, next unfinished page |
| Difficulty | Per-page re-explanation counts and self-reported confirmation |
| Assessment memory | Topic-linked attempts, recent scores, rubric feedback and evidence |

Memory is explicitly structured and bounded rather than relying solely on model context. It is a lightweight learner model, not a vectorized lifelong memory or a complete educational knowledge graph. Recent assessment history is used by the practice feature; it is not automatically a full cognitive diagnosis supplied to every tutor call.

### 5.7 Specialized teaching and response construction

Deep teaching is the default. The system distinguishes lessons, explanations, worked examples, mathematical reasoning, revision, conversation and assessment-style queries. Its instructions encourage the model to build a coverage checklist, explain concepts in source order, connect prerequisites, define symbols and units, derive equations step by step, discuss assumptions and limits, and use examples or transfer questions where helpful. Direct questions should be answered directly rather than restarted as lectures.

Source-supported material is returned in the answer field; supplementary background can be labeled **Added explanation**. The runtime expects a structured reply with `kind`, `answer`, `quote` and optionally `addedExplanation`. In the independent Beyond my material mode, general knowledge is allowed and is not presented as a notebook quotation.

### 5.8 Verification, repair and error handling

```mermaid
flowchart TD
    A[Model draft] --> B[Check structured response]
    B --> C[Check expected lesson type and source quotation]
    C --> D{Usable?}
    D -->|Yes| E[Optional routine AI review]
    D -->|No| F[Targeted repair request]
    E --> G[Validate replacement]
    F --> G
    G -->|Usable draft or repair| H[Render with evidence]
    G -->|No usable result| I[Try next configured provider or return error]
```

Deterministic checks require an expected response shape, non-empty answer and a valid source quotation for grounded replies. Lessons must cite their selected page; an image-only lesson can use original visual evidence when available. A bounded AI review pass checks coverage, math, missed subquestions and evidence. A valid initial draft can survive a failed optional review. Exact quote matching checks that cited text exists; it does not prove that every generated claim follows from it.

The system has explicit unsupported-answer instructions, but the current provider acceptance loop rejects `unsupported` replies and may return a generic error when no repair succeeds. This is a known limitation, not proof of perfect abstention. Other errors (quota, network, malformed replies) are surfaced without fabricating an answer. Student messages and source text are designated as data, not system instructions; this is a prompt-level defense rather than a guarantee against prompt injection.

### 5.9 Model/provider abstraction

Gemini is the default and performs document extraction, planning, embedding retrieval and assessment. Chat has a configurable provider adapter layer for Gemini, OpenAI, Claude, xAI Grok, Groq and DeepSeek. With explicit opt-in and valid credentials/model IDs, the handler can try up to four configured providers in order. Alternative chat providers use extracted text rather than original PDF/image bytes, and visual-only lessons require Gemini. They are not drop-in replacements for the entire multimodal pipeline.

Alternative providers are off by default to avoid unexpected costs and external document sharing. Live compatibility with every adapter has not been verified. Model availability depends on the configured API project; use a model you have actually enabled.

## 6. Assessment and adaptive practice

### 6.1 Understanding-oriented question design

The assessment engine is separate from tutor chat. It chooses a source page tied to a roadmap topic and asks for one free-text reasoning question plus three distinct grading criteria and an exact supporting source quote. It validates the structure and verifies the quote against that source. The server retains the criteria and source snapshot under an opaque question ID; the answer/rubric is not shown before submission.

| Question type | Cognitive skill | Illustrative example |
|---|---|---|
| Why | Causal reasoning | Why does an increase in thermal resistance reduce heat transfer under the same temperature difference? |
| What-if | Prediction and transfer | If the area doubles while other parameters are fixed, how does the result change and why? |
| Own words | Conceptual explanation | Explain the mechanism without repeating the textbook definition. |
| Spot the mistake | Critical analysis | A learner confuses heat transfer rate and heat flux. Identify and correct the mistake. |

Examples illustrate the style; actual questions are generated from the selected notebook source. Types rotate by the topic's completed assessment count, with recent questions passed to discourage repetition. A question can be generated and marked in English or Hindi, while the exact source quotation retains its original language.

### 6.2 Free-text marking and deterministic scores

The model evaluates the student's answer against the three server-held criteria, accepting equivalent reasoning rather than exact word matching. Each criterion receives 0 (missing/incorrect), 1 (partially correct) or 2 (complete/accurate) and a textual justification. Application code checks the allowable points and computes the final score:

$$
S = \operatorname{round}\left(100\frac{p_1+p_2+p_3}{6}\right),\quad p_i\in\{0,1,2\}
$$

For example, points `[2,1,0]` produce 50/100. The feedback shows what was right, what was missing, criterion-level points and explanations, and a verified source quote with page label. The source viewer can open the original visual page when available. A marked question ticket is consumed; duplicate submissions are guarded. Failed marking leaves the draft available for retry. Question tickets expire after one hour or server restart.

### 6.3 Weak-topic feedback loop

```mermaid
flowchart LR
    A[Choose topic] --> B[Reasoning question]
    B --> C[Free-text answer]
    C --> D[Rubric marking]
    D --> E[Store scored attempt]
    E --> F[Last-three average]
    F --> G[Weak-topic view]
    G --> H[Practise lowest-scoring weak topic]
    H --> B
```

- Unassessed: no scored answers; do not treat absence of evidence as weakness.
- Weak: average of up to the last three assessments below 70%.
- Demonstrated mastery: at least three attempts and last-three average at least 80%.
- Practice completion: up to three counted attempts per roadmap topic.
- Overall progress combines theory and practice with equal weight. Confirming a page does not itself award assessment mastery.

These thresholds are transparent prototype heuristics, not scientifically calibrated measures of learning or exam performance. AI marking is probabilistic, and the source quote verifies provenance rather than independently certifying every rubric judgment.

## 7. Interaction engineering

**PDF synchronization:** page metadata connects course state, source references and viewer navigation. The PDF.js viewer renders nearby pages lazily, limits retained canvases and supports a native fallback. Inspecting a source page does not move the main study pointer.

**Voice input:** the browser handles continuous speech recognition with restart on normal session termination when supported, bounded failure retries, an active microphone indicator and editable text. A second click stops dictation; sending is explicit. Speech recognition may depend on a browser/cloud speech service and microphone permission; it is not guaranteed offline.

**Reading experience:** separate scroll containers, automatic scroll to the beginning of a newly generated response, resizable panels, 17px body text, structured headings and local math rendering. Fullscreen retains essential course controls.

**Diagnostics:** course progress exposes the last tutor request's detected intent, direct/hybrid/general retrieval strategy, selected source labels, provider/model, attempts, status, elapsed time, validation and token counts when supplied. Understanding confirmations and re-explanation counts are shown separately. The display reports actual request metadata, not an invented quality score.

## 8. Engineering structure and API

| File | Responsibility |
|---|---|
| `server.mjs` | HTTP routing, static assets, PDF.js assets, health check |
| `deployment.mjs` | Hosted-origin validation, guest sessions, session-scoped storage IDs, rate/concurrency limits |
| `materials.mjs` | Upload validation, source extraction, metadata, stored visuals and deletion |
| `plan.mjs` | Incremental roadmap generation, exact duplicate detection, source-anchor validation |
| `retrieval.mjs` | Chunking, BM25, embedding cache, cosine similarity and rank fusion |
| `gemini-chat.mjs` | Context construction, direct/hybrid routing, generation, review and evidence response |
| `tutor-intelligence.mjs` | Teaching profiles, model selection, formatting instructions and deterministic validation |
| `ai-providers.mjs` | Optional alternative chat-provider adapters |
| `assessment.mjs` | Source-based questions, rubric tickets, grading and score validation |
| `dist/app.js` | Notebook UI, orchestration, material workflows, tutor and assessment interactions |
| `dist/learn-intent.mjs` | Intent classification, navigation decisions, history and learning signals |
| `dist/learn-progress.mjs` | Stable page identities, incremental plans and progress reconciliation |
| `dist/learn-assessment.mjs` | Topic statistics, assessment history, weak-topic ranking and mastery |
| `dist/learn-ui.mjs` | Dictation and workspace helpers |
| `dist/learn-pdf.mjs` | PDF rendering and page synchronization |
| `tutor-render.mjs` | Structured educational text and math renderer |
| `dist/index.html`, `dist/learn.css` | Product layout and visual design |
| `tests/unit/` | Unit tests for retrieval, progress, rendering, workspace and assessment |
| `render.yaml` | Render deployment blueprint |

| Endpoint | Purpose |
|---|---|
| `GET /health` | Deployment liveness check (not an AI readiness test) |
| `POST /api/chat` | Main Tutor and Explore Deeper |
| `POST /api/plan` | Generate or incrementally extend roadmap |
| `POST /api/assessment` | Generate question or mark free-text answer |
| `GET /api/notebooks/:id/materials` | List material or read selected material |
| `POST /api/notebooks/:id/materials` | Ingest file, pasted notes or supported source |
| `DELETE /api/notebooks/:id/materials` | Remove selected material |
| `GET /api/notebooks/:id/visual/:materialId` | Retrieve original visual |
| `DELETE /api/notebooks/:id` | Delete notebook materials |

## 9. Running locally

Requirements: Node.js 22 (22.16.0 used in the deployment configuration), npm, a working API project/key with an enabled Gemini generation model, and a modern browser. Python is optional for local DOCX import.

```bash
git clone https://github.com/ANIRUDH09012006/ai_tutor.git
cd ai_tutor
npm install
```

Copy `.env.example` to `.env.local` (`cp .env.example .env.local` on macOS/Linux, `Copy-Item .env.example .env.local` in PowerShell), then configure:

```dotenv
GEMINI_API_KEY=your_private_api_key
GEMINI_TEXT_MODEL=your_enabled_model_id
GEMINI_EMBEDDING_MODEL=gemini-embedding-001
GEMINI_VERIFY_MODE=balanced
```

Never commit a real API key or `.env.local`. The repository's default model is a configurable identifier, not a guarantee that it is available to every account.

```bash
node server.mjs
```

Open <http://127.0.0.1:4173/>. Alternatively use `npm run dev` (`npm.cmd run dev` if Windows PowerShell blocks npm scripts). If port 4173 is occupied, stop the old process or set a different `PORT`. The interface can open without credentials, but PDF/image extraction, planning, assessment and AI teaching require working API access.

### Configuration reference

| Environment variable | Purpose |
|---|---|
| `GEMINI_API_KEY`, `GEMINI_TEXT_MODEL` | Required for live default AI pipeline |
| `GEMINI_DEEP_MODEL`, `GEMINI_LESSON_MODEL` | Optional chat model overrides |
| `GEMINI_PLAN_MODEL`, `GEMINI_EXTRACTION_MODEL`, `GEMINI_ASSESSMENT_MODEL` | Optional task-specific models |
| `GEMINI_VERIFY_MODEL` | Optional reviewer model |
| `GEMINI_VERIFY_MODE=off` | Disable routine review; invalid response repair remains possible |
| `GEMINI_EMBEDDING_MODEL=off` | Use lexical retrieval without embedding requests |
| `AI_ALLOW_EXTERNAL_FALLBACK=yes` | Opt into alternative chat providers and external text sharing |
| `AI_PRIMARY_PROVIDER` | Select configured first provider |
| `OPENAI_*`, `ANTHROPIC_*`, `XAI_*`, `GROQ_*`, `DEEPSEEK_*` | Optional `API_KEY` and `MODEL` pairs |
| `PORT`, `PUBLIC_ORIGIN`, `LEARN_DATA_DIR` | Network and storage configuration (set in process environment for hosted mode) |

## 10. Deployment on Render

The final application includes a Render-compatible Node server and blueprint. Deploy the **main** branch, which includes the integrated project and final assessment features.

| Render setting | Value |
|---|---|
| Service | Web Service / Node |
| Branch | `main` |
| Build command | `npm install` |
| Start command | `node server.mjs` |
| Health check | `/health` |
| Node version | `22.16.0` |
| Environment variables | `GEMINI_API_KEY`, working `GEMINI_TEXT_MODEL` |

Render supplies `PORT` and `RENDER_EXTERNAL_URL`; hosted mode binds to `0.0.0.0`. For a custom domain, set `PUBLIC_ORIGIN` to its exact HTTPS origin (no trailing slash). Keep credentials in Render environment settings. Do not publish static files alone because ingestion, planning, retrieval and assessment need the Node backend.

### Public demo safeguards and limits

The hosted demo validates the expected origin, creates anonymous browser sessions using random secure HttpOnly cookies, and namespaces material storage using a hash of the session and notebook ID. It limits non-GET API requests to 60/session/hour and 300 globally/hour, with five concurrent mutation requests across sessions. Session/ticket maps are bounded. File upload types, signatures and sizes are validated. Website import is disabled in hosted mode to reduce server-side network-fetch risk; DOCX import is also disabled there. Local mode retains its original import options.

This is a hackathon demo, not a production authentication or multi-tenant security guarantee. Free Render storage is ephemeral and server restarts invalidate in-memory sessions and question tickets. Browser-local metadata can outlive server materials; users may need to re-upload. No cloud backup, durable accounts, automatic storage reclamation, enterprise security audit or comprehensive abuse protection is claimed. Do not upload confidential material. Uploaded text/visuals are sent to configured AI services; provider fallback is opt-in.

## 11. Testing and judge verification

Run the existing dependency-free Node unit suites (the assessment suite uses Vitest separately):

```bash
node --test tests/unit/formatting.test.mjs tests/unit/intelligence.test.mjs tests/unit/learn-progress.test.mjs tests/unit/learn-ui.test.mjs tests/unit/workspace.test.mjs
npx vitest run tests/unit/assessment.test.mjs
```

These suites cover source-span chunking, lexical ranking, citation validation, course progression, duplicate handling, workspace helpers, bounded assessment scores and weak-topic/mastery calculations. Targeted JavaScript syntax checks and isolated deterministic checks were performed during implementation; a fresh complete test-suite pass and live-provider integration tests are not claimed here.

### End-to-end public URL acceptance checklist

- [ ] Open the submitted public URL in an incognito browser and confirm `/health` responds.
- [ ] Create a notebook; upload a small PDF containing equations or paste a paragraph.
- [ ] Confirm automatic plan generation and visible source-linked topics.
- [ ] Type `Start`, `Next`, and `Explain again`; confirm lesson, viewer and progress behavior.
- [ ] Ask a grounded follow-up, and test an unrelated question in From my material.
- [ ] Generate a reasoning question, answer in free text and verify score, feedback and source quote.
- [ ] Submit a deliberately incomplete answer; confirm weak-topic list and targeted practice update.
- [ ] Switch assessment language to Hindi, then generate and mark another answer.
- [ ] Add a second source and verify the earlier progress/assessment history remains.
- [ ] Verify independent materials from a second browser session and test error messages on API failure.

Troubleshooting: HTTP 429 usually indicates quota or application demo limits; verify the configured API project. A model-not-found error requires checking the enabled model identifier. A source validation error should not be bypassed by inventing citations; retry with a smaller readable source. If the PDF.js package is unavailable, the viewer can fall back to the native browser PDF display. A sleeping free host may require a cold start.

## 12. How Learn addresses the judging rubric

| Criterion | Weight | Evidence provided by this project |
|---|---:|---|
| It works | 30% | Runnable Node frontend/backend, Render blueprint, real AI ingestion/planning/chat/assessment paths; verify the submitted public URL using Section 11 |
| Use of AI | 25% | Multimodal extraction, automatic roadmap generation, hybrid RAG, contextual prompts, review/repair, provider abstraction, conceptual question generation and rubric marking |
| Engineering | 20% | Modular source files, deterministic state transitions, source identity, bounded requests, session-scoped demo storage, test suites, setup guide and development commit history |
| Usefulness | 15% | Students can turn fragmented notes into an ongoing course, isolate doubts, receive feedback and revisit weak concepts rather than rereading everything |
| Demo | 10% | [Narrated ~100-second demo](demo/Learn-demo.mp4), within the three-minute limit as described in the original submission documentation |

These are the supplied judging criteria, not self-awarded points. A successful public end-to-end run is essential for the largest scoring category.

## 13. Build evolution and reproducibility

The development branch preserves the step-by-step engineering history. The final integration was published to main, followed by public deployment and assessment additions. Notable commits:

| Commit | Milestone |
|---|---|
| [`4867754`](https://github.com/ANIRUDH09012006/ai_tutor/commit/4867754) | Deep tutoring, fullscreen progress and incremental plans |
| [`7bf6698`](https://github.com/ANIRUDH09012006/ai_tutor/commit/7bf6698) | Continuous dictation, comprehension controls and PDF synchronization |
| [`378a591`](https://github.com/ANIRUDH09012006/ai_tutor/commit/378a591) | Redesigned library and study desk |
| [`635cf5e`](https://github.com/ANIRUDH09012006/ai_tutor/commit/635cf5e) | Compact toolbar and improved dark mode |
| [`c26019f`](https://github.com/ANIRUDH09012006/ai_tutor/commit/c26019f) | Deterministic routing, memory and configurable provider layer |
| [`db3bac5`](https://github.com/ANIRUDH09012006/ai_tutor/commit/db3bac5) | Start-of-answer scrolling and typography |
| [`4d21801`](https://github.com/ANIRUDH09012006/ai_tutor/commit/4d21801) | Integrated application and submission materials |
| [`7b4ea19`](https://github.com/ANIRUDH09012006/ai_tutor/commit/7b4ea19) | Render-ready hosted demo and session safeguards |
| [`442d08a`](https://github.com/ANIRUDH09012006/ai_tutor/commit/442d08a) | Conceptual assessments, free-text marking, weak-topic practice and pasted notes |

## 14. Limitations and next steps

- Improve unsupported-answer handling to retain an explicit abstention after validation and review.
- Expand semantic intent understanding beyond deterministic supported phrases, without making navigation unpredictable.
- Improve retrieval coverage for very large documents, semantic chunking and optional reranking.
- Add more rigorous evaluation of lesson completeness, extraction quality, rubric validity and grading fairness.
- Implement durable authenticated storage, session renewal and cleanup for a production deployment.
- Extend assessment memory with spaced repetition and validated mastery estimation.
- Verify all configured provider adapters and measure latency, cost, retrieval quality and educational outcomes against a baseline.

Learn does not claim guaranteed factual accuracy, zero hallucinations, exhaustive document coverage, a fully developed knowledge graph, production-grade security or statistically validated improvement in academic performance.

## 15. AI assistance and dependencies

AI is a functional component of the product and was also used during development: ChatGPT/Codex/ChatGPT Work assisted with code implementation, debugging, interface refinement and documentation. The developer directed the design, iterated requirements and integrated the resulting project. Runtime dependencies and development tools are listed in `package.json`; the active frontend uses local browser APIs and the Node runtime, with optional PDF.js. The application's differentiator is its orchestration, evidence and assessment design, rather than ownership or training of an underlying foundation model.

---

**Learn: understand the material, demonstrate understanding, and return to what needs practice.**

