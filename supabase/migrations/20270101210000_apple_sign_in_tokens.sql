-- Sign in with Apple refresh tokens, kept only so they can be revoked when an account is deleted
-- (Apple requires it). Written by the apple-sign-in function, read and cleared by delete-account.
-- Server only: row level security is on with no policies, and the app's roles have no access.
create table if not exists public.apple_sign_in_tokens (
  user_id uuid primary key references auth.users (id) on delete cascade,
  refresh_token text not null,
  updated_at timestamptz not null default now()
);

alter table public.apple_sign_in_tokens enable row level security;
revoke all on table public.apple_sign_in_tokens from public, anon, authenticated;
