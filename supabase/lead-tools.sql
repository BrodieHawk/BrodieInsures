-- Lead tools: priority, follow-up dates, lead source, and leads added by hand.
-- Run once in the Supabase SQL Editor, after quote-workflow.sql and quote-deletion.sql.
begin;

alter table public.quote_requests
    add column priority text not null default 'warm'
        check (priority in ('hot', 'warm', 'cold')),
    add column follow_up_on date,
    add column lead_source text not null default 'website'
        check (lead_source in ('website', 'referral', 'phone', 'walk_in', 'paid_ads', 'social', 'other'));

create index on public.quote_requests (follow_up_on) where follow_up_on is not null;

-- Leads you add by hand may not have an email address. Website requests still require one.
alter table public.quote_requests drop constraint if exists quote_requests_email_check;
alter table public.quote_requests add constraint quote_requests_email_check
    check (email = '' or (char_length(email) <= 254 and email ~ '^[^[:space:]@]+@[^[:space:]@]+$'));

-- Website visitors can only create website requests with an email address.
drop policy submit_quote_request on public.quote_requests;
create policy submit_quote_request on public.quote_requests for insert to anon, authenticated
    with check (lead_source = 'website' and email <> '' and stage = 'new' and admin_notes = ''
                and priority = 'warm' and follow_up_on is null);

-- Dashboard admins can add leads and edit the lead tools.
grant insert (coverage, first_name, last_name, email, phone, property_address, message,
              stage, admin_notes, priority, follow_up_on, lead_source)
    on public.quote_requests to authenticated;
grant update (priority, follow_up_on, lead_source) on public.quote_requests to authenticated;
create policy admins_add_quotes on public.quote_requests for insert to authenticated
    with check ((select public.is_review_admin()));

drop trigger stamp_quote_workflow on public.quote_requests;
create trigger stamp_quote_workflow
    before update of stage, admin_notes, priority, follow_up_on, lead_source on public.quote_requests
    for each row execute function review_private.stamp_quote_workflow();

-- Only website requests send the new-quote email. Leads you add yourself do not.
drop trigger notify_new_quote on public.quote_requests;
create trigger notify_new_quote after insert on public.quote_requests
    for each row when (new.lead_source = 'website')
    execute function review_private.notify_submission();

commit;
