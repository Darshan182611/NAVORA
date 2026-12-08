# NAVORA API Documentation

Base URL: `/api/v1`  
Response Envelope: `{ "success": boolean, "data"?: T, "error"?: { "code": string, "message": string, "details"?: unknown } }`

---

## Security Requirements

- **Authentication:** `httpOnly` cookie (`navora_auth`, JWT `HS256`, `iss: navora-api`, `aud: navora-client`). Every authenticated request reloads the user from MongoDB and rejects `DISABLED` accounts (`403 ACCOUNT_DISABLED`).
- **CSRF Protection:** State-changing requests (`POST`, `PUT`, `PATCH`, `DELETE`) require header `X-CSRF-Token` matching the `navora_csrf` cookie.
- **CORS:** Restricted to explicit `CORS_ORIGIN` with `credentials: true` (`403 CORS_FORBIDDEN` for untrusted origins).

---

## 1. Health

- **`GET /api/v1/health`** *(Public)*
  - Returns `200` (`status: "ok"`, `db: "connected"`) or `503` (`status: "degraded"`, `db: "disconnected"`), along with `locale: { currency: "INR", timezone: "Asia/Kolkata" }`.

## 2. Authentication & RBAC

- **`GET /api/v1/auth/csrf`** *(Public)*
  - Sets `navora_csrf` cookie and returns `{ csrfToken }`.
- **`POST /api/v1/auth/login`** *(Public, Rate-limited, CSRF-protected)*
  - Body: `{ email: string, password: string }`
  - Sets `httpOnly` `navora_auth` cookie and rotates `navora_csrf` cookie. Returns `{ user, permissions }`. Never returns JWT or `passwordHash` in JSON.
- **`POST /api/v1/auth/logout`** *(Authenticated, CSRF-protected)*
  - Clears `navora_auth` and `navora_csrf` cookies. Returns `{ loggedOut: true }`.
- **`GET /api/v1/auth/me`** *(Authenticated)*
  - Returns `{ user, permissions }`.
- **`GET|POST /api/v1/rbac/check/*`** *(Authenticated, M3 RBAC verification endpoints)*
  - `GET /check/products-read` (`products:read`)
  - `GET /check/products-compare` (`products:compare`)
  - `GET /check/transactions-read` (`transactions:read`)
  - `POST /check/retry-request` (`payments:retry:request`, CSRF)
  - `POST /check/retry-approve` (`payments:retry:approve`, CSRF)

## 3. Workflows & Intent Interpretation

- **`POST /api/v1/workflows/interpret`** *(Authenticated, CSRF-protected, Rate-limited)*
  - Body: `{ prompt: string }` (3–500 chars)
  - Returns `200` (`CLARIFICATION_REQUIRED` or `UNSUPPORTED`, `workflowId: null`, no DB record created) or `201` (`PENDING`, `workflowId`, server-enriched `preview` with `requiredPermission`, `userHasPermission`, `riskLevel`, `requiresApproval`).
- **`GET /api/v1/workflows`** *(Authenticated)*
  - Returns `{ workflows }` (`ADMIN` sees all; `VIEWER`/`SUPPORT` see their own).
- **`GET /api/v1/workflows/:id`** *(Authenticated, Owner or Admin)*
  - Returns `{ workflow }`.
- **`POST /api/v1/workflows/:id/execute`** *(Authenticated, CSRF-protected, Owner or Admin)*
  - Transitions `PENDING` → `VALIDATING` → `AWAITING_APPROVAL` (for `PROTECTED_WRITE`) or `RUNNING` → `VERIFYING` → `COMPLETED` / `FAILED`.
- **`POST /api/v1/workflows/:id/cancel`** *(Authenticated, CSRF-protected, Owner or Admin)*
  - Cancels `PENDING` or `AWAITING_APPROVAL` workflows → `CANCELLED`.
- **`POST /api/v1/workflows/:id/recover`** *(Authenticated, CSRF-protected, Owner or Admin)*
  - Reconciles pending audit outcomes, resumes `AWAITING_APPROVAL` (when both `APPROVED` and durable audit intent exist), or reclaims expired `CLAIMED`/`RUNNING` step leases.

## 4. Approvals

- **`GET /api/v1/approvals`** *(Authenticated)*
  - Returns `{ approvals }` (`ADMIN` sees all; others see their own `requestedBy` requests).
- **`POST /api/v1/approvals/:id/decide`** *(Authenticated, CSRF-protected, `payments:retry:approve` / `ADMIN` only)*
  - Body: `{ decision: "APPROVED" | "REJECTED", comment?: string }`
  - Enforces strict Two-Person Rule (`approverId !== requestedBy`, `403 SELF_APPROVAL_FORBIDDEN`) and atomic `PENDING` guard (`409 APPROVAL_CONFLICT`).
  - Returns `{ approval, workflow }`.

---

## Unmounted Endpoints (Known Limitation)

The following direct list endpoints are **not mounted** in the current build:
- `GET /api/v1/products` (queried via `PRODUCT_COMPARISON` workflows)
- `GET /api/v1/transactions` (queried via `PAYMENT_INVESTIGATION` workflows)
- `GET /api/v1/audit-logs` (audit events are persisted append-only in MongoDB, but no query route is mounted)
