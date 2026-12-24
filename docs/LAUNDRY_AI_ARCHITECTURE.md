# Laundry AI: Architecture and Engineering Standards

Status: **APPROVED (Phase 0)**. Nothing described here is implemented yet.

## 1. Stack
| Concern | Choice |
|---|---|
| Web and API | Next.js + TypeScript (strict), versioned REST under `/api/v1` |
| Database, auth, files | Supabase: PostgreSQL, Auth (MFA for owners and admins), private storage |
| Jobs | Separate long-running worker with pg-boss (no Redis to operate) |
| Migrations | Plain SQL, forward-only, each with a written rollback plan |
| Tests | Vitest (unit, integration against real Postgres), Playwright (end to end) |
| AI | Provider-neutral internal gateway; OpenAI first, per PRD |

## 2. Layout and module rules
`apps/web`, `apps/worker`, `packages/{db,domain,auth,integrations,ai,ui,config}`, `docs/`.
Modules call each other through exported service functions, never each other's tables. Route handlers validate and authorize; business rules live in `domain`.

## 3. Tenant isolation
1. The server derives tenant and branch scope from the session's active membership. A client-sent tenant ID is only a selector, checked against membership.
2. The app connects with a role that does **not** bypass RLS. Each request runs in a transaction that sets `app.user_id` and `app.tenant_id` with `set_config(..., true)`, safe under connection pooling.
3. Policies check both the setting and an active membership. `auth.uid()` alone is not set on direct server connections.
4. Composite foreign keys `(tenant_id, id)` stop cross-tenant references.
5. Service-role credentials are limited to migrations and narrow, reviewed worker paths.
6. CI fails if a tenant table lacks RLS or an isolation test.

## 4. Data conventions
- `snake_case`, plural tables, UUID keys, `timestamptz` in UTC, business day computed in `Asia/Manila`.
- Money `numeric(12,2)`, weight `numeric(10,3)`. In TypeScript use a decimal type, never `number`.
- Rounding: half-up to centavo per line (assumption; confirm with operators).
- Ledgers (payments, stock, wallet, audit) revoke UPDATE and DELETE; corrections are reversal rows.
- Idempotency keys on payments, bookings, webhooks and redemptions.
- Order numbers: `<branch code>-<sequence>`, issued inside the order transaction.

## 5. Concurrency
- Booking capacity: lock the slot row, then count live holds before reserving.
- Stock and wallet: lock the balance row, then write the ledger entry in the same transaction.
- One open cash shift per drawer: partial unique index.
- Side effects go through the outbox; workers retry with backoff and dead-letter.

## 6. Security standards
Deny by default. Schema validation on every input. Signature check on webhooks. Page tokens encrypted with a key held outside the database. No secrets or customer personal data in logs. Rate limits on login, public booking and AI. Audit actor, reason, before and after for sensitive changes. Data Privacy Act duties (notice, retention, DPA) need legal review before pilot.

## 7. Financial definitions
| Figure | Meaning |
|---|---|
| Sales | Value of services on completed orders, net of discounts and refunds |
| Collections | Money received, by tender, whenever the order completes |
| Prepaid liability | Unredeemed prepaid value (release 1.1) |
| Estimated operating result | Sales minus approved expenses and estimated wages and supplies used |

Recognizing sales at completion is an assumption for an accountant to confirm. Wages and supplies must not be counted twice when also entered as expenses.

## 8. Testing and coding
- TypeScript strict, lint and format in CI, no merge on red.
- Required suites: tenant isolation, permissions, pricing, status transitions, reconciliation, concurrency (booking, stock, wallet, order numbers), duplicate webhooks, AI tool authorization.
- "Done" follows PRD section 21.
- Targets (PRD 13): RPO 24 h or better, RTO 8 h, API p95 under 800 ms.
