# Laundry AI: Changelog

## Unreleased (Phase 1)
- Core tables for businesses, branches, memberships and roles, with row level security.
- Sign-in, sign-out and a business dashboard.
- Owners and organization admins can add, rename, deactivate and reactivate branches.
- GitHub checks: lint, build and database isolation tests on every push.
- Owners create staff accounts (username and temporary password), disable them and reset passwords.
- Activity log of branch, staff and role changes (owners and organization admins).
- Trial plan limits: 2 active branches, 10 staff accounts (placeholders).

- Phase 2: customer records with search, addresses, notes and duplicate checks.

- Price list per business, with optional branch prices, weight limits and starting prices.

- Separate prices per branch; branch managers can edit their own branch only.

- Orders: per-branch prices, load suggestions, order numbers, status history and a printable ticket.

- Ticket search, branch contact numbers, and a status message staff can text or copy.

- Separate customer list for each branch; branch staff see only their own.

- Mobile number required for customers; call and text links; promotion list of customers who opted in.

- Text all through Semaphore (needs the shop's API key; not yet tested with the real service), with a send log and a do-not-text flag.

- Branch home pages: customers, orders and prices open from a branch. Branch managers, cashiers and laundry staff work fully in their branch, including its prices; only owners and organization admins cancel orders.

- Owner-only price changes; walk-in sign-up by cell number; added-by name; order timing; daily branch summary with red and green status.

- A customer belongs only to the branch that added them.

- Payments (upfront, partial or at pickup), owner-only voids, and daily to yearly reports. No one can release an order that is not fully paid. New orders record Paid now or Collect on pickup/delivery.
- The same cell number can be registered at each branch, as separate records.

- Reports: previous and next date, totals collected and to be collected. The Today block was removed from the branch page.

- Orders page: summary by date received, with undelivered orders over 2 days marked late.

- Pickup bookings with booking and confirmation texts; first pickup free, then the branch fee, with a free promo switch.

- Messenger menu bot: branch first, prices, pickup requests for staff approval, order tracking, talk to staff. Not yet connected to Meta.

## Not built yet
- Rider assignment, delivery schedule limits.
- Expenses, cash drawer count and profit.
- Privacy notice shown to customers.
- Automatic SMS or Messenger updates, and a page where customers check a ticket themselves.
- Payments (Phase 4): an order can be marked claimed without recording payment. Discounts, editing an order, combining machine sizes in one suggestion.
- Before pilot: registering a new business, privacy notice and consent records, data erasure requests (the activity log also holds customer details).
- Editing or removing a saved address.
- Changing a staff member's role or branch; recording a reason for a change; online changing of plan limits.
- Choosing between businesses when one user belongs to several (the first is used).
- Before launch: turn off public sign-up in Supabase, and rate-limit sign-in.
