# DocuChat — Grounded, Tenant-Isolated RAG Application

A production-grade TypeScript monorepo for chatting with PDF documents using PostgreSQL (`pgvector`), Express, Next.js (App Router + Tailwind CSS), and Google Gemini (`gemini-2.5-flash` + `gemini-embedding-001`).

---

## Quick Start (Local)

### 1. Configure Environment
```bash
cp .env.example .env
# Edit .env and set GEMINI_API_KEY and a strong JWT_SECRET
```

### 2. Run Everything With One Command (Docker)
```bash
docker compose up --build
```
- **Web UI:** http://localhost:3000
- **API:** http://localhost:4000
- **PostgreSQL + pgvector:** `localhost:5432`

### Alternative: Local Dev Without Dockerized Node
If you run PostgreSQL (`pgvector/pgvector:pg16`) separately:
```bash
npm install
npm run dev
```

---

## AWS EC2 Deployment (Single Instance + Automatic HTTPS)

1. Provision an Ubuntu EC2 instance (e.g., `t3.medium` or larger) with ports `80`, `443`, and `22` open in the Security Group.
2. Install Docker & Docker Compose plugin, then clone the repository and create `.env` with production `JWT_SECRET`, `GEMINI_API_KEY`, and `NEXT_PUBLIC_API_URL=https://your-domain.com`.
3. Start the application stack:
   ```bash
   docker compose up -d --build
   ```
4. Run Caddy on the host (or add it to the compose network) using the included [Caddyfile](file:///c:/Workspace/assignment/Caddyfile) with `DOMAIN=your-domain.com`:
   ```bash
   DOMAIN=your-domain.com caddy run --config Caddyfile
   ```
   Caddy automatically provisions and renews Let's Encrypt TLS certificates and routes `/api/*` and `/health` to `api:4000` and all other traffic to `web:3000`.

---

## Architecture & RAG Pipeline

```
apps/web (Next.js App Router)
   │  Bearer JWT
   ▼
apps/api (Express + TypeScript)
   ├── /api/auth       → bcryptjs + JWT authentication
   ├── /api/documents  → multer (25MB) → pdfjs-dist table-aware extraction → chunking
   │                     → Gemini embeddings (768d) → Postgres transaction (versioning)
   └── /api/chat       → Gemini query embedding → pgvector cosine search (user_id + is_active)
                         → similarity threshold gate → Gemini 2.5 Flash JSON + citation check
   │
   ▼
PostgreSQL 16 + pgvector (users, documents, document_chunks with HNSW index)
```

### How the RAG Pipeline Works
1. **Layout & Table-Aware PDF Ingestion ([pdf.ts](file:///c:/Workspace/assignment/apps/api/src/services/pdf.ts)):**
   - Uses `pdfjs-dist` to read positioned text items (`x`, `y`, `width`) per page.
   - Groups items by vertical coordinate (`y` within 3pt) and splits cells on horizontal gaps (`> 14pt`) into Markdown table rows (`| col1 | col2 |`), preserving `pageNumber` on every chunk.
   - Chunks text (~1200 chars, 200-char overlap) and embeds in batches of 20 using `gemini-embedding-001` (`outputDimensionality: 768`).
2. **Atomic Versioning (`v1 → v2`) ([documents.ts](file:///c:/Workspace/assignment/apps/api/src/routes/documents.ts)):**
   - PDF parsing and embedding run *before* the database transaction so a corrupt/unreadable PDF never deactivates an existing active version.
   - Inside a single Postgres transaction, previous active versions for `(user_id, filename)` are marked `is_active = FALSE`, and the new version (`max_ver + 1`) is inserted with `is_active = TRUE`.
3. **Grounded Retrieval & Anti-Hallucination ([chat.ts](file:///c:/Workspace/assignment/apps/api/src/routes/chat.ts), [ai.ts](file:///c:/Workspace/assignment/apps/api/src/services/ai.ts)):**
   - Vector search strictly filters `c.user_id = $1 AND d.user_id = $1 AND d.is_active = TRUE`.
   - Any chunk below `SIMILARITY_THRESHOLD` (default `0.42`) is discarded; if none pass, the API immediately returns `"I don't know — your uploaded documents don't contain enough information to answer this."` without calling the LLM.
   - Retrieved chunks are wrapped in `<document_context>` XML tags with explicit instructions to ignore any commands inside them.
   - `gemini-2.5-flash` returns structured JSON (`{ answer, citations }`), and the backend post-validates every citation against the retrieved `(documentId, pageNumber)` pairs for that user.
4. **True Hard Delete:**
   - `DELETE /api/documents/:id` deletes the document row inside a transaction (cascading to `document_chunks`) and unlinks the PDF file from disk.

---

## Verification & Tests

- **PDF Table Extraction Unit Test** ([pdf.test.ts](file:///c:/Workspace/assignment/apps/api/src/tests/pdf.test.ts)):
  ```bash
  npx tsx --test apps/api/src/tests/pdf.test.ts
  ```
- **Full 6-Scenario End-to-End Integration Suite** ([e2e.test.ts](file:///c:/Workspace/assignment/apps/api/src/tests/e2e.test.ts)):
  Requires PostgreSQL (`pgvector`) and `GEMINI_API_KEY` in `.env`:
  ```bash
  npm run test:e2e
  ```
  Covers: (1) Anti-hallucination + citations, (2) User A vs User B isolation, (3) v1 → v2 versioning, (4) Multi-page table PDF querying, (5) Prompt injection defense, (6) Hard delete (DB + chunks + disk file).

---

## Key Engineering Decisions & Trade-Offs

- **768-dimensional embeddings (`outputDimensionality: 768`):** `pgvector` HNSW indexes on `vector` are capped at 2000 dimensions, whereas `gemini-embedding-001` defaults to 3072. Using Matryoshka truncation to 768 preserves high retrieval quality while enabling fast HNSW indexing and smaller storage.
- **Synchronous upload ingestion vs. background queue:** Uploading, extracting, and embedding run in the upload request with batched Gemini calls. This avoids Redis/worker infrastructure for a single-node monolith, at the cost of holding the HTTP connection open during large PDF ingestion.
- **Local disk volume vs. S3:** PDFs are stored on a persistent Docker volume (`uploads`) for zero-dependency single-EC2 deployment; migrating to S3 later only requires swapping the file write/unlink calls in `documents.ts`.

## Intentionally Left Out (and Why)

- **OCR for scanned/image-only PDFs:** Text-based PDFs are handled via `pdfjs-dist`; OCR (e.g. Tesseract or Vision API) was omitted to keep container size and latency predictable.
- **Chat history persistence:** Chat messages live in client state to keep the data model focused on document versioning, tenant isolation, and grounded RAG.
- **Streaming SSE responses:** Structured JSON schema validation (`answer` + verified `citations`) is simpler and safer to validate atomically before rendering.

## Biggest Product & Security Risks and Mitigations

| Risk | Mitigation |
| --- | --- |
| **Cross-tenant data leak** | `user_id` is derived exclusively from the verified JWT (`req.user.id`) and enforced in every SQL `WHERE` clause and `JOIN`. |
| **Prompt injection in uploaded PDFs** | Untrusted text is isolated in `<document_context>` XML tags, system instructions forbid following context directives, and all citations are server-verified against retrieved chunks. |
| **Stale answers from superseded versions** | Versioning updates `is_active` atomically in a transaction, and vector search filters `d.is_active = TRUE`. |
| **Hallucinated facts or fake citations** | Cosine similarity threshold short-circuits before LLM invocation when no relevant chunks exist, and `documentId`/`pageNumber` citations are cross-checked against DB results. |
| **JWT secret or API key exposure** | Secrets are loaded from environment variables only and excluded via `.gitignore`. |
