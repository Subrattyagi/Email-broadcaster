# MailBatch

Full-stack batch email service: submit a list of recipients, process them in the background with a queue worker, track status in MySQL, and watch progress in React.

## Stack

- Node.js + Express
- Sequelize + MySQL (migrations)
- Redis + BullMQ (worker)
- React
- Optional real email via Nodemailer (Gmail SMTP)

## Project structure

```
mailbatch/
├── .env.example          # copy to .env (do not commit .env)
├── package.json          # API + worker
├── src/
│   ├── server.js         # API entry
│   ├── worker.js         # queue worker entry
│   ├── mailer.js         # fake mailer / SMTP
│   ├── queue.js
│   ├── routes/
│   ├── models/
│   ├── migrations/
│   └── middleware/
├── client/               # React frontend
├── scripts/              # helpers (create-db, smoke)
└── docs/                 # notes / guide
```

## Setup

### Requirements

- Node.js 18+
- MySQL 8+
- Redis (local install, or portable Redis for Windows)

### 1) Backend

```bash
cp .env.example .env
# edit DB_PASSWORD, JWT_SECRET, and optional SMTP_* values

npm install
node scripts/create-db.js
npm run migrate
```

### 2) Frontend

```bash
cd client
npm install
cd ..
```

### 3) Redis (Windows portable example)

Download Redis for Windows, extract, then:

```bash
redis-server --port 6379
```

## Run (4 terminals)

```bash
# Terminal 1 — Redis
redis-server --port 6379

# Terminal 2 — API
npm start
# or: node src/server.js

# Terminal 3 — Worker
npm run worker

# Terminal 4 — Client (port 8000)
cd client
set PORT=8000
npm start
```

- API: http://localhost:4000  
- UI: http://localhost:8000  

### Register (no register UI)

```bash
curl -X POST http://localhost:4000/auth/register ^
  -H "Content-Type: application/json" ^
  -d "{\"email\":\"demo@example.com\",\"password\":\"secret123\"}"
```

Then login in the UI.

## Environment variables

See `.env.example`. Important keys:

| Variable | Purpose |
|---|---|
| `DB_*` | MySQL connection |
| `REDIS_HOST` / `REDIS_PORT` | BullMQ |
| `JWT_SECRET` | Auth tokens |
| `CLIENT_ORIGIN` | CORS (match frontend URL) |
| `SMTP_*` | Optional real email (if empty → fake mailer) |

**Never commit `.env`.** It contains DB password and Gmail app password.

## How it works

1. `POST /batches` validates emails, drops duplicates, caps at 1000, saves recipients as `pending`, enqueues BullMQ jobs, returns `{ batchId, accepted, rejected }` immediately.
2. Worker sends via fake mailer or SMTP:
   - `@bounce.test` → permanent fail (no retry)
   - temporary failures retry up to 3 times with exponential backoff
   - rate limit 5 emails/sec
3. Before send, worker skips recipients already marked `sent` (restart safety).
4. React batch page polls every 3 seconds; **Retry failed** requeues temporary failures only.

## Sample recipients

```
Aarav Sharma,aarav@example.com
Priya Verma,priya@example.com
Priya Verma,priya@example.com
Neha Singh,neha@example
Kabir Mehta,kabir@bounce.test
Ananya Iyer,ananya@example.com
```

Expected create result: **accepted 4, rejected 2**.

## Design notes

- Simple route-based structure (easy to explain in discussion).
- `errorType` on recipients distinguishes temporary vs permanent for retry.
- One BullMQ job per recipient.
- Batch ownership enforced with `userId` on every batch route.

## Not included / future

- Jest + Supertest
- Docker Compose
- Socket.IO / SSE instead of polling
- Scheduled/delayed batches
