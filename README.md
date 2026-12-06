# MailBatch

Full-stack batch email service with separate `frontend` and `backend` apps.

## Structure

```
Email Broadcaster/
├── backend/                 # Express API + BullMQ worker
│   ├── src/
│   ├── scripts/
│   ├── package.json
│   └── .env.example
├── frontend/                # React app
│   ├── src/
│   ├── public/
│   ├── package.json
│   └── .env.example
├── .gitignore
└── README.md
```

## Branch workflow (recommended)

- `main` — stable code
- `frontend` — UI-only changes
- `backend` — API/worker/DB-only changes

Work on the matching branch, then open a PR into `main`.

## Setup

### Backend

```bash
cd backend
cp .env.example .env
# edit DB_*, JWT_SECRET, optional SMTP_*

npm install
npm run create-db
npm run migrate
```

### Frontend

```bash
cd frontend
cp .env.example .env
npm install
```

### Redis

Redis must be running on port `6379`.

## Run (4 terminals)

```bash
# 1) Redis
redis-server --port 6379

# 2) API
cd backend
npm start

# 3) Worker
cd backend
npm run worker

# 4) Frontend (port 8000)
cd frontend
set PORT=8000
npm start
```

- API: http://localhost:4000  
- UI: http://localhost:8000  

### Register user (API only)

```bash
curl -X POST http://localhost:4000/auth/register ^
  -H "Content-Type: application/json" ^
  -d "{\"email\":\"demo@example.com\",\"password\":\"secret123\"}"
```

## Notes

- Never commit `backend/.env` or `frontend/.env`
- Backend owns MySQL + Redis + SMTP config
- Frontend talks to API via `REACT_APP_API_URL`
