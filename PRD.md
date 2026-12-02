# Product Requirements Document (PRD)
# MailBatch — Full-Stack Machine Round Project

| Field | Value |
|---|---|
| Product | MailBatch |
| Candidate | Subrat Tyagi |
| Company | SUH Tech Private Limited |
| Role | Full-Stack Software Engineer (SDE-1) |
| Timebox | 2.5 hours build + 20-minute discussion |
| Document type | PRD + engineering specification |
| Priority | Backend correctness > UI polish |

---

## 1. Problem statement

Build **MailBatch**, a small authenticated service where a logged-in user submits a batch of emails. Emails are sent asynchronously through a **simulated mailer** (no real SMTP). Temporary failures are retried with backoff; permanent failures are never retried. Every recipient outcome is persisted in MySQL. The user watches progress on a simple React page and can re-queue temporary failures.

---

## 2. Goals and non-goals

### Goals
- Accept a batch of up to 1,000 recipients and enqueue background sends.
- Persist every recipient outcome (`pending` / `sent` / `failed`) with attempts and errors.
- Retry temporary failures up to 3 attempts with exponential backoff.
- Never retry permanent bounce failures (`*@bounce.test`).
- Rate-limit sending to **≤ 5 emails/second**.
- Survive worker restart without double-sending already-`sent` recipients.
- Enforce JWT auth and per-user ownership on all batch routes.
- Provide a usable React UI: login, create batch, poll progress, retry failed.

### Non-goals
- Real email delivery (SMTP/ESP).
- Multi-tenant admin, roles, or team sharing.
- Fancy UI / design system polish.
- Horizontal worker scaling beyond a single worker process (unless bonus time).
- Production observability stack (only basic logging needed).

---

## 3. Assessment constraints (must follow)

| Rule | Detail |
|---|---|
| Allowed | Docs, npm, Stack Overflow |
| Forbidden | AI coding assistants (ChatGPT, Copilot, Claude, Cursor) during the timed round |
| Submit | GitHub repo link **before** 2.5h ends |
| Commits | Small, meaningful commits throughout |
| README | Setup, `.env.example`, how to run API/worker/client, design notes, unfinished work |

> This workspace PRD/README is planning material for preparation. During the actual timed machine round, follow the company’s AI restriction.

---

## 4. Tech stack (locked)

| Layer | Technology |
|---|---|
| Runtime | Node.js 18+ |
| API | Express |
| ORM / DB | Sequelize + MySQL (migrations required) |
| Queue | Redis + BullMQ |
| Frontend | React |
| Auth | bcrypt (or similar) + JWT |
| Optional bonus | Jest + Supertest, Docker Compose, Socket.IO/SSE, delayed jobs |

---

## 5. Personas and primary flows

### Persona
- Single authenticated user creating and monitoring their own batches.

### Happy path
1. Register via API → Login on React → receive JWT.
2. Paste `name,email` lines → submit batch.
3. API validates, dedupes, caps at 1,000 → returns `{ batchId, accepted, rejected }` immediately.
4. Worker drains queue: simulates send, updates recipient rows.
5. Batch page polls every 3s → shows counts + failure list.
6. User clicks **Retry failed** → only temporary failures re-queued.

### Demo sample input (must match expected outcome)

```
Aarav Sharma,aarav@example.com
Priya Verma,priya@example.com
Priya Verma,priya@example.com
Neha Singh,neha@example
Kabir Mehta,kabir@bounce.test
Ananya Iyer,ananya@example.com
```

| Expectation | Why |
|---|---|
| **4 accepted** | Aarav, Priya (once), Kabir, Ananya |
| **2 rejected** | Duplicate Priya; invalid `neha@example` (no TLD) |
| Kabir | Permanent fail immediately — **0 retries** |
| Others | `sent`, or `failed` after **3** temporary attempts |

Discussion also requires: **stop worker mid-batch → restart → no double-send of already sent**.

---

## 6. Functional requirements

### 6.1 Simulated mailer — `sendEmail({ to, subject, body? })`

| Behavior | Spec |
|---|---|
| Latency | Sleep random **100–400 ms** |
| Permanent failure | Any address ending with `@bounce.test` → throw/return permanent error |
| Temporary failure | ~**20%** random chance → temporary error |
| Success | Return a generated `messageId` (e.g. `msg_<uuid>`) |
| Side effect | **No real network email** |

Error shape (recommended):

```js
{
  code: 'PERMANENT' | 'TEMPORARY',
  message: string
}
```

### 6.2 Auth

| Endpoint | Behavior |
|---|---|
| `POST /auth/register` | email + password → hash password → create User → return user (and optionally token) |
| `POST /auth/login` | verify hash → return JWT |
| All `/batches*` | Require `Authorization: Bearer <token>` |
| Ownership | User A must never read/mutate User B’s batches → **403** or **404** (prefer 404 to avoid enumeration, or 403 if resource exists but foreign) |

### 6.3 Database models (Sequelize + migrations)

#### User
| Column | Type | Notes |
|---|---|---|
| id | PK (UUID or INT) | |
| email | STRING unique | indexed |
| passwordHash | STRING | never return in API |
| createdAt / updatedAt | timestamps | |

#### Batch
| Column | Type | Notes |
|---|---|---|
| id | PK | exposed as `batchId` |
| userId | FK → User | indexed |
| subject | STRING | required |
| status | ENUM/STRING optional | e.g. `queued` / `processing` / `completed` (optional convenience) |
| createdAt / updatedAt | timestamps | |

#### Recipient
| Column | Type | Notes |
|---|---|---|
| id | PK | |
| batchId | FK → Batch | indexed |
| name | STRING | |
| email | STRING | |
| status | ENUM `pending` \| `sent` \| `failed` | indexed (composite useful) |
| attempts | INT default 0 | |
| lastError | TEXT/STRING nullable | |
| errorType | ENUM `temporary` \| `permanent` \| null | needed for smart retry |
| messageId | STRING nullable | from simulated mailer |
| sentAt | DATE nullable | |
| createdAt / updatedAt | timestamps | |

**Indexes (required by assignment — add what queries need):**
- `User.email` unique
- `Batch.userId`
- `Recipient.batchId`
- `Recipient(batchId, status)` — for count aggregations
- `Recipient(batchId, status, errorType)` — for retry-failed selection
- Optional unique `(batchId, email)` to enforce no duplicate recipients per batch at DB level

### 6.4 API contracts

#### `POST /batches`
**Auth:** required  
**Body:**
```json
{
  "subject": "Hello",
  "recipients": [{ "name": "Aarav Sharma", "email": "aarav@example.com" }]
}
```
**Validation rules:**
1. `subject` non-empty string.
2. `recipients` non-empty array.
3. Each item needs `name` + `email`.
4. Validate email format (reject `neha@example`).
5. Drop duplicates by email (case-insensitive recommended); keep first occurrence.
6. Cap accepted recipients at **1,000** (reject extras or entire request — document choice; prefer accept first 1000 unique valid, or 400 if >1000 unique valid — **recommended: if unique-valid count > 1000 → 400**).
7. Persist Batch + Recipient rows (`pending`) atomically.
8. Enqueue one BullMQ job per accepted recipient (or one job with recipientId — prefer **per-recipient jobs** for rate limiting & restart safety).
9. Respond **immediately** (do not wait for sends):

```json
{
  "batchId": "...",
  "accepted": 4,
  "rejected": 2
}
```

Optional enhancement (not required): return `rejectedDetails: [{ email, reason }]`.

#### `GET /batches`
**Auth:** required  
**Query:** `page`, `limit` (paginated)  
**Response:** list of current user’s batches with `sent` / `failed` / `pending` counts.

```json
{
  "data": [
    {
      "id": "...",
      "subject": "Hello",
      "createdAt": "...",
      "counts": { "sent": 2, "failed": 1, "pending": 1, "total": 4 }
    }
  ],
  "pagination": { "page": 1, "limit": 10, "total": 3 }
}
```

Counts must be efficient (SQL `GROUP BY status`, not N+1 in JS).

#### `GET /batches/:id`
**Auth + ownership**  
**Response:** same counts + failures list:

```json
{
  "id": "...",
  "subject": "Hello",
  "counts": { "sent": 2, "failed": 1, "pending": 1, "total": 4 },
  "failures": [
    { "email": "kabir@bounce.test", "reason": "Permanent bounce", "attempts": 1 }
  ]
}
```

#### `POST /batches/:id/retry-failed`
**Auth + ownership**  
Re-queue **only** recipients that failed with a **temporary** error.  
Reset those recipients to `pending` (or keep `failed` until worker picks up — document choice; recommended: set `pending`, clear `lastError` optionally keep attempts history or reset attempts — **recommended: keep attempts counter semantics clear; for retry-failed, re-queue with attempts continuing OR reset attempts for a fresh 3 — assignment says “retry-failed”; safest: only re-queue temporary failures and allow another up-to-3 cycle OR continue remaining — prefer: set status pending and enqueue jobs with attempts already stored so worker still respects max 3 total, OR reset attempts to 0 for explicit user-initiated retry. Document: **user-initiated retry resets attempts to 0 and status to pending** for temporary failures only.)

Permanent failures (bounce) must **not** be re-queued.

### 6.5 Worker process (separate from API)

| Rule | Spec |
|---|---|
| Queue | BullMQ on Redis |
| Process | Separate Node process (`worker.js` / `src/worker.js`) |
| Job payload | `{ recipientId, batchId }` (minimal; load row from DB) |
| Max attempts (temp) | **3** with **exponential backoff** |
| Permanent | Fail once; mark `failed`; **never retry** |
| Rate limit | **≤ 5 emails/second** (BullMQ `limiter: { max: 5, duration: 1000 }`) |
| Restart safety | Before calling `sendEmail`, re-read recipient; if `status === 'sent'`, **no-op** and complete job |
| Concurrency | Keep low (e.g. 1–5) consistent with rate limiter |

**Recommended worker algorithm:**
1. Load recipient by id (transaction / row lock if needed).
2. If missing → discard.
3. If `status === 'sent'` → return (idempotent).
4. If `status === 'failed' && errorType === 'permanent'` → return.
5. Call `sendEmail`.
6. On success → `status=sent`, `messageId`, `sentAt=now`, increment `attempts`.
7. On permanent → `status=failed`, `errorType=permanent`, store reason, attempts++.
8. On temporary → increment attempts; if attempts ≥ 3 → `failed` + `errorType=temporary`; else throw to BullMQ for backoff retry (or manually delay). Prefer letting BullMQ retries handle temporary errors with `attempts: 3` and exponential backoff; mark final failure in `failed` event handler.

**Critical consistency:** mark `sent` in DB **before** acknowledging job completion, so a crash after send but before ack still sees `sent` on restart and skips resend. Accept rare “sent in simulation but crash before DB write” as lost send (simulation only); prefer DB write then complete.

### 6.6 HTTP error semantics

| Code | When |
|---|---|
| 400 | Validation errors, bad body, >1000 recipients policy |
| 401 | Missing/invalid JWT |
| 403 | Authenticated but not allowed (if you distinguish ownership) |
| 404 | Batch not found (or not owned) |
| 409 | Optional conflict |
| 500 | Unexpected |

Return JSON `{ error: string, details?: ... }`.

### 6.7 Frontend (React)

| Page | Requirements |
|---|---|
| Login | Email + password; store JWT; registering **API-only** (no register UI required) |
| Create batch | Subject input + textarea `name,email` per line; show `accepted` / `rejected` from response |
| Batch detail | Poll **every 3 seconds**; show counts; list failures with reasons; **Retry failed** button |
| UX | Loading + error states; sensible components (not one giant file) |

Routing suggestion:
- `/login`
- `/batches` (list + create form, or separate `/batches/new`)
- `/batches/:id`

---

## 7. Non-functional requirements

| Area | Requirement |
|---|---|
| Latency of POST /batches | Immediate enqueue; no waiting for mailer |
| Throughput | Cap 5 sends/sec |
| Durability | MySQL source of truth for outcomes |
| Idempotency | Restart-safe for `sent` recipients |
| Security | Hashed passwords; JWT secret in env; no password in responses |
| Code quality | Clear folders, small commits, explain trade-offs in discussion |

---

## 8. Evaluation rubric (optimize work against this)

| Area | Weight | What to nail |
|---|---|---|
| Works end-to-end | 25% | Login → create → background send → progress → retry |
| Queue & failure handling | 25% | Backoff retries, no permanent retry, rate limit, restart safety |
| DB & API design | 20% | Migrations, indexes, efficient counts, clean REST |
| Auth & validation | 10% | Hashing, JWT, ownership, input validation |
| Frontend | 10% | Usable pages, loading/errors, components |
| Code quality & discussion | 10% | Structure, commits, trade-offs |

**Strategy:** Solid backend + basic UI beats polished UI on broken backend. If time runs out, document unfinished items in README.

---

## 9. Bonus features (only if time remains)

Priority order if time left:
1. **Jest + Supertest** for `POST /batches` and retry logic (high signal for discussion).
2. **Docker Compose** for MySQL, Redis, API, worker.
3. **Live progress** via Socket.IO or SSE (replace/augment 3s polling).
4. **Schedule batch** later with BullMQ delayed jobs.

---

## 10. Deliverables checklist

- [ ] GitHub repository (public or shared access)
- [ ] `.env.example` committed (no secrets)
- [ ] README: setup, run API, run worker, run client, design notes, unfinished
- [ ] Sequelize migrations for User, Batch, Recipient + indexes
- [ ] Separate worker process
- [ ] React client with login, create, poll, retry
- [ ] Small meaningful commits before deadline
- [ ] Ready to demo stop/restart worker mid-batch

---

## 11. Risks and mitigations

| Risk | Mitigation |
|---|---|
| Double-send on restart | Idempotent job: skip if already `sent` |
| BullMQ retries permanent errors | Catch permanent in processor; complete without throw |
| Slow POST from large batches | Bulk insert recipients; enqueue asynchronously after response if needed (still enqueue before/just after respond carefully) |
| Inefficient list counts | Aggregation query / conditional COUNT |
| Invalid email false positives/negatives | Use a strict-enough regex or validator library; must reject `neha@example` |
| Duplicate case variants | Normalize email `toLowerCase()` before dedupe |
| Time pressure | Implement backend path first; minimal React last |
| AI rule violation in real round | Do not use AI assistants during timed assessment |

---

## 12. Acceptance criteria (definition of done)

1. Register + login works; JWT protects batch routes.
2. Sample paste yields **accepted: 4, rejected: 2**.
3. Kabir fails permanently with **attempts = 1** and is not retried.
4. Temporary failures retry with backoff up to 3 attempts.
5. Worker rate ≤ 5/sec.
6. Stop worker mid-batch, restart → already-sent recipients not resent.
7. `GET /batches` paginated with counts; `GET /batches/:id` shows failures.
8. Retry-failed re-queues only temporary failures.
9. React polls every 3s and can trigger retry.
10. Migrations run cleanly on fresh MySQL; Redis required for queue.

---

## 13. Open decisions (resolved defaults for implementation)

| Decision | Chosen default |
|---|---|
| ID type | UUID (readable in demos) or INT autoincrement — **UUID preferred** |
| Dedup key | Lowercased email within batch |
| >1000 unique valid | **400 Bad Request** |
| Ownership 404 vs 403 | **404** if not found or not owned |
| Per-recipient vs batch job | **Per-recipient BullMQ jobs** |
| User retry attempts | Reset `attempts` to 0 for temporary failures being retried |
| Register UI | None (API only), per assignment |
| Polling | 3s interval until pending count = 0 (still allow manual refresh) |

---

*End of PRD*
