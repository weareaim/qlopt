alter table public.actions
  add column root_cause_required boolean not null default false,
  add column related_to text,
  add column control_point_id uuid references public.control_points(id) on delete set null,
  add column review_note text;

update public.actions set root_cause_required = food_safety,
  related_to = case when food_safety then 'food_safety' else null end;

CREATE OR REPLACE FUNCTION public.guard_workflow()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare
  me public.people := public.current_person();
begin
  if public.is_service() then
    if tg_table_name = 'holds' and new.status in ('released', 'rejected', 'destroyed') and old.status is distinct from new.status then
      raise exception 'The quality agent cannot decide on held product';
    end if;
    if tg_table_name = 'actions' and new.status = 'closed' and old.status is distinct from 'closed' then
      raise exception 'The quality agent cannot close actions';
    end if;
    if tg_table_name = 'document_versions' and new.status = 'approved' and old.status is distinct from 'approved' then
      raise exception 'The quality agent cannot approve documents';
    end if;
    return new;
  end if;
  if tg_table_name = 'holds' and new.status in ('released', 'rejected', 'destroyed') and old.status is distinct from new.status then
    if not public.has_permission(new.organization_id, 'holds.decide') then
      raise exception 'Only people allowed to decide on held product can release, reject or destroy it';
    end if;
    if coalesce(trim(new.decision_note), '') = '' then
      raise exception 'A decision needs a note';
    end if;
    new.decided_by := me.full_name;
    new.decided_at := now();
  end if;
  if tg_table_name = 'actions' then
    if old.status <> 'draft' and (
      new.title is distinct from old.title or new.description is distinct from old.description
      or new.source_type is distinct from old.source_type or new.source_id is distinct from old.source_id
      or new.source_label is distinct from old.source_label
      or new.root_cause_required is distinct from old.root_cause_required
      or new.related_to is distinct from old.related_to
      or new.control_point_id is distinct from old.control_point_id) then
      raise exception 'Fields from the start step cannot be changed';
    end if;
    if new.status = 'in_review' and old.status is distinct from 'in_review' then
      if new.owner_id is distinct from me.id then raise exception 'Only the owner can submit this action'; end if;
      if coalesce(trim(new.action_taken), '') = '' then raise exception 'Describe the action taken before submitting'; end if;
      if new.root_cause_required and (coalesce(trim(new.root_cause), '') = '' or coalesce(trim(new.preventive_action), '') = '') then
        raise exception 'This action needs a root cause and a preventive action';
      end if;
      new.submitted_by := me.full_name;
    end if;
    if new.status = 'closed' and old.status is distinct from 'closed' then
      if not public.has_permission(new.organization_id, 'actions.verify') then
        raise exception 'Only people allowed to verify can close actions';
      end if;
      if new.owner_id = me.id then raise exception 'The owner cannot verify their own action'; end if;
      if new.submitted_by = me.full_name then raise exception 'Whoever submitted the action cannot verify it'; end if;
      new.verified_by := me.full_name;
      new.closed_at := now();
    end if;
  end if;
  if tg_table_name = 'lab_results' and old.status = 'pending' and new.status <> 'pending' then
    if not public.has_permission(new.organization_id, 'lab.evaluate') then
      raise exception 'Only people allowed to evaluate lab results can do this';
    end if;
    new.evaluated_by := me.full_name;
  end if;
  if tg_table_name = 'suppliers' and new.status is distinct from old.status then
    if not public.has_permission(new.organization_id, 'suppliers.approve') then
      raise exception 'Only people allowed to approve suppliers can change their status';
    end if;
  end if;
  if tg_table_name = 'document_versions' and new.status = 'approved' and old.status is distinct from 'approved' then
    if not public.has_permission(new.organization_id, 'documents.approve') then
      raise exception 'Only approvers can approve documents';
    end if;
    if new.submitted_by = me.full_name or me.full_name = any (new.authors) then
      raise exception 'Approval needs someone other than the author';
    end if;
    if old.status <> 'in_review' then raise exception 'Only submitted versions can be approved'; end if;
    new.approved_by := me.full_name;
    new.approved_at := now();
  end if;
  if tg_table_name = 'complaints' and new.status = 'in_review' and old.status is distinct from 'in_review' then
    new.submitted_by := me.full_name;
  end if;
  if tg_table_name = 'complaints' and new.status = 'closed' and old.status is distinct from 'closed' then
    if not public.has_permission(new.organization_id, 'actions.verify') then
      raise exception 'Only people allowed to verify can close complaints';
    end if;
    if new.handler_id = me.id or new.submitted_by = me.full_name then
      raise exception 'The handler cannot close their own complaint';
    end if;
    if new.food_safety and coalesce(trim(new.root_cause), '') = '' then raise exception 'Food safety complaints need a root cause'; end if;
  end if;
  return new;
end $function$;