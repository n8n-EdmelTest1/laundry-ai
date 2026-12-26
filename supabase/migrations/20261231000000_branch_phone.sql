-- Contact number customers can call about their ticket.
alter table public.branches
  add column phone text not null default '' check (phone ~ '^[0-9+() -]{0,30}$');
