-- Database tests for the Postgres schema (db/migrations), run as the database owner on an empty database:
--   for f in db/migrations/*.sql; do psql -v ON_ERROR_STOP=1 -f $f; done; psql -f db/tests.sql
--   select * from _results where not ok;   -- should return no rows
-- Everything runs as the one database user (the owner), as on Cubli: RLS is forced. User requests set
-- request.jwt.claim.sub; the agent sets request.jwt.claims = {"role":"service_role"} (src/server/db.ts).
\set ON_ERROR_STOP 1
insert into auth.users values ('11111111-1111-1111-1111-111111111111','eva@x.test'),('22222222-2222-2222-2222-222222222222','sara@x.test'),('33333333-3333-3333-3333-333333333333','other@y.test'),('44444444-4444-4444-4444-444444444444','tom@x.test');
create table public._results (name text, ok boolean, detail text);

-- helper to run a statement and record whether it failed as expected
create function public._expect_fail(name text, stmt text) returns void language plpgsql as $$
begin
  begin execute stmt; insert into public._results values (name, false, 'did not fail');
  exception when others then insert into public._results values (name, true, sqlerrm); end;
end $$;
create function public._expect_ok(name text, stmt text) returns void language plpgsql as $$
begin
  begin execute stmt; insert into public._results values (name, true, 'ok');
  exception when others then insert into public._results values (name, false, sqlerrm); end;
end $$;

-- Eva bootstraps the organisation (admin)
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111', false);
-- Organisations are created by the server as system (app.system = on).
select set_config('app.system','on', false);
select public.bootstrap_organization('Northfield Foods', 'Eva Lindqvist') as org \gset
select set_config('app.system','', false);
insert into public.people (organization_id, user_id, full_name, email, role_key) values
 (:'org','22222222-2222-2222-2222-222222222222','Sara Moreau','sara@x.test','production'),
 (:'org','44444444-4444-4444-4444-444444444444','Tom Becker','tom@x.test','quality_coordinator');
insert into public.actions (organization_id, title, owner_id, food_safety, root_cause_required) select :'org', 'Fix gasket', id, true, true from public.people where full_name='Eva Lindqvist';
insert into public.holds (organization_id, item, batch, reason) values (:'org','Soup','B-1','CCP deviation');
insert into public.control_points (organization_id, code, name, type, limit_min, unit) values (:'org','CCP 1','Cooking','CCP',75,'°C');
insert into public.documents (organization_id, code, title, section) values (:'org','PR-07','Cleaning','Procedures');
insert into public.document_versions (organization_id, document_id, version, change_reason, body, status, submitted_by)
  select :'org', id, '1', 'First issue', 'text', 'in_review', 'Eva Lindqvist' from public.documents where code='PR-07';
insert into public._results select 'numbering', number = 'ACT-' || extract(year from now())::int || '-001', number from public.actions;
select public._expect_fail('action needs root cause and preventive action', $$update public.actions set status='in_review', action_taken='done'$$);
update public.actions set root_cause='worn', preventive_action='check monthly', action_taken='replaced', status='in_review';
select public._expect_fail('owner cannot verify own action', $$update public.actions set status='closed'$$);
select public._expect_fail('author cannot approve own document', $$update public.document_versions set status='approved'$$);
select public._expect_fail('hold decision needs a note', $$update public.holds set status='released'$$);
select public._expect_ok('quality manager role (admin) releases with note', $$update public.holds set status='released', decision_note='Checked, fine'$$);
insert into public._results select 'decided_by set by database', decided_by='Eva Lindqvist', decided_by from public.holds;
insert into public.holds (organization_id, item, batch, reason) values (:'org','Sauce','B-2','Labelling error');

-- Sara (production) can record, but not decide or verify
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222', false);
insert into public._results select 'production reads org data', count(*) = 2, count(*)::text from public.holds;
select public._expect_fail('production cannot release a hold', $$update public.holds set status='released', decision_note='x' where batch='B-2'$$);
select public._expect_fail('production cannot change the HACCP register', $$insert into public.control_points (organization_id, code, name, type) select organization_id, 'CCP 9','Cook','CCP' from public.people limit 1$$);
select public._expect_ok('production can record a measurement', $$insert into public.measurements (organization_id, control_point_id, batch, value, measured_by) select organization_id, id, 'B-1', 80, 'Sara Moreau' from public.control_points limit 1$$);
select public._expect_fail('production cannot change roles', $$insert into public.roles (organization_id, key, name) select organization_id,'x','x' from public.people limit 1$$);
select count(*) as audit_before from public.audit_log \gset
delete from public.audit_log;
insert into public._results select 'nobody deletes audit history', count(*) = :audit_before, count(*)::text from public.audit_log;

-- Tom (coordinator, not owner) verifies Eva's action; Tom cannot approve documents
select set_config('request.jwt.claim.sub','44444444-4444-4444-4444-444444444444', false);
select public._expect_ok('another verifier closes the action', $$update public.actions set status='closed'$$);
insert into public._results select 'verified_by set by database', verified_by='Tom Becker', verified_by from public.actions;
select public._expect_fail('coordinator cannot approve documents', $$update public.document_versions set status='approved'$$);
insert into public.document_versions (organization_id, document_id, version, change_reason, body, status)
  select organization_id, document_id, '2', 'Tom edits', 'new text', 'draft' from public.document_versions where version = '1';

-- Eva submits Tom's draft; Tom wrote it, Eva submitted it: neither may approve
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111', false);
update public.document_versions set status='in_review', submitted_by='Eva Lindqvist' where version='2';
select public._expect_fail('submitter cannot approve', $$update public.document_versions set status='approved' where version='2'$$);
insert into public._results select 'editor recorded as author', 'Tom Becker' = any(authors), array_to_string(authors, ',') from public.document_versions where version='2';

-- Machine validation: class from the answers, release only when complete, sign-offs in your own name
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111', false);
insert into public.equipment (organization_id, code, name, kind) values (:'org','MACH-01','Slicer line 2','Machine');
insert into public.machine_validations (organization_id, title, equipment_id, template, decision)
  select :'org', 'New slicer', id,
  '{"questions":[{"key":"ccp","class":"A"},{"key":"contact","class":"B"},{"key":"same","class":"C"}],
    "groups":[{"key":"release","items":[{"key":"release.id"}]},{"key":"food","classes":["A","B"],"items":[{"key":"food.fcm"}]}],
    "signoffs":[{"key":"qa"},{"key":"board","classes":["A"]}]}',
  '{"ccp":false,"contact":true}'
  from public.equipment where code='MACH-01';
insert into public._results select 'machine validation numbering year first', number = extract(year from now())::int || '-MV-001', number from public.machine_validations;
insert into public._results select 'risk class follows the first yes', risk_class = 'B', coalesce(risk_class,'null') from public.machine_validations;
update public.machine_validations set risk_class = 'C';
insert into public._results select 'risk class cannot be set by hand', risk_class = 'B', coalesce(risk_class,'null') from public.machine_validations;
select public._expect_fail('release needs the QA conclusion', $$update public.machine_validations set status='released'$$);
select public._expect_fail('release needs every required check', $$update public.machine_validations set status='released', qa_conclusion='Fine'$$);
update public.machine_validations set checks = '{"release.id":{"status":"ok"},"food.fcm":{"status":"nok"}}';
select public._expect_fail('release needs the required sign-offs', $$update public.machine_validations set status='released', qa_conclusion='Fine'$$);

select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222', false);
select public._expect_ok('production can sign a discipline', $$insert into public.machine_validation_signoffs (organization_id, validation_id, discipline, person_name) select organization_id, id, 'qa', 'Someone Else' from public.machine_validations$$);
insert into public._results select 'sign-off is in the name of who is signed in', person_name = 'Sara Moreau', person_name from public.machine_validation_signoffs;
select public._expect_fail('unknown discipline cannot be signed', $$insert into public.machine_validation_signoffs (organization_id, validation_id, discipline) select organization_id, id, 'nope' from public.machine_validations$$);
select public._expect_fail('production cannot release a machine', $$update public.machine_validations set status='conditional', qa_conclusion='x', release_conditions='y'$$);

select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111', false);
select public._expect_fail('only the signer withdraws a sign-off', $$delete from public.machine_validation_signoffs$$);
insert into public._results select 'sign-off still there', count(*) = 1, count(*)::text from public.machine_validation_signoffs;
select public._expect_fail('a NOK blocks a plain release', $$update public.machine_validations set status='released', qa_conclusion='Fine'$$);
update public.machine_validations set checks = '{"release.id":{"status":"ok"},"food.fcm":{"status":"ok"}}';
insert into public.actions (organization_id, title, source_type, source_id) select organization_id, 'Fit guard', 'machine_validations', id from public.machine_validations;
select public._expect_fail('an open action blocks a plain release', $$update public.machine_validations set status='released', qa_conclusion='Fine'$$);
select public._expect_fail('release under conditions needs the conditions', $$update public.machine_validations set status='conditional', qa_conclusion='Fine'$$);
select public._expect_ok('release under conditions', $$update public.machine_validations set status='conditional', qa_conclusion='Fine', release_conditions='Guard fitted before week 3'$$);
insert into public._results select 'release decided by the database', decided_by = 'Eva Lindqvist' and decided_at is not null, coalesce(decided_by,'null') from public.machine_validations;
select public._expect_fail('a decided validation is closed', $$update public.machine_validations set title='Changed'$$);
select public._expect_fail('no sign-offs after the decision', $$insert into public.machine_validation_signoffs (organization_id, validation_id, discipline) select organization_id, id, 'board' from public.machine_validations$$);
select public._expect_fail('a decided validation cannot be deleted', $$delete from public.machine_validations$$);

-- Machine validation: required fields, questions and checks (0023)
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111', false);
insert into public.machine_validations (organization_id, title, template, decision, checks)
  values (:'org', 'Required parts',
  '{"fields":[{"key":"serial","required":true,"roles":["technical"]},{"key":"note"}],
    "questions":[{"key":"ccp","class":"A","required":true},{"key":"same","class":"C"},{"key":"late","class":"C","required":true}],
    "groups":[{"key":"release","items":[{"key":"release.id","required":true},{"key":"release.other"}]}],
    "signoffs":[{"key":"qa"}]}',
  '{"same":true}', '{"release.id":{"status":"ok"},"release.other":{"status":"ok"}}');
insert into public.machine_validation_signoffs (organization_id, validation_id, discipline)
  select organization_id, id, 'qa' from public.machine_validations where title = 'Required parts';
select public._expect_fail('a required question before the deciding one needs an answer', $$update public.machine_validations set status='released', qa_conclusion='Fine', fields='{"serial":"SN 1"}', checks='{"release.id":{"status":"ok","evidence":"Label photo"},"release.other":{"status":"ok"}}' where title = 'Required parts'$$);
update public.machine_validations set decision = '{"ccp":false,"same":true}' where title = 'Required parts';
select public._expect_fail('a required field needs a value', $$update public.machine_validations set status='released', qa_conclusion='Fine', fields='{"serial":" "}', checks='{"release.id":{"status":"ok","evidence":"Label photo"},"release.other":{"status":"ok"}}' where title = 'Required parts'$$);
select public._expect_fail('a required check needs evidence', $$update public.machine_validations set status='released', qa_conclusion='Fine', fields='{"serial":"SN 1"}' where title = 'Required parts'$$);
select public._expect_ok('an attachment counts as evidence; a question after the class is not needed', $$update public.machine_validations set status='released', qa_conclusion='Fine', fields='{"serial":"SN 1"}', checks='{"release.id":{"status":"ok","files":[{"path":"x","name":"x.pdf","size":1,"mime":null}]},"release.other":{"status":"ok"}}' where title = 'Required parts'$$);

-- Hazard analysis of raw materials: outcome and relevance follow the method; nothing is deleted
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111', false);
insert into public.product_groups (organization_id, code, name) values (:'org', 'PLUIM', 'Poultry meat');
select public._expect_fail('product group codes are unique per organisation', format($$insert into public.product_groups (organization_id, code, name) values (%L, 'pluim', 'Other')$$, :'org'));
insert into public.hazards (organization_id, product_group_id, name, category, likelihood, severity)
  select :'org', id, 'Salmonella', 'microbiological', 2, 2 from public.product_groups where code='PLUIM';
insert into public.hazards (organization_id, product_group_id, name, category, likelihood, severity)
  select :'org', id, 'Glass', 'physical', 1, 2 from public.product_groups where code='PLUIM';
insert into public._results select 'outcome from likelihood x severity', risk_level = 'medium' and relevant and risk_raw = '2 x 2 = 4', risk_level || ' ' || relevant from public.hazards where name='Salmonella';
insert into public._results select 'low outcome is not secured', risk_level = 'low' and not relevant, risk_level || ' ' || relevant from public.hazards where name='Glass';
select public._expect_fail('likelihood stays within the scale', $$update public.hazards set likelihood = 4 where name='Glass'$$);
select public._expect_fail('an outcome set by hand needs a reason', $$update public.hazards set risk_source='manual', risk_level='high' where name='Glass'$$);
update public.hazards set risk_source='manual', risk_level='high', risk_raw='Glass lamps above open product' where name='Glass';
insert into public._results select 'outcome set by hand decides relevance', risk_level = 'high' and relevant, risk_level || ' ' || relevant from public.hazards where name='Glass';
update public.hazards set relevant = false where name='Salmonella';
insert into public._results select 'relevance cannot be set apart from the outcome', relevant, relevant::text from public.hazards where name='Salmonella';
insert into public.hazard_methods (organization_id, scale, medium_from, high_from, secure_levels) values (:'org', 3, 5, 7, array['medium','high']);
insert into public._results select 'a new method re-applies to the register', risk_level = 'low' and not relevant, risk_level || ' ' || relevant from public.hazards where name='Salmonella';
insert into public._results select 'a hand-set outcome survives a method change', risk_level = 'high', risk_level from public.hazards where name='Glass';
delete from public.hazards where name='Salmonella';
insert into public._results select 'hazards are not deleted', count(*) = 2, count(*)::text from public.hazards;
update public.hazards set archived_at = now() where name='Salmonella';
insert into public._results select 'archiving records who', archived_by = 'Eva Lindqvist', coalesce(archived_by,'null') from public.hazards where name='Salmonella';
select public._expect_fail('a hazard stays in its product group', format($$update public.hazards set product_group_id = (select id from public.product_groups where code='PLUIM') where false or name = 'nothing'; insert into public.product_groups (organization_id, code, name) values (%L, 'RUND', 'Beef'); update public.hazards set product_group_id = (select id from public.product_groups where code='RUND') where name='Glass'$$, :'org'));
insert into public.hazard_imports (organization_id, file_name) values (:'org', 'G&R v1.xlsx'), (:'org', 'G&R v2.xlsx');
insert into public._results select 'import versions are numbered', string_agg(version::text, ',' order by version) = '1,2', string_agg(version::text, ',' order by version) from public.hazard_imports;
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222', false);
insert into public._results select 'production reads the register', count(*) = 2, count(*)::text from public.hazards;
update public.hazards set rationale = 'changed by production' where name='Glass';
insert into public._results select 'production cannot change the register', rationale is null, coalesce(rationale,'null') from public.hazards where name='Glass';
select public._expect_fail('production cannot add product groups', format($$insert into public.product_groups (organization_id, code, name) values (%L, 'X', 'X')$$, :'org'));

-- Supplier core: document versions, review, certificates follow from approved documents
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111', false);
insert into public.supplier_types (organization_id, key, name) values (:'org', 'raw_material', 'Raw materials');
insert into public.supplier_document_types (organization_id, key, name, scope, supplier_types, validity_months, is_certificate, alt_group)
  values (:'org', 'gfsi_certificate', 'GFSI certificate', 'supplier', '{raw_material}', null, true, 'Assurance'),
         (:'org', 'supplier_specification', 'Supplier specification', 'supplier', '{raw_material}', 36, false, null),
         (:'org', 'product_specification', 'Product specification', 'article', '{raw_material}', 36, false, null);
insert into public.suppliers (organization_id, name, kind, supplier_types) values (:'org', 'Hof Poultry', 'Raw material', '{raw_material}');
insert into public.files (path, organization_id, name, size, data) values (:'org' || '/supplier-documents/a/brc.pdf', :'org', 'brc.pdf', 3, 'abc');
insert into public.supplier_documents (organization_id, supplier_id, type_key, file_path, file_name, status, reviewed_by)
  select :'org', id, 'gfsi_certificate', :'org' || '/supplier-documents/a/brc.pdf', 'brc.pdf', 'approved', 'Nobody' from public.suppliers where name='Hof Poultry';
insert into public._results select 'a new document version waits for review', status = 'submitted' and reviewed_by is null and version = 1, status || ' v' || version from public.supplier_documents;
select public._expect_fail('a document needs a file or a form', $$insert into public.supplier_documents (organization_id, supplier_id, type_key) select organization_id, id, 'gfsi_certificate' from public.suppliers where name='Hof Poultry'$$);
select public._expect_fail('an article document needs an article', $$insert into public.supplier_documents (organization_id, supplier_id, type_key, form_data) select organization_id, id, 'product_specification', '{}' from public.suppliers where name='Hof Poultry'$$);
select public._expect_fail('an approved certificate needs its expiry date', $$update public.supplier_documents set status='approved'$$);
select public._expect_fail('a rejection needs a reason', $$update public.supplier_documents set status='rejected'$$);
update public.supplier_documents set status='approved', valid_until='2027-06-30', scheme='BRCGS Food Safety';
insert into public._results select 'certificates follow from approved documents', certificates = '[{"scheme": "BRCGS Food Safety", "valid_until": "2027-06-30"}]'::jsonb, certificates::text from public.suppliers where name='Hof Poultry';
insert into public._results select 'review recorded by the database', reviewed_by = 'Eva Lindqvist' and reviewed_at is not null, coalesce(reviewed_by,'null') from public.supplier_documents;
select public._expect_fail('a reviewed version cannot be changed', $$update public.supplier_documents set valid_until='2030-01-01'$$);
insert into public.supplier_documents (organization_id, supplier_id, type_key, form_data)
  select :'org', id, 'supplier_specification', '{"answers": 1}' from public.suppliers where name='Hof Poultry';
update public.supplier_documents set status='approved' where type_key='supplier_specification';
insert into public._results select 'approval without date is valid for the type validity', valid_until = (current_date + interval '36 months')::date, coalesce(valid_until::text,'null') from public.supplier_documents where type_key='supplier_specification';
insert into public._results select 'specification date follows the approved specification', specification_valid_until = (current_date + interval '36 months')::date, coalesce(specification_valid_until::text,'null') from public.suppliers where name='Hof Poultry';
insert into public.supplier_documents (organization_id, supplier_id, type_key, file_path, file_name)
  select :'org', id, 'gfsi_certificate', :'org' || '/supplier-documents/a/brc.pdf', 'brc v2.pdf' from public.suppliers where name='Hof Poultry';
insert into public._results select 'next upload is version 2', max(version) = 2, max(version)::text from public.supplier_documents where type_key='gfsi_certificate';
delete from public.supplier_documents;
insert into public._results select 'supplier documents are not deleted', count(*) = 3, count(*)::text from public.supplier_documents;
select public._expect_fail('allowing provisionally needs a reason', $$update public.suppliers set exception_reason='scarcity' where name='Hof Poultry'$$);
update public.suppliers set exception_reason='scarcity', exception_note='Only supplier of organic chicken' where name='Hof Poultry';
insert into public._results select 'provisional allowance records who', exception_by = 'Eva Lindqvist', coalesce(exception_by,'null') from public.suppliers where name='Hof Poultry';
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222', false);
select public._expect_ok('production can upload a supplier document', $$insert into public.supplier_documents (organization_id, supplier_id, type_key, form_data) select organization_id, id, 'gfsi_certificate', '{}' from public.suppliers where name='Hof Poultry'$$);
select public._expect_fail('production cannot approve a supplier document', $$update public.supplier_documents set status='approved', valid_until='2028-01-01' where version = 3$$);
select public._expect_fail('production cannot change document types', format($$insert into public.supplier_document_types (organization_id, key, name, scope) values (%L, 'x', 'x', 'supplier')$$, :'org'));

-- Phase 4: settings per organisation
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222', false);
select public._expect_fail('production cannot switch off form questions', format($$insert into public.form_settings (organization_id, form_key, hidden) values (%L, 'allergens', '{naam}')$$, :'org'));
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111', false);
insert into public.form_settings (organization_id, form_key, hidden) values (:'org', 'supplier_specification', '{beter_leven}');
insert into public._results select 'form settings carry who changed them', updated_by is not null, coalesce(updated_by, 'null') from public.form_settings;
select public._expect_ok('own machine validation checklist', format($$insert into public.machine_validation_templates (organization_id, template) values (%L, '{"groups":[],"questions":[]}')$$, :'org'));
select public._expect_fail('a checklist needs groups and questions', format($$update public.machine_validation_templates set template = '{"x":1}' where organization_id = %L$$, :'org'));

-- Phase 7: Listeria decision tree
insert into public.supplier_articles (organization_id, supplier_id, article_number, name, shelf_life_days)
  select :'org', id, 'L-1', 'Chicken salad', 10 from public.suppliers where name = 'Hof Poultry';
select id as art from public.supplier_articles where article_number = 'L-1' \gset
insert into public.listeria_answers (organization_id, article_id, question_key, value) values
  (:'org', :'art', 'reduction', false), (:'org', :'art', 'heat', false), (:'org', :'art', 'infant', false);
insert into public._results select 'tree: study still needed', public.listeria_evaluate(a) = 'incomplete', public.listeria_evaluate(a) from public.supplier_articles a where id = :'art';
select public._expect_fail('cannot decide an incomplete tree', format($$update public.supplier_articles set listeria_outcome = 'not_assured' where id = %L$$, :'art'));
insert into public.listeria_answers (organization_id, article_id, question_key, value) values (:'org', :'art', 'study', true);
select public._expect_fail('the outcome must follow from the answers', format($$update public.supplier_articles set listeria_outcome = 'no_growth' where id = %L$$, :'art'));
select public._expect_ok('QA decides the outcome', format($$update public.supplier_articles set listeria_outcome = 'study_ok' where id = %L$$, :'art'));
insert into public._results select 'decision records who decided', listeria_decided_by is not null, coalesce(listeria_decided_by, 'null') from public.supplier_articles where id = :'art';
update public.supplier_articles set ph = 4.2 where id = :'art';
insert into public._results select 'changed product information voids the decision', listeria_outcome is null and public.listeria_evaluate(a) = 'no_growth', coalesce(listeria_outcome, 'null') || ' ' || public.listeria_evaluate(a) from public.supplier_articles a where id = :'art';
update public.supplier_articles set listeria_outcome = 'no_growth' where id = :'art';
update public.listeria_answers set value = true where article_id = :'art' and question_key = 'heat';
insert into public._results select 'a changed answer voids the decision', listeria_outcome is null, coalesce(listeria_outcome, 'null') from public.supplier_articles where id = :'art';
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222', false);
select public._expect_fail('production cannot take an article out of the assessment', format($$update public.supplier_articles set ready_to_eat = false where id = %L$$, :'art'));
select public._expect_ok('production can mark an article as ready-to-eat', format($$update public.supplier_articles set ready_to_eat = true where id = %L$$, :'art'));
select public._expect_fail('production cannot decide Listeria', format($$update public.supplier_articles set listeria_outcome = 'footnote4' where id = %L$$, :'art'));
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111', false);

update public.listeria_answers set value = false where article_id = :'art' and question_key = 'heat';
delete from public.listeria_answers where article_id = :'art' and question_key = 'reduction';
insert into public._results select 'ready-to-eat answers step 1', public.listeria_evaluate(a) = 'no_growth', public.listeria_evaluate(a) from public.supplier_articles a where id = :'art';
update public.supplier_articles set listeria_outcome = 'no_growth' where id = :'art';
update public.supplier_articles set ready_to_eat = false where id = :'art';
insert into public._results select 'not ready-to-eat voids the decision', listeria_outcome is null and public.listeria_evaluate(a) = 'not_rte', coalesce(listeria_outcome, 'null') || ' ' || public.listeria_evaluate(a) from public.supplier_articles a where id = :'art';

-- Phase 7: audit and analysis frequency per product group, positions, API keys
insert into public.product_groups (organization_id, code, name) values (:'org', 'PG-T', 'Test group');
insert into public.supplier_product_groups (organization_id, supplier_id, product_group_id)
  select :'org', s.id, g.id from public.suppliers s, public.product_groups g where s.name = 'Hof Poultry' and g.code = 'PG-T';
select public._expect_fail('a frequency needs its rationale', $$update public.supplier_product_groups set analysis_frequency = 'quarterly'$$);
update public.supplier_product_groups set analysis_frequency = 'quarterly', frequency_rationale = 'Private label';
insert into public._results select 'frequency records who decided', frequency_decided_by is not null, coalesce(frequency_decided_by, 'null') from public.supplier_product_groups;
select public._expect_fail('an audit result needs its date', $$update public.supplier_product_groups set audit_result = 'approved'$$);
select public._expect_fail('a decided position needs its decision', format($$insert into public.positions (organization_id, key, title, status) values (%L, 'p1', 'Audit validity', 'decided')$$, :'org'));
insert into public.positions (organization_id, key, title, status, value) values (:'org', 'p1', 'Audit validity', 'decided', '3 years');
insert into public._results select 'positions record who decided', decided_by is not null, coalesce(decided_by, 'null') from public.positions where key = 'p1';
insert into public.api_keys (organization_id, name, prefix, hash) values (:'org', 'SAP', 'qk_test1', 'h1');
select public._expect_ok('a key can be revoked', $$update public.api_keys set revoked_at = now() where prefix = 'qk_test1'$$);
select public._expect_fail('a revoked key stays revoked', $$update public.api_keys set revoked_at = null where prefix = 'qk_test1'$$);
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222', false);
insert into public._results select 'production sees no API keys', count(*) = 0, count(*)::text from public.api_keys;
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111', false);

-- Supplier portal: a contact sees and adds only its own supplier's documents
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111', false);
insert into public.suppliers (organization_id, name, kind, supplier_types) values (:'org', 'Other Mill', 'Raw material', '{raw_material}');
insert into public.supplier_contacts (organization_id, supplier_id, full_name, email, user_id, invited_at)
  select :'org', id, 'Paula Hof', 'paula@hof.test', '55555555-5555-5555-5555-555555555555', now() from public.suppliers where name='Hof Poultry';
insert into public._results select 'staff cannot set a contact login', user_id is null and invited_at is null, coalesce(user_id::text,'null') from public.supplier_contacts;
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222', false);
select public._expect_fail('production cannot add supplier contacts', $$insert into public.supplier_contacts (organization_id, supplier_id, full_name, email) select organization_id, id, 'X', 'x@x.test' from public.suppliers where name='Other Mill'$$);
insert into auth.users values ('55555555-5555-5555-5555-555555555555','paula@hof.test');
select set_config('app.system','on', false);
update public.supplier_contacts set user_id = '55555555-5555-5555-5555-555555555555' where email='paula@hof.test';
insert into public.files (path, organization_id, name, size, data)
  select :'org' || '/supplier-documents/' || id || '/other.pdf', :'org', 'other.pdf', 3, 'abc' from public.suppliers where name='Other Mill';
select id as other_mill from public.suppliers where name='Other Mill' \gset
select id as paula_hof from public.supplier_contacts where email='paula@hof.test' \gset
select set_config('app.system','', false);
select set_config('request.jwt.claim.sub','55555555-5555-5555-5555-555555555555', false);
insert into public._results select 'contact without a chosen customer sees nothing', count(*) = 0, count(*)::text from public.suppliers;
select set_config('app.portal_contact', :'paula_hof', false);
insert into public._results select 'contact sees only its own supplier', count(*) = 1 and bool_and(name = 'Hof Poultry'), string_agg(name, ',') from public.suppliers;
insert into public._results select 'contact sees its supplier documents', count(*) = 4, count(*)::text from public.supplier_documents;
insert into public.listeria_answers (organization_id, article_id, question_key, value) values (:'org', :'art', 'frozen', false);
insert into public._results select 'a supplier answer is marked as the supplier''s', source = 'supplier' and answered_by = 'Paula Hof', source || ' ' || coalesce(answered_by,'') from public.listeria_answers where question_key = 'frozen';
insert into public._results select 'contact reads the document types', count(*) = 3, count(*)::text from public.supplier_document_types;
insert into public._results select 'contact is no member: no actions', count(*) = 0, count(*)::text from public.actions;
insert into public._results select 'contact is no member: no people', count(*) = 0, count(*)::text from public.people;
insert into public._results select 'contact is no member: no audit history', count(*) = 0, count(*)::text from public.audit_log;
insert into public._results select 'contact sees no other contacts', count(*) = 1, count(*)::text from public.supplier_contacts;
insert into public._results select 'contact sees no files of another supplier', count(*) = 0, count(*)::text from public.files where name = 'other.pdf';
select public._expect_ok('contact uploads into its own folder', format($$insert into public.files (path, organization_id, name, size, data) select %L || '/supplier-documents/' || id || '/new.pdf', %L, 'new.pdf', 3, 'abc' from public.suppliers where name='Hof Poultry'$$, :'org', :'org'));
select public._expect_fail('contact cannot upload into another supplier''s folder', format($$insert into public.files (path, organization_id, name, size, data) values (%L || '/supplier-documents/' || %L || '/x.pdf', %L, 'x.pdf', 3, 'abc')$$, :'org', :'other_mill', :'org'));
select public._expect_fail('contact cannot attach a file of another supplier', format($$insert into public.supplier_documents (organization_id, supplier_id, type_key, file_path, uploaded_via) select %L, id, 'supplier_specification', (select path from public.files where false union all select %L || '/supplier-documents/' || %L || '/other.pdf' limit 1), 'supplier' from public.suppliers where name='Hof Poultry'$$, :'org', :'org', :'other_mill'));
select public._expect_fail('contact cannot add documents of another supplier', format($$insert into public.supplier_documents (organization_id, supplier_id, type_key, form_data, uploaded_via) values (%L, %L, 'supplier_specification', '{}', 'supplier')$$, :'org', :'other_mill'));
select public._expect_fail('contact cannot upload elsewhere', format($$insert into public.files (path, organization_id, name, size, data) values (%L || '/maintenance/x/y.pdf', %L, 'y.pdf', 3, 'abc')$$, :'org', :'org'));
select public._expect_ok('contact adds a document version', format($$insert into public.supplier_documents (organization_id, supplier_id, type_key, file_path, file_name, status, uploaded_by, uploaded_via, reviewed_by) select %L, id, 'supplier_specification', (select path from public.files where name='new.pdf'), 'new.pdf', 'approved', 'Somebody', 'supplier', 'Somebody' from public.suppliers where name='Hof Poultry'$$, :'org'));
insert into public._results select 'a portal version waits for review in the contact''s name', status = 'submitted' and uploaded_by = 'Paula Hof' and reviewed_by is null, status || ' ' || uploaded_by from public.supplier_documents where file_name='new.pdf';
insert into public.supplier_documents (organization_id, supplier_id, type_key, form_data, uploaded_via) select :'org', id, 'supplier_specification', '{}', 'qa' from public.suppliers where name='Hof Poultry';
insert into public._results select 'a contact always uploads as supplier', bool_and(uploaded_via = 'supplier'), string_agg(uploaded_via, ',') from public.supplier_documents where uploaded_by = 'Paula Hof';
update public.supplier_documents set status='approved', valid_until='2030-01-01' where file_name='new.pdf';
insert into public._results select 'contact cannot review', status = 'submitted', status from public.supplier_documents where file_name='new.pdf';
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111', false);
insert into public._results select 'history names the contact', count(*) = 2, count(*)::text from public.audit_log where table_name='supplier_documents' and actor_name='Paula Hof (supplier)';
select public._expect_fail('a contact keeps its login address', $$update public.supplier_contacts set email='new@hof.test'$$);
update public.supplier_contacts set active = false;
select set_config('request.jwt.claim.sub','55555555-5555-5555-5555-555555555555', false);
insert into public._results select 'an inactive contact sees nothing', count(*) = 0, count(*)::text from public.supplier_documents;

-- Another organisation sees nothing of Northfield
select set_config('request.jwt.claim.sub','33333333-3333-3333-3333-333333333333', false);
select set_config('app.system','on', false);
select public.bootstrap_organization('Other Foods', 'Olga Other');
select set_config('app.system','', false);
insert into public._results select 'tenant isolation: actions', count(*) = 0, count(*)::text from public.actions;
insert into public._results select 'tenant isolation: audit', count(*) = 0 or bool_and(table_name is not null and organization_id <> :'org'), count(*)::text from public.audit_log;

-- One login, two customers: the portal works on the chosen one only
select id as other_org from public.organizations where name = 'Other Foods' \gset
select set_config('app.system','on', false);
update public.supplier_contacts set active = true where email='paula@hof.test';
insert into public.suppliers (organization_id, name, kind) values (:'other_org', 'Hof Poultry BV', 'Raw material');
insert into public.supplier_contacts (organization_id, supplier_id, full_name, email, user_id)
  select :'other_org', id, 'Paula Hof', 'paula@hof.test', '55555555-5555-5555-5555-555555555555' from public.suppliers where name='Hof Poultry BV';
select id as paula_other from public.supplier_contacts where organization_id = :'other_org' and email='paula@hof.test' \gset
insert into auth.users values ('66666666-6666-6666-6666-666666666666','someone@else.test');
insert into public.supplier_document_types (organization_id, key, name, scope, supplier_types, form) values (:'other_org', 'supplier_specification', 'Supplier specification', 'supplier', '{}', 'supplier_specification');
select set_config('app.system','', false);
select set_config('request.jwt.claim.sub','55555555-5555-5555-5555-555555555555', false);
select set_config('app.portal_contact', '', false);
insert into public._results select 'the choice lists both customers', count(*) = 2 and count(distinct organization_id) = 2, string_agg(organization_name, ',') from public.portal_choices();
select set_config('app.portal_contact', :'paula_other', false);
insert into public._results select 'chosen customer: only that supplier', count(*) = 1 and bool_and(name = 'Hof Poultry BV'), string_agg(name, ',') from public.suppliers;
insert into public._results select 'chosen customer: no documents of the other', count(*) = 0, count(*)::text from public.supplier_documents;
-- Forms: drafts, a submitted form, company details
insert into public.form_drafts (organization_id, supplier_id, type_key, data) select :'other_org', id, 'supplier_specification', '{"bedrijfstype":"Producent"}' from public.suppliers where name='Hof Poultry BV';
insert into public._results select 'contact keeps a draft in its own name', updated_by = 'Paula Hof', coalesce(updated_by,'null') from public.form_drafts;
select public._expect_fail('one draft per document and article', format($$insert into public.form_drafts (organization_id, supplier_id, type_key) select %L, id, 'supplier_specification' from public.suppliers where name='Hof Poultry BV'$$, :'other_org'));
select public._expect_ok('contact submits a form', format($$insert into public.supplier_documents (organization_id, supplier_id, type_key, form_data, uploaded_via) select %L, id, 'supplier_specification', '{"bedrijfstype":"Producent"}', 'supplier' from public.suppliers where name='Hof Poultry BV'$$, :'other_org'));
update public.suppliers set profile = '{"land":"Nederland"}', name = 'Renamed', status = 'approved';
insert into public._results select 'contact changes only the company details', profile ->> 'land' = 'Nederland' and name = 'Hof Poultry BV' and status <> 'approved', name || ' ' || status from public.suppliers;
insert into public._results select 'contact reads the customer''s product groups', count(*) = 0, count(*)::text from public.product_groups where organization_id <> :'other_org';
select set_config('app.portal_contact', :'paula_hof', false);
insert into public._results select 'drafts of the other customer stay hidden', count(*) = 0, count(*)::text from public.form_drafts;
select set_config('app.portal_contact', :'paula_other', false);
select set_config('request.jwt.claim.sub','66666666-6666-6666-6666-666666666666', false);
insert into public._results select 'another login cannot use this contact', count(*) = 0, count(*)::text from public.suppliers;
insert into public._results select 'another login has no choices', count(*) = 0, count(*)::text from public.portal_choices();
select set_config('app.portal_contact', '', false);

-- Anonymous visitors get nothing
select set_config('request.jwt.claim.sub','', false);
insert into public._results select 'anonymous reads no actions', count(*) = 0, count(*)::text from public.actions;
insert into public._results select 'anonymous reads no audit history', count(*) = 0, count(*)::text from public.audit_log;
select public._expect_fail('anonymous cannot record', format($$insert into public.actions (organization_id, title) values (%L, 'x')$$, :'org'));

-- The agent (service role) may prepare but not decide
select set_config('request.jwt.claims','{"role":"service_role"}', false);
select set_config('app.actor','Quality agent', false);
select public._expect_ok('agent can raise a finding', format($$insert into public.findings (organization_id, rule_key, fingerprint, severity, title, detail, source_type, source_label, autonomy) values (%L,'r','f1','critical','t','d','holds','HLD','act')$$, :'org'));
select public._expect_fail('finding fingerprints are unique', format($$insert into public.findings (organization_id, rule_key, fingerprint, severity, title, detail, source_type, source_label, autonomy) values (%L,'r','f1','critical','t','d','holds','HLD','act')$$, :'org'));
select public._expect_ok('agent can place product on hold', format($$insert into public.holds (organization_id, item, batch, reason, created_by_agent) values (%L,'Soup','B-9','CCP deviation', true)$$, :'org'));
select public._expect_fail('agent cannot release a hold', $$update public.holds set status='released', decision_note='auto' where batch='B-9'$$);
select public._expect_fail('agent cannot close an action', $$update public.actions set status='open' ; update public.actions set status='closed'$$);
insert into public._results select 'agent actions audited as agent', count(*) > 0, count(*)::text from public.audit_log where actor_kind='agent' and actor_name='Quality agent';
insert into public._results select 'user actions audited with name', count(*) > 0, count(*)::text from public.audit_log where actor_name='Tom Becker';

-- A supplier with one type gets a second one: its articles stay with the first type (0026)
select set_config('request.jwt.claims','{}', false);
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111', false);
insert into public.supplier_types (organization_id, key, name) values (:'org', 'packaging_other', 'Other packaging');
insert into public.suppliers (organization_id, name, kind, supplier_types) values (:'org', 'Mixed Goods', 'Raw material', '{raw_material}');
insert into public.supplier_articles (organization_id, supplier_id, article_number, name)
  select :'org', id, 'M-1', 'Paste' from public.suppliers where name = 'Mixed Goods';
update public.suppliers set supplier_types = '{raw_material,packaging_other}' where name = 'Mixed Goods';
insert into public._results select 'articles keep their type when a supplier gets more types', supplier_type = 'raw_material', coalesce(supplier_type, 'null') from public.supplier_articles where article_number = 'M-1';
insert into public._results select 'the trigger gives system rights back', coalesce(current_setting('app.system', true), '') = '', current_setting('app.system', true);
select case when ok then 'PASS' else 'FAIL' end as result, name, left(detail, 70) from public._results;
