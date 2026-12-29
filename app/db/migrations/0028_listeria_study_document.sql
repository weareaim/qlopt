-- The shelf-life study on Listeria as a document per article. It is only asked when the decision tree of the
-- article reaches step 5 (required_when listeria_study, see studyArticles in src/domain/listeria.ts). A missing
-- report is a task for the supplier but does not stop deliveries (stopsDelivery in supplier-dossier.ts).
-- Added to every organisation that already has the standard set; new ones get it from the templates.
do $$
declare was_system text := coalesce(current_setting('app.system', true), '');
begin
  perform set_config('app.system', 'on', true);
  insert into public.supplier_document_types
    (organization_id, key, name, scope, supplier_types, validity_months, required, required_when, description, sort)
  select distinct t.organization_id, 'listeria_study', 'Shelf-life study Listeria monocytogenes', 'article',
    array['raw_material', 'auxiliary', 'trade'], 36, false, 'listeria_study',
    'Predictive model, historical data or challenge test showing that Listeria stays at or below 100 cfu/g during the shelf life. With the parts of §5.3 of the NVWA handbook food microbiology.',
    215
  from public.supplier_types t
  on conflict (organization_id, key) do nothing;
  perform set_config('app.system', was_system, true);
end $$;
