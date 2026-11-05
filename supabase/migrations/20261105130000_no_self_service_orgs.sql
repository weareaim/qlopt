-- Accounts are created by an administrator (Settings, People), never by signing up.
-- So nobody may start a new organisation from the app any more.
revoke execute on function public.bootstrap_organization(text, text) from authenticated, anon, public;
