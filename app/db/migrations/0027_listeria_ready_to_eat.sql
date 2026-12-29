-- The Listeria assessment is only for ready-to-eat foods (Regulation (EC) 2073/2005, annex I, categories 1.1 to
-- 1.3). supplier_articles.ready_to_eat: false = no assessment, true = step 1 of the tree is answered,
-- null = not known yet, step 1 asks. The same as listeriaApplies and evaluateListeria in src/domain/listeria.ts.
do $$
declare was_system text := coalesce(current_setting('app.system', true), '');
begin
  perform set_config('app.system', 'on', true);
  alter table public.supplier_articles add column ready_to_eat boolean;
  -- What QA already decided stays decided.
  update public.supplier_articles set ready_to_eat = (listeria_outcome <> 'not_rte')
  where listeria_outcome is not null;
  perform set_config('app.system', was_system, true);
end $$;

create or replace function public.listeria_evaluate(a public.supplier_articles)
returns text language plpgsql stable security definer set search_path = public as $$
declare
  ans jsonb;
  q text;
  growth_blocked boolean;
begin
  select coalesce(jsonb_object_agg(question_key, value), '{}') into ans
  from public.listeria_answers where article_id = a.id;
  if a.ready_to_eat is not null then
    ans := ans || jsonb_build_object('reduction', not a.ready_to_eat);
  end if;
  foreach q in array array['reduction', 'heat', 'infant'] loop
    if not ans ? q then return 'incomplete'; end if;
    if (ans ->> q)::boolean then
      return case q when 'reduction' then 'not_rte' when 'heat' then 'footnote4' else 'category_1_1' end;
    end if;
  end loop;
  growth_blocked := (a.shelf_life_days is not null and a.shelf_life_days < 5)
    or (a.ph is not null and a.ph <= 4.4)
    or (a.aw is not null and a.aw <= 0.92)
    or (a.ph is not null and a.aw is not null and a.ph <= 5.0 and a.aw <= 0.94)
    or coalesce((ans ->> 'frozen')::boolean, false)
    or coalesce((ans ->> 'no_growth')::boolean, false);
  if growth_blocked then return 'no_growth'; end if;
  if a.shelf_life_days is null then return 'incomplete'; end if;
  if not ans ? 'study' then return 'incomplete'; end if;
  return case when (ans ->> 'study')::boolean then 'study_ok' else 'not_assured' end;
end $$;

-- "Not ready-to-eat" takes the article out of the assessment, so it needs the same permission as deciding the
-- outcome. A changed value makes an earlier decision void. Runs before listeria_guard (triggers go by name).
create or replace function public.supplier_article_ready_to_eat_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.is_system() then return new; end if;
  if tg_op = 'UPDATE' then
    if new.ready_to_eat is not distinct from old.ready_to_eat then return new; end if;
    new.listeria_outcome := null;
  end if;
  if new.ready_to_eat is false and not public.has_permission(new.organization_id, 'suppliers.approve') then
    raise exception 'Only someone who may approve suppliers can mark an article as not ready-to-eat';
  end if;
  return new;
end $$;

create trigger aa_ready_to_eat before insert or update on public.supplier_articles
  for each row execute function public.supplier_article_ready_to_eat_guard();
