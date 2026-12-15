-- Pre-filling forms in the supplier portal with AI: the server records what was read in ai_extractions as
-- system (a supplier contact is no member and may not insert there itself). Members read it as before.
create policy system_insert on public.ai_extractions for insert with check (public.is_system());
