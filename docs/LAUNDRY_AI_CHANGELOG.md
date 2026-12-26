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

## Not built yet
- Automatic SMS or Messenger updates, and a page where customers check a ticket themselves.
- Payments (Phase 4): an order can be marked claimed without recording payment. Discounts, editing an order, combining machine sizes in one suggestion.
- Before pilot: registering a new business, privacy notice and consent records, data erasure requests (the activity log also holds customer details).
- Editing or removing a saved address.
- Changing a staff member's role or branch; recording a reason for a change; online changing of plan limits.
- Choosing between businesses when one user belongs to several (the first is used).
- Before launch: turn off public sign-up in Supabase, and rate-limit sign-in.
