# AI Knowledge Inbox

Save notes and web pages, then ask questions about them. Answers come from your saved content only, and cite the passages they used.

**Stack:** Node, Express, TypeScript, SQLite, Gemini or OpenAI, React, Tailwind.

## Run it

Needs Node 22.12 or newer.

```bash
npm install
echo "GEMINI_API_KEY=your-key-here" > .env    # put your real key in place of your-key-here
npm run dev                                   # open http://localhost:5173
```

`.env` is ignored by git, so your key stays on your computer.

A Gemini key is free from [Google AI Studio](https://aistudio.google.com/apikey). The free tier has request limits, shown on your [AI Studio rate limit page](https://aistudio.google.com/rate-limit). In December 2026 they were 15 answers a minute and 500 a day for `gemini-3.5-flash-lite`, and 100 embeddings a minute and 1,000 a day for `gemini-embedding-001`. Each chunk appears to count as one embedding, so that is roughly 30 average web pages a day, and a page longer than about 80,000 characters may not save at all. Daily limits reset at midnight Pacific time. On the free tier, Google may also use what you save and ask to improve its products, so don't save anything private. An `OPENAI_API_KEY` works too.

**No API key?** Skip the `.env` step and the app runs in offline mode. Everything still works; see [With or without an API key](#with-or-without-an-api-key) for what changes.

| Command | What it does |
| --- | --- |
| `npm test` | Server tests. No key or network needed. |
| `npm run typecheck` | Type-checks the server and web app |
| `npm run build && npm start` | Production build, served with the API at http://localhost:3001 |

### With or without an API key

The key is optional. It only changes the two AI steps: turning text into vectors (embedding) and writing the answer. Fetching pages, chunking, storage, top-K search and citation checking are the same code in both modes. Offline mode is there so anyone can run and grade the app with no account, cost or rate limits, and so the tests are deterministic.

**Offline mode** (`server/src/ai/offlineProvider.ts`) needs no key and no AI service:

- **Embedding:** text is lowercased, split into words, stripped of stop words and lightly stemmed, so "chunks" matches "chunk". Each word is hashed (FNV-1a) into one of 1,024 slots, and the counts are log-damped. The result is stored and searched exactly like a Gemini vector.
- **Answering:** the retrieved passages are split into sentences, and the up to 3 sentences that share the most words with the question are quoted, each with its `[n]` citation.

**With a key**, Gemini (or OpenAI) does those two steps:

- **Search by meaning:** "How do these animals stay together at night?" finds a note saying "Otters hold hands while sleeping", although no words are shared.
- **Written answers:** the model combines facts from several notes and pages into one direct answer, citing each fact.
- **Honest "nothing found":** only chunks scoring at least 0.6 reach the model, and it is told to answer from the sources alone, so unrelated questions get no answer instead of a forced one.

| | Offline | With a key |
| --- | --- | --- |
| Save notes and URLs | Yes | Yes |
| Find by the same words | Yes | Yes |
| Find by meaning or different wording | No | Yes |
| Answers | Quoted sentences | Written, combined, cited |
| Needs | Nothing | A free Gemini key |

Saving a URL needs internet access in both modes, because the server downloads the page itself. The UI shows a banner while offline mode is on. Each vector is tagged with the model that made it, so if you add a key later, saved items are re-embedded on the next start and the two kinds of vector are never compared.

### Settings

All settings are optional and go in `.env` as `NAME=value`, one per line.

| Setting | Default | Purpose |
| --- | --- | --- |
| `GEMINI_API_KEY` | | Uses Gemini for embeddings and answers |
| `OPENAI_API_KEY` | | Uses OpenAI instead (paid) |
| `AI_PROVIDER` | `gemini` if its key is set, then `openai`, else `offline` | Forces `gemini`, `openai` or `offline` |
| `GEMINI_EMBEDDING_MODEL` | `gemini-embedding-001` | |
| `GEMINI_CHAT_MODEL` | `gemini-3.5-flash-lite` | |
| `OPENAI_EMBEDDING_MODEL` | `text-embedding-3-small` | |
| `OPENAI_CHAT_MODEL` | `gpt-6-luna` | |
| `OPENAI_BASE_URL` | OpenAI | Any OpenAI-compatible server, such as Ollama at `http://localhost:11434/v1` |
| `HOST` | `127.0.0.1` | Local only by default, because the API has no authentication |
| `PORT` | `3001` | API port |
| `DATABASE_PATH` | `./server/data/inbox.db` | SQLite file |
| `LOG_LEVEL` | `info` | `debug`, `warn`, `error`... |

## How it works

```
POST /ingest   validate → fetch page (URLs) → chunk → embed → save item + chunks in one transaction
POST /query    validate → embed question → top-K chunks → LLM → check citations → answer + sources
```

```
server/src/
  http/        routes, validation, error handling, request logging, API types (contract.ts)
  ingestion/   page fetching, text extraction, chunking
  rag/         retrieval + generation, citation checking
  ai/          provider interface, hosted (Gemini, OpenAI) and offline implementations, prompt
  db/          SQLite schema, items, vector search
web/src/
  api/         typed client, sharing its types with the server
  hooks/       server state (items, question)
  components/  UI
```

## API

| Endpoint | Request | Success |
| --- | --- | --- |
| `POST /ingest` | `{ "sourceType": "note", "content": "..." }` or `{ "sourceType": "url", "url": "https://..." }` | `201 { item }` |
| `GET /items` | | `200 { items }`, newest first |
| `POST /query` | `{ "question": "...", "topK": 5 }` (`topK` is optional, 1–20) | `200 { answer, sources }` |
| `GET /health` | | `200 { status, aiProvider }` |

`answer` is `null` when nothing saved is relevant. That is a normal result, not an error. Each source has its `citation` number, the `snippet`, its similarity `score`, and whether the answer actually `cited` it.

All errors have the same shape. `requestId` matches the server logs and the `x-request-id` header:

```json
{ "error": { "code": "URL_NOT_ALLOWED", "message": "That URL points to a private or local address.", "requestId": "..." } }
```

| Status | When |
| --- | --- |
| 400 | Invalid input or malformed JSON |
| 413 | Request body over 1 MB |
| 422 | Valid URL that cannot be saved: private address, not a text page, too large, no readable text |
| 429 | The AI provider's rate limit or quota was reached |
| 502 | The page could not be fetched, or the AI provider rejected the request |
| 503 | The AI provider is unavailable or timed out, so retrying may help |
| 504 | The page took longer than 10 seconds |

## Design decisions and tradeoffs

**Chunking: whole sentences, up to 1,000 characters, up to 150 overlapping.** Paragraph and sentence boundaries keep each chunk readable, which matters because chunks are shown to the user as sources. About 250 tokens holds a complete thought without blending several topics into one vector. The overlap keeps a fact that spans two chunks whole in at least one. Each chunk is embedded together with its item's title, so a passage from the middle of a page keeps its subject. I chose these sizes by judgement, not by measurement; a small evaluation set would be the way to tune them. The cost is that structure such as headings and tables is flattened.

**Vector store: SQLite with an exact scan.** Items and vectors live in one file and are written in one transaction, so an item can never be listed but unsearchable. There is no index to tune and no extra service to run. The cost is that query time grows with the number of chunks (see below).

**Ingestion is synchronous.** The request returns once the item is searchable, so there are no job states to poll and failures appear right where the user acted. The cost is a slower response for long pages, and no automatic retry if the server stops midway.

**Weak matches are dropped before the LLM is called.** If no chunk passes a minimum similarity, the API returns `answer: null` instead of inviting the model to guess. Each provider has its own cutoff because their scores are spread differently. For Gemini I measured nine test questions: unrelated ones scored at most 0.51 and correct matches at least 0.65, so the cutoff is 0.6. That is a small sample and should be re-checked on real data. The OpenAI cutoff (0.2) is a starting point I have not measured.

**One client for Gemini and OpenAI.** Gemini offers an OpenAI-compatible API, so both share one implementation and differ only in configuration. For answers I use `gemini-3.5-flash-lite`: in testing, `gemini-helium` took 30–36 seconds per answer and its free tier allowed only 20 requests a day, while Flash-Lite answered in about a second. I use `gemini-embedding-001` because the newer `gemini-embedding-2` merges a list of texts into a single vector, which would need one request per chunk. Changing the provider re-embeds saved items on the next start, because vectors from different models cannot be compared.

**Few retries.** Provider calls are retried once, with a 60-second timeout. Retries help with brief outages, but on a free tier each one uses up quota, and a rate-limit error gets its own status (429) so the user knows waiting is the fix.

**Citations are checked.** Sources are numbered in the prompt, and any number the model invents is removed and logged. This proves a cited source exists, not that it supports the claim.

**Fetching user-supplied URLs is treated as risky.** Private and local addresses are blocked on every redirect, at the moment of connection, so DNS tricks do not get around the check. Size and time are capped. Saved pages can also contain text aimed at the LLM: the prompt tells it to ignore instructions in sources, and it has no tools, so the worst case is a wrong answer.

**"Raw content" for URLs is the full extracted text, not the HTML.** It is enough to re-chunk and re-embed later, but improving the extractor means fetching pages again.

### Debugging

Logs are JSON lines, and every line for a request shares a `requestId`. `query_answered` records the retrieved items, their scores, and retrieval and generation time separately, which shows whether a bad answer came from search or from the model. Notes, page text and questions are not logged.

## What breaks at scale

1. **Vector search.** It reads every vector on each query and blocks Node while it does. On an M4 Pro with 1,536 dimensions I measured a median of about 90 ms at 10,000 chunks and 230 ms at 50,000. Under concurrent use this is the first thing to fail.
2. **Synchronous ingestion.** Long pages hold a request open, and bulk imports would hit the AI provider's rate limits. On Gemini's free tier, one page of more than about 100 chunks is enough, and the fix would be to queue the work and send it at the allowed rate.
3. **`GET /items`** returns everything, without pagination.
4. **Retrieval quality.** With more content, vector search alone misses exact terms such as names and error codes, and near-duplicate chunks crowd the top results.
5. **Startup after a model change.** Re-embedding runs before the server starts listening.

## What I would change for production

- Postgres with pgvector and an approximate index, plus auth and a `user_id` on every row.
- A job queue for ingestion: return `202` with a status, and retry failed steps.
- Hybrid search (keyword + vector) with a reranker, measured against a set of real questions with known answers.
- Streamed answers, rate limits, and tracking of token cost.
- Metrics and tracing on top of the logs.

## Known limitations

- Pages that need JavaScript or a login cannot be read.
- Saving the same URL twice creates two items, and items cannot be edited or deleted.
- Each question stands alone; there is no conversation history.
- There are no frontend tests. The logic worth testing is on the server.
- `npm audit` reports moderate issues in `css-what`, used by cheerio, with no compatible fix yet. They concern untrusted CSS selectors, and all selectors here are constants.
