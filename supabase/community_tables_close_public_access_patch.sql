-- HMSI: close direct public access to the retired community tables.
-- Apply after role_opportunities_community_patch.sql. Safe to run more than once,
-- and safe to run before or after deploying the website.
--
-- The website no longer uses community_posts, community_comments, or community_likes.
-- Earlier versions reached them only through the server's service role, which keeps
-- its access. No records are changed or deleted.
--
-- hmsi_scoped_roles_rls_migration.sql can still be applied later. It lets visitors
-- read published posts addressed to everyone again; run this file after it to keep
-- the tables closed.

begin;

drop policy if exists "Public can view collaboration posts" on public.community_posts;
drop policy if exists "Public can create collaboration posts" on public.community_posts;
drop policy if exists "Public can view collaboration comments" on public.community_comments;
drop policy if exists "Public can create collaboration comments" on public.community_comments;
drop policy if exists "Public can view collaboration likes" on public.community_likes;
drop policy if exists "Public can create collaboration likes" on public.community_likes;
drop policy if exists "Public can remove collaboration likes" on public.community_likes;

-- Without these privileges no policy can open the tables, including the ones above if
-- schema.sql is run again.
revoke all on table public.community_posts, public.community_comments, public.community_likes from public, anon, authenticated;

commit;

-- Check: every row should say "closed".
select
  tables.name as table_name,
  case when bool_or(has_table_privilege(roles.name, 'public.' || tables.name, 'select, insert, update, delete'))
    then 'STILL OPEN' else 'closed' end as public_access
from (values ('community_posts'), ('community_comments'), ('community_likes')) as tables(name)
cross join (values ('anon'), ('authenticated')) as roles(name)
group by tables.name
order by tables.name;
