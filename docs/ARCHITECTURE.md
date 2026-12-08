# NAVORA Architecture

> **Tagline:** Navigate by Intent.  
> **Architecture Style:** TypeScript Modular Monolith (`client/` + `server/` + `e2e/`)

---

## 1. System Overview & Module Boundaries

NAVORA separates presentation, API gateway/security, AI intent translation, deterministic workflow orchestration, and database persistence:

- **Frontend (`client/src/`):** React 18 + Vite + TypeScript + Tailwind CSS.
  - Public Landing Page (`/`) with atmospheric dark-mode UI and conditional workflow visualization.
  - Operations Dashboard (`/login`, `/console`, `/intent`, `/products`, `/payments`, `/approvals`, `/history`) using Axios (`withCredentials: true`) and automatic `X-CSRF-Token` injection.
  - Zero business logic, zero direct OpenAI calls, and zero client-side authorization authority.
- **Backend API (`server/src/modules/`):** Node.js + Express 4 + TypeScript.
  - `auth`: `httpOnly` JWT cookie sessions (`HS256`, `issuer: 'navora-api'`, `audience: 'navora-client'`), `scrypt` timing-safe password verification, double-submit CSRF, and central RBAC (`VIEWER`, `SUPPORT`, `ADMIN`).
  - `intent`: `IIntentProvider` abstraction (`OpenAIIntentProvider` for `gpt-4o-mini` Structured Outputs; `MockIntentProvider` for deterministic `MOCK_AI=true` mode).
  - `products` & `transactions`: Parameterized domain services, `Asia/Kolkata` half-open `[start, end)` UTC date intervals, failure-reason aggregation, DTO serializers (stripping `simulatedRetryOutcome` and `processedOperationKeys`), and atomic simulated payment retry.
  - `workflows`: Workflow lifecycle orchestration, Two-Person Rule approval decisions, and recovery/reconciliation.
  - `audit`: Append-only `AuditLogModel` writer with recursive metadata sanitization (`sanitizeAuditMetadata`) and fail-closed `recordDurableAuditEvent()`.
- **Workflow Engine (`server/src/engine/`):**
  - `actionSchemas.ts`: `.strict()` Zod schemas for all 7 allowlisted actions + `workflowType`/action consistency checks.
  - `actionRegistry.ts`: Central allowlist defining `requiredPermission`, `riskLevel`, `requiresApproval`, `retryPolicy`, `execute`, `verify`, and `reconcile`.
  - `workflowPlanner.ts`: Validates proposals and creates `WorkflowRun` (`PENDING`) with `idempotencyKey = "${workflowId}:${stepId}"`.
  - `workflowStateMachine.ts`: Enforces `ALLOWED_TRANSITIONS` across 9 states with atomic `findOneAndUpdate`.
  - `workflowExecutor.ts`: Enforces RBAC, approval gating, fenced step leases (`executionClaimId`, `leaseExpiresAt`, heartbeat renewal), reconcile-first protected writes, and durable audit-intent reconciliation.
  - `workflowVerifier.ts`: Independently verifies persisted MongoDB state before `COMPLETED`.

---

## 2. AI Isolation & Safety

- The AI provider receives only a minimal `IntentContext` (`currency`, `timezone`, `currentDateIst`, `allowedActions`)—never auth cookies, tokens, API keys, PII, or database records.
- AI output must pass OpenAI `strict: true` JSON Schema (when live) and `aiIntentOutputSchema` (`.strict()` Zod).
- Clarification (`needsClarification: true`) and `UNSUPPORTED` responses return `workflowId: null` without creating empty `WorkflowRun` documents.
- Provider failures (`504 AI_TIMEOUT`, `429 AI_RATE_LIMITED`, `502 AI_INVALID_OUTPUT`, `503 AI_UNAVAILABLE`) fail closed before any `WorkflowRun` is persisted.

---

## 3. Workflow State Machine & Recovery

States: `PENDING`, `VALIDATING`, `AWAITING_APPROVAL`, `RUNNING`, `VERIFYING`, `RECOVERING`, `COMPLETED`, `FAILED`, `CANCELLED`.

- **Terminal States (`COMPLETED`, `FAILED`, `CANCELLED`):** Immutable (`[]` outgoing transitions).
- **Approval Rejection vs. Cancellation:** Admin `REJECTED` transitions `WorkflowRun` to `FAILED` (`errorCode: 'APPROVAL_REJECTED'`) and is irreversible; requester cancellation transitions to `CANCELLED`. UI displays `Payment Outcome: NOT_EXECUTED`.
- **Execution Leases & Fencing:** Every step claim generates a UUID `executionClaimId` and `leaseExpiresAt` (30s, renewed every 10s). Every step mutation uses a single `$elemMatch` matching `stepId`, `executionClaimId`, and expected status so stale workers are fenced out.
- **Idempotency & Verification:** `retry_payment_simulated` uses an atomic `TransactionModel.findOneAndUpdate({ transactionId, status: 'FAILED', processedOperationKeys: { $ne: operationKey } }, ...)` and never retries `SUCCESS` transactions. `Workflow.status = 'COMPLETED'` is reported separately from `paymentOutcome` (`'SUCCESS' | 'FAILED'`).
- **Durable Audit-Intent Ordering:** Protected operations persist a durable audit intent (`result: 'PENDING'`) *before* mutating `Approval` or `Transaction`. If the final audit outcome write fails after a DB mutation, `pendingAuditReconciliation` preserves the committed result so `resumeOrReconcileWorkflow` can append the missing audit record without repeating the operation.

---

## 4. Database Collections & Indexes

1. `Users`: `email` (unique)
2. `Products`: `sku` (unique), `{ category: 1, price: 1 }`
3. `Transactions`: `transactionId` (unique), `{ status: 1, createdAt: -1 }` (`simulatedRetryOutcome` has `select: false`)
4. `WorkflowRuns`: `{ userId: 1, createdAt: -1 }`, `{ status: 1, createdAt: -1 }`
5. `Approvals`: `{ workflowId: 1, stepId: 1 }` (unique), `{ decision: 1, createdAt: -1 }`
6. `AuditLogs`: `eventId` (unique), `{ workflowId: 1, timestamp: -1 }`, `{ userId: 1, timestamp: -1 }`

---

## 5. Known Limitations

- Direct REST list endpoints `GET /api/v1/products`, `GET /api/v1/transactions`, and `GET /api/v1/audit-logs` are not mounted in `server/src/app.ts`; the dashboard consumes product/transaction data through executed workflows and displays an honest unavailable state for the audit-log query endpoint.
- Exactly-once execution guarantees are scoped to the atomic MongoDB `retry_payment_simulated` operation.
- All payment retries are simulated against seeded demo data; no real payment gateways are connected.
