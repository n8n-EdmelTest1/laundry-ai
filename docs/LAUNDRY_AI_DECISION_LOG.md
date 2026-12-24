# Laundry AI: Decision Log

Status: **APPROVED** by the product owner, 24 December 2026 (recommendations D1-D7).
Date: 24 December 2026. Basis: PRD v1.0 and the master prompt (received cut off in section 12, at "No unresolved critical").

## A. Scope conflicts (these change business behavior)

| ID | Conflict | Recommendation |
|---|---|---|
| D1 | Master prompt builds prepaid wallet in Phase 4; PRD 6.2 defers it to release 1.1. | Defer. Ship payments, cash close and reports first. Keep payment allocation design wallet-ready. |
| D2 | Master prompt builds attendance and wage estimates in Phase 5; PRD 6.2 defers them to 1.1, while PRD 16 sprint 5 includes basics. | MVP: staff profiles, schedules, time-in/out. Wage estimates in 1.1. |
| D3 | PRD lists SaaS billing as MVP must-have; PRD 16 and the prompt put billing last. | Phase 1: tenant status, plan limits, entitlements. Phase 8: online billing. Pilots are invoiced manually. |
| D4 | PRD Appendix C says build Messenger first; PRD 1 and both roadmaps put it after core operations. | Operations first. Start Meta app setup and business verification during Phase 1 because review time is outside our control. |
| D5 | Prompt calls for automated FAQ replies; PRD 4.11 and 14.1 require staff approval of AI replies in MVP. | Fixed, pre-written FAQ templates may send automatically. AI-written text is a draft that staff approve. |
| D6 | Role lists differ: prompt has Organization Administrator and Inventory Manager; PRD has Franchise admin and Accountant. | Permission-based roles. Seed the union of both lists; Accountant is read/export by default. |
| D7 | PRD 16 starts with 1-2 weeks of operator interviews; the prompt's Phase 0 has none. | Run interviews alongside Phase 1. Gate Phase 2 (pricing, statuses) on their findings. |

## B. Defects found in the PRD schema (fix before the first migration)

| ID | Problem | Fix |
|---|---|---|
| S1 | `memberships` holds one `role_id` per user per tenant, but PRD 5 allows different roles per branch. | Move role assignment to `membership_roles(membership_id, role_id, branch_id NULL = all branches)`. |
| S2 | `payments` and `expenses` have no cash shift link, so cash close cannot reconcile. | Add `cash_shift_id`, required for cash tender; add `cash_movements` for cash-in/out. |
| S3 | `payments.status` is mutable although payments are meant to be append-only. | Insert-only `payments`; voids, confirmations and failures go to `payment_events`. |
| S4 | `payments` assumes an order; wallet top-ups and deposits on bookings have none. | `order_id` nullable; add `payment_allocations`. |
| S5 | "Preserve source booking" is required, but `orders` has no `booking_id`. | Add `orders.booking_id` (unique, nullable). |
| S6 | Outbox, idempotency keys, consent history, add-on charges and document numbering have no tables. | Add `outbox_events`, `idempotency_keys`, `consent_records`, `order_charges`, `number_sequences`. |
| S7 | Appendix B uses `rewash`; the status list in 4.2 omits it. `on_hold` returns to the "previous stage" with nowhere to store it. | Add `rewash`; add `orders.held_from_status`. |
| S8 | `webhook_events` states no unique constraint. | `UNIQUE (provider, external_event_id)`. |
| S9 | `organizations` is listed twice. | Keep one definition. |

## C. Changes outside the PRD

| ID | Finding | Effect |
|---|---|---|
| E1 | Meta's Messenger docs state that the CONFIRMED_EVENT_UPDATE, ACCOUNT_UPDATE and POST_PURCHASE_UPDATE tags return errors from 27 April 2026. | Order updates outside the 24-hour window need approved utility templates (or paid marketing messages). Verify on a test Page. |
| E2 | A secondary source (regfollower.com, 23 December 2026) reports BIR RMC 123-2026 moved the e-invoicing deadline for covered taxpayers to 30 April 2027. | Confirm on the BIR site and with a CPA. No compliance claim in MVP. |

Links:
- https://developers.facebook.com/documentation/business-messaging/messenger-platform/send-messages
- https://regfollower.com/philippines-bir-extends-mandatory-electronic-invoicing-deadline-to-april-2027
