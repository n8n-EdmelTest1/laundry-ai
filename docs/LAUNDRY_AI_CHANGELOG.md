# Laundry AI: Changelog

## Unreleased (Phase 1)
- Core tables for businesses, branches, memberships and roles, with row level security.
- Sign-in, sign-out and a business dashboard.
- Owners and organization admins can add, rename, deactivate and reactivate branches.
- GitHub checks: lint, build and database isolation tests on every push.
- Owners create staff accounts (username and temporary password), disable them and reset passwords.
- Activity log of branch, staff and role changes (owners and organization admins).
- Trial plan limits: 2 active branches, 10 staff accounts (placeholders).

## Not built yet
- Changing a staff member's role or branch; recording a reason for a change; online changing of plan limits.
- Choosing between businesses when one user belongs to several (the first is used).
- Before launch: turn off public sign-up in Supabase, and rate-limit sign-in.
