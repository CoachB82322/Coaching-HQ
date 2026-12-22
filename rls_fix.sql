-- Drop this policy: its teams lookup can recurse through teams_read -> team_members.
-- Team members retain their own-record select policy; owner invitation management
-- is done through authenticated, narrowly checked RPC functions.
drop policy if exists team_member_owner_read on public.team_members;
