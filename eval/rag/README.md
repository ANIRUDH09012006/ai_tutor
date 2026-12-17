# Learn RAG evaluation

This harness evaluates Learn's existing BM25 retrieval and Gemini-embedding/RRF retrieval. It does not change the tutor's answer behavior. The sample corpus is synthetic and is only a smoke fixture.

## Offline smoke run

From the repository root, run:

```sh
node eval/rag/benchmark.mjs \
  --corpus eval/rag/sample-data/corpus.json \
  --questions eval/rag/sample-data/questions.jsonl \
  --mode lexical \
  --out /tmp/learn-rag-smoke.json
```

Run the tests with:

```sh
node --test tests/unit/rag-evaluation.test.mjs
```

The synthetic fixture is not suitable for a CV performance claim.

## Your private evaluation corpus

Keep user or course PDFs, extracted text, answer files, and results outside Git. A corpus JSON file is an array of materials:

```json
[{"id":"lecture-a","name":"Lecture A","type":"pdf","pages":[{"page":1,"text":"..."}]}]
```

Each query is one JSON object per line. `expected` identifies one or more relevant material/page pairs. Add `goldAnswer` for exact-match and token-F1 scoring, and `answerable` for abstention scoring.

```json
{"id":"q1","question":"What does the equation describe?","expected":[{"materialId":"lecture-a","page":1}],"answerable":true,"goldAnswer":"..."}
```

Run both methods against the same fixed questions with `--mode both`. Lexical mode makes no network requests. Hybrid mode requires `GEMINI_API_KEY` and `GEMINI_EMBEDDING_MODEL` in the local `.env.local`. It sends embedding requests to the configured provider and may consume provider quota or incur charges depending on the account. Do not run it until you have checked those terms. The harness never prints or saves the key.

```sh
node eval/rag/benchmark.mjs \
  --corpus /private/path/corpus.json \
  --questions /private/path/questions.jsonl \
  --mode both \
  --out /private/path/results.json
```

The script reports Hit@k, Recall@k, MRR@k, nDCG@k, and retrieval latency percentiles. It records whether every hybrid query actually used embeddings. If any query silently falls back to BM25, hybrid metrics are marked incomplete and the command exits with an error status. The latency is retrieval-only. It excludes tutor generation, upload, PDF extraction, network delivery to the learner, and rendering.

## Optional answer review

The `--answers` input accepts one JSON object per line with `queryId`, `answer`, `quote`, `materialId`, `page`, and `abstained`. A human reviewer may add `supportedClaims` and `checkedClaims` after checking each answer against its source. The report calculates exact match, token F1, exact-quote validity, expected-page citation accuracy, abstention scores, and the manually labeled supported-claim rate.

Exact match and token F1 are string-overlap metrics. They do not prove an answer is correct or faithful. The supported-claim rate is human-labeled. Keep raw answers and review files private unless the corpus license permits publication.

## Interpretation limits

- Use held-out, independently authored questions. Do not tune retrieval settings on the same questions used for the final score.
- Include multiple documents with near-duplicate terminology, follow-up questions, unanswerable questions, and table/equation questions where relevant.
- State dataset size, document types, model name, query count, run conditions, and whether embedding cache was warm.
- Run each live configuration more than once before making latency claims. Do not describe retrieval Hit@k as answer correctness.
- This harness does not claim improved learning outcomes or model answer quality by itself.
