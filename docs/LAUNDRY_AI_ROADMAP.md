# Laundry AI: Roadmap

Status: **APPROVED**, with recommendations D1-D7. PRD estimate: 13-18 weeks for a small experienced team; longer for a solo beginner.

| Phase | Deliverable | Exit gate |
|---|---|---|
| 0 Foundation | These documents | Owner approval |
| 1 Multi-tenant | Repo, CI, auth, organizations, branches, roles, RLS, audit, entitlements | Cross-tenant tests pass |
| 2 Operations | Customers, services, pricing, orders, tickets | Walk-in order completes end to end |
| 3 Booking and delivery | Slots, capacity, riders, proof | No overbooking under concurrency |
| 4 Finance | Payments, expenses, cash shifts, daily report | Cash close reconciles |
| 5 Inventory and staff | Stock ledger, alerts, schedules, attendance | Records reconcile |
| 6 Messenger | Page connection, webhooks, inbox, templates, handoff | Real test Page passes |
| 7 AI | Drafts, summaries, read-only analytics | Answers match database records |
| 8 Launch | Billing, security and load tests, restore drill, pilot | No critical or high defects |

## Phase 1 units, in order
1. Repository, environments, CI.
2. Core schema and RLS with isolation tests.
3. Sign-in and membership context.
4. Organizations and branches.
5. Invitations, roles, permissions.
6. Audit log, tenant status, plan limits.

## Running alongside
Interview 8-12 operators (before Phase 2). Start Meta app setup and business verification (during Phase 1). Engage a CPA and a privacy adviser (before pilot).
