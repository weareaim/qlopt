-- Machine validation: who fills in which question, and which questions are required (Jan's machine app).
-- Fields, classification questions and checks in the template can carry "roles" (keys of the sign-off
-- disciplines) and "required". Roles are a guide and a filter in the dossier. Required is a release rule:
--   a required field needs a value;
--   a required classification question needs an answer, unless an earlier question already set the class;
--   a required check of a group that applies to the class needs a remark or an attachment as evidence.
-- Same rules as missingRequired in src/domain/machine-validation.ts.

create or replace function public.mv_required_missing(t jsonb, f jsonb, d jsonb, c jsonb, cls text)
returns int language sql immutable set search_path = public as $$
  with deciding as (
    select min(x.n) as n
    from jsonb_array_elements(coalesce(t->'questions', '[]')) with ordinality as x(q, n)
    where d->>(x.q->>'key') = 'true'
  )
  select (
    select count(*)::int
    from jsonb_array_elements(coalesce(t->'fields', '[]')) x
    where (x->>'required')::boolean is true
      and coalesce(trim(coalesce(f, '{}')->>(x->>'key')), '') = ''
  ) + (
    select count(*)::int
    from jsonb_array_elements(coalesce(t->'questions', '[]')) with ordinality as x(q, n), deciding
    where (x.q->>'required')::boolean is true
      and (deciding.n is null or x.n <= deciding.n)
      and coalesce(d->>(x.q->>'key'), '') not in ('true', 'false')
  ) + (
    select count(*)::int
    from jsonb_array_elements(coalesce(t->'groups', '[]')) g, jsonb_array_elements(coalesce(g->'items', '[]')) i
    where public.mv_applies(g, cls)
      and (i->>'required')::boolean is true
      and coalesce(trim(c->(i->>'key')->>'evidence'), '') = ''
      and coalesce(jsonb_array_length(case when jsonb_typeof(c->(i->>'key')->'files') = 'array'
                                           then c->(i->>'key')->'files' end), 0) = 0
  );
$$;

-- Runs after the trigger "guard" (alphabetical), which keeps the template and sets the class.
create or replace function public.machine_validation_required_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.status in ('released', 'conditional') and old.status is distinct from new.status
     and public.mv_required_missing(new.template, new.fields, new.decision, new.checks, new.risk_class) > 0 then
    raise exception 'Fill in every required question before release';
  end if;
  return new;
end $$;

create trigger guard_required before update on public.machine_validations
  for each row execute function public.machine_validation_required_guard();
