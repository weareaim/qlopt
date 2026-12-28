-- Supplier documents for goods:
--   the self-assessment food defence and food fraud is only asked when the supplier specification says the
--   supplier has no GFSI certificate (required_when no_gfsi, see specConditions), also for additives;
--   the supplier audit report is no longer asked: the customer audits when chosen under Informatieblad 64.
-- Outsourced production keeps the audit. Documents already delivered stay as they are.
-- Changes the copy of the standard set of every organisation; types an organisation tied to another
-- condition or group itself are left alone.
do $$
declare was_system text := coalesce(current_setting('app.system', true), '');
begin
  perform set_config('app.system', 'on', true);

  update public.supplier_document_types set
    required = false,
    required_when = 'no_gfsi',
    supplier_types = case
      when 'raw_material' = any (supplier_types) and not 'auxiliary' = any (supplier_types)
        then array_append(supplier_types, 'auxiliary')
      else supplier_types end
  where key = 'self_assessment' and alt_group = 'Food safety assurance' and required_when is null;

  update public.supplier_document_types set
    supplier_types = array_remove(array_remove(supplier_types, 'raw_material'), 'auxiliary')
  where key = 'supplier_audit' and alt_group = 'Food safety assurance'
    and supplier_types && array['raw_material', 'auxiliary'];

  perform set_config('app.system', was_system, true);
end $$;
