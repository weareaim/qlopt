-- Hourly run of the quality agent through pg_cron + pg_net.
-- The secret is read from Supabase Vault at run time, so it never appears in the cron command.
-- One-time setup after deploy (as database owner):
--   select vault.create_secret('<same value as AGENT_CRON_SECRET>', 'agent_cron_secret');
--   select public.schedule_quality_agent('https://<your-app-domain>');
create extension if not exists pg_cron;
create extension if not exists pg_net;

create or replace function public.schedule_quality_agent(app_url text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if app_url !~ '^https://' then raise exception 'Use the https address of the published app'; end if;
  perform cron.unschedule(jobid) from cron.job where jobname = 'quality-agent-hourly';
  perform cron.schedule(
    'quality-agent-hourly',
    '7 * * * *',
    format(
      $cmd$select net.http_post(
        url := %L,
        headers := jsonb_build_object(
          'content-type', 'application/json',
          'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'agent_cron_secret')
        ),
        body := '{}'::jsonb,
        timeout_milliseconds := 30000
      )$cmd$,
      rtrim(app_url, '/') || '/api/agent/run'
    )
  );
end $$;

revoke all on function public.schedule_quality_agent(text) from public, anon, authenticated;
