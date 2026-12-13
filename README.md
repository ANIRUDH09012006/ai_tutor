# Learn — source-grounded AI study workspace

Learn turns course materials into a guided notebook. The main tutor teaches from uploaded sources, shows the relevant PDF page, and cites the passage it used. A separate **Explore Deeper** chat lets learners ask follow-up questions without interrupting the lesson. Each notebook keeps its own materials, study plan, conversation, and progress.

## Run locally

1. Install Node.js 22 or newer.
2. In this repository, run `npm install`.
3. Copy `.env.example` to `.env.local` and set `GEMINI_API_KEY` to your own Gemini API key. Never commit this file.
4. Run `npm run dev` and open <http://127.0.0.1:4173/>.

The server reads `PORT` when supplied. The app stores notebook material locally in `data/materials/`; browser notebook state also lives in local storage. A fresh browser or server does not inherit another user's notebooks. Local files and browser data are not a durable multi-user deployment database.

## What you can demonstrate

- Create and search independent notebooks, and see progress on the library cards.
- Add PDF, Word (`.docx`), PNG, JPEG, WebP, TXT, Markdown, and public HTTPS pages through **Materials**.
- Generate and save a source-linked study plan. New materials extend the existing plan while retaining recorded progress.
- Teach one source page at a time in the **Main Tutor**, with a page citation and the original PDF visible beside the lesson.
- Open **Notes** for uploaded material, or use **Explore Deeper** for a separate follow-up conversation. The side chat offers *From my material* and *Beyond my material* modes.
- Track pages studied and practice progress, confirm understanding, or request another explanation.
- Use dark mode, full screen, resizable panes, and browser-supported voice input.

The interface and source extraction can be tried without an API key, but live AI replies and plan generation require a configured provider and its available quota. Model responses may be incomplete or incorrect; citations let learners check the original source. See `docs/FEATURE-STATUS.md` for implementation limits.

## How AI is used

The Node server in `server.mjs` routes chat, material extraction, and planning requests to Gemini through `gemini-chat.mjs`, `materials.mjs`, and `plan.mjs`. For a lesson, Learn retains the active notebook and page, retrieves relevant source passages with lexical search and optional embeddings, sends bounded context to the model, and checks the generated response before display. The original page stays primary evidence for page-by-page teaching. If embeddings are unavailable, retrieval falls back to lexical search. Source quotes and page links are shown in the interface. These checks improve grounding but cannot guarantee complete coverage or factual accuracy.

## Tests

Run the dependency-free checks with:

```sh
node --test tests/unit/*.test.mjs
```

## Demo and submission

The [100-second narrated demo](demo/Learn-demo.mp4) shows the running app, saved roadmap, supported uploads, lesson beside its source diagram, side chat, and progress check. The submission track is **AI for learning**.

**Short description:** Students with scattered lecture slides and notes need a clear path through their course, detailed explanations, and a way to resume where they stopped. Learn creates a source-linked study plan, teaches one page at a time with the original material visible, answers follow-up questions in a separate chat, and tracks learning progress. Its retrieval and response checks help keep the main lesson grounded in the student's notes.

Deployment note: `server.mjs` currently binds to localhost and stores uploads on the server filesystem. A public deployment requires a persistent storage design and a configured server-side API key; publishing static files alone will not provide a working tutor.

## Render demo deployment
Use Node web service, `npm install`, `node server.mjs`, health path `/health`, Node 22.16.0, and set `GEMINI_API_KEY` in Render. Render supplies `PORT` and `RENDER_EXTERNAL_URL`; set `PUBLIC_ORIGIN` to the exact HTTPS origin if using a custom domain. The public demo uses isolated anonymous browser sessions and bounded API requests. Free instance storage and in-memory sessions reset on restart. Website and DOCX imports are disabled in hosted demo for safety; local imports remain available. Use PDF, image, TXT or Markdown. Do not upload private documents to a public demo. Optional `LEARN_DATA_DIR` sets the storage directory.

### Practice and weak topics
Use Practice & weak topics in the notebook toolbar. Select a topic and English or Hindi. Questions rotate between why, what-if, own-words and spot-the-mistake. Free-text answers are scored from three model-graded criteria, each worth 0–2; exact supporting source quotes are validated on generation. The last three scores determine weak topics (<70%) and demonstrated mastery (three attempts, >=80%). Practise my weak topics chooses the lowest-scoring assessed topic. Assessment history is browser-local; unanswered question tickets expire after one hour or a server restart. Paste text from Materials. AI grading remains probabilistic.
