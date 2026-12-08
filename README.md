# NAVORA — Navigate by Intent

AI-powered, intent-driven operations workflow platform built as a TypeScript modular monolith (`client/` + `server/` + `e2e/`).

## Prerequisites

- **Node.js:** 20+ (tested on Node 22.16.0)
- **npm:** 10+
- **MongoDB:** 6+ (tested on MongoDB 8.3) or MongoDB Atlas URI

## 1. Environment Setup

1. Copy `.env.example` to `server/.env`:
   ```bash
   cp .env.example server/.env
   ```
2. Update `server/.env` with your `MONGODB_URI` and `JWT_SECRET` (at least 32 characters in production).
3. Keep `MOCK_AI=true` for deterministic offline demos/tests, or set `MOCK_AI=false` and provide `OPENAI_API_KEY` (backend only — never expose in `client/.env`).
4. `.env` files are excluded from Git via `.gitignore`.

## 2. Install Dependencies

```bash
cd server && npm install
cd ../client && npm install
cd ../e2e && npm install
```

## 3. Seed Deterministic Demo Data

Ensure MongoDB is running at `MONGODB_URI`, then run the idempotent seed script:

```bash
cd server
npm run seed
```

### Local Demo Credentials (Development/Demo Only)

| Role | Email | Password | Capabilities |
| :--- | :--- | :--- | :--- |
| `VIEWER` | `viewer@navora.dev` | `NavoraViewer#2026` | View/compare products, investigate payments |
| `SUPPORT` | `support@navora.dev` | `NavoraSupport#2026` | Viewer + request simulated payment retries |
| `ADMIN` (1) | `admin1@navora.dev` | `NavoraAdmin1#2026` | Support + approve/reject other users' retries |
| `ADMIN` (2) | `admin2@navora.dev` | `NavoraAdmin2#2026` | Independent second Admin (Two-Person Rule) |

*(Note: Seeded transactions include `TXN-1042` in `FAILED` status for simulated success, `TXN-1044` in `FAILED` status for simulated decline, and `TXN-1043` in `SUCCESS` status for ineligibility testing.)*

## 4. Run Locally

- **Backend API (`http://localhost:4000`):**
  ```bash
  cd server
  npm run dev
  ```
- **Frontend App (`http://localhost:5173`):**
  ```bash
  cd client
  npm run dev
  ```
  - Public Landing Page: `http://localhost:5173/`
  - Login & Operations Console: `http://localhost:5173/login` → `http://localhost:5173/console`
- **Health Check:** `GET http://localhost:4000/api/v1/health`

## 5. Run Automated Tests

- **Backend Unit & Integration Suite (53 tests via Jest + Supertest + MongoDB Memory Server):**
  ```bash
  cd server
  npm run typecheck && npm run build && npm test
  ```
- **Frontend Typecheck & Production Build:**
  ```bash
  cd client
  npm run typecheck && npm run build
  ```
- **Playwright E2E Suite (requires running MongoDB, seeded DB, backend on `:4000`, frontend on `:5173`):**
  ```bash
  cd e2e
  npx playwright test
  ```
