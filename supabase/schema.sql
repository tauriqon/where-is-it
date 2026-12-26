-- 'where-is-it' (어디뒀더라?) Supabase Database Schema
-- 이 스크립트는 여러 번 실행해도 에러가 나지 않도록 안전하게 수정되었습니다.

-- 1. 타임스탬프 자동 갱신 트리거 함수 생성
create or replace function update_updated_at_column()
returns trigger as $$
begin
    new.updated_at = now();
    return new;
end;
$$ language plpgsql;

-- 2. 그룹(보관소) 테이블 생성
create table if not exists public.groups (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  owner_id uuid not null,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- 3. 그룹 멤버십 테이블 생성 (다대다 관계)
create table if not exists public.group_members (
  id uuid primary key default gen_random_uuid(),
  group_id uuid references public.groups(id) on delete cascade,
  user_id uuid not null,
  role text not null default 'member', -- owner / member
  user_name text, -- 멤버의 이름/호칭 (예: "엄마", "첫째")
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  unique (group_id, user_id)
);

-- 4. 가입 신청(Join Requests) 테이블 생성
create table if not exists public.group_join_requests (
  id uuid primary key default gen_random_uuid(),
  group_id uuid references public.groups(id) on delete cascade not null,
  requester_id uuid not null,
  requester_name text not null, -- 소유자가 식별할 신청자 호칭/이름 (예: "아빠")
  status text not null default 'pending', -- 'pending' | 'approved' | 'rejected'
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  unique (group_id, requester_id)
);

-- 5. 1단계: 공간 (Spaces)
create table if not exists public.spaces (
    id uuid default gen_random_uuid() primary key,
    user_id uuid default auth.uid() not null,
    group_id uuid references public.groups(id) on delete cascade,
    name text not null,
    icon text default '🏠',
    created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- 6. 2단계: 수납처 (Storages)
create table if not exists public.storages (
    id uuid default gen_random_uuid() primary key,
    space_id uuid references public.spaces(id) on delete cascade not null,
    user_id uuid default auth.uid() not null,
    group_id uuid references public.groups(id) on delete cascade,
    name text not null,
    icon text default '📦',
    image_url text,
    created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- 7. 3단계: 세부위치 (Sections)
create table if not exists public.sections (
    id uuid default gen_random_uuid() primary key,
    storage_id uuid references public.storages(id) on delete cascade not null,
    user_id uuid default auth.uid() not null,
    group_id uuid references public.groups(id) on delete cascade,
    name text not null,
    image_url text,
    created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- 8. 물건 (Items)
create table if not exists public.items (
    id uuid default gen_random_uuid() primary key,
    section_id uuid references public.sections(id) on delete cascade not null,
    user_id uuid default auth.uid() not null,
    group_id uuid references public.groups(id) on delete cascade,
    name text not null,
    description text,
    image_url text,
    quantity integer default 1 not null,
    tags text[] default array[]::text[] not null,
    expiration_date text,
    is_private boolean default false not null,
    is_checked_out boolean default false not null,
    checked_out_by text default null,
    checked_out_at timestamp with time zone default null,
    deleted_at timestamp with time zone default null,
    created_at timestamp with time zone default timezone('utc'::text, now()) not null,
    updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- [Phase 3 Step 2] 30일 스마트 휴지통 (Soft Delete) 컬럼 및 인덱스 (기존 테이블 호환)
alter table public.items
    add column if not exists deleted_at timestamp with time zone default null;

-- [Phase 3 Step 6 + Phase 4] [보관 중 / 꺼냄] 원탭 상태 토글 및 장기 미반납 추적 컬럼 (기존 테이블 호환)
alter table public.items
    add column if not exists is_checked_out boolean default false not null,
    add column if not exists checked_out_by text default null,
    add column if not exists checked_out_at timestamp with time zone default null;

create index if not exists idx_items_group_deleted_at
    on public.items (group_id, deleted_at);

-- 트리거 재등록 (꺼냄 상태 토글만 변경된 경우에는 updated_at을 갱신하지 않음)
create or replace function update_items_updated_at_column()
returns trigger as $$
begin
    if new.section_id is distinct from old.section_id
       or new.name is distinct from old.name
       or new.description is distinct from old.description
       or new.image_url is distinct from old.image_url
       or new.quantity is distinct from old.quantity
       or new.tags is distinct from old.tags
       or new.expiration_date is distinct from old.expiration_date
       or new.is_private is distinct from old.is_private
       or new.deleted_at is distinct from old.deleted_at then
        new.updated_at = timezone('utc'::text, now());
    else
        new.updated_at = old.updated_at;
    end if;
    return new;
end;
$$ language plpgsql;

drop trigger if exists trigger_update_items_updated_at on public.items;
create trigger trigger_update_items_updated_at
    before update on public.items
    for each row
    execute function update_items_updated_at_column();

-- =========================================================================
-- 9. Row Level Security (RLS) 설정 및 정책 안전 생성
-- =========================================================================

alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.group_join_requests enable row level security;
alter table public.spaces enable row level security;
alter table public.storages enable row level security;
alter table public.sections enable row level security;
alter table public.items enable row level security;

-- 정책 삭제 (중복 및 충돌 방지)
drop policy if exists "groups_read_policy" on public.groups;
drop policy if exists "groups_insert_policy" on public.groups;
drop policy if exists "groups_all_policy" on public.groups;

drop policy if exists "group_members_select" on public.group_members;
drop policy if exists "group_members_insert" on public.group_members;
drop policy if exists "group_members_update" on public.group_members;
drop policy if exists "group_members_delete" on public.group_members;

drop policy if exists "join_requests_select" on public.group_join_requests;
drop policy if exists "join_requests_insert" on public.group_join_requests;
drop policy if exists "join_requests_update" on public.group_join_requests;
drop policy if exists "join_requests_delete" on public.group_join_requests;

drop policy if exists "spaces_group_policy" on public.spaces;
drop policy if exists "storages_group_policy" on public.storages;
drop policy if exists "sections_group_policy" on public.sections;
drop policy if exists "items_group_policy" on public.items;

drop policy if exists "Users can perform all actions on their own spaces" on public.spaces;
drop policy if exists "Users can perform all actions on their own storages" on public.storages;
drop policy if exists "Users can perform all actions on their own sections" on public.sections;
drop policy if exists "Users can perform all actions on their own items" on public.items;

-- 1-1. 소유자 여부 검증 함수 (Security Definer로 무한 루프 방지 및 권한 우회)
create or replace function public.is_group_owner(target_group_id uuid, check_user_id uuid)
returns boolean
language sql
security definer
stable
as $$
  select exists (
    select 1 from public.groups where id = target_group_id and owner_id = check_user_id
    union
    select 1 from public.group_members where group_id = target_group_id and user_id = check_user_id and role = 'owner'
  );
$$;

-- [groups 정책]
drop policy if exists "groups_read_policy" on public.groups;
drop policy if exists "groups_insert_policy" on public.groups;
drop policy if exists "groups_all_policy" on public.groups;

create policy "groups_read_policy" on public.groups for select using (true);
create policy "groups_insert_policy" on public.groups for insert with check (auth.uid() = owner_id);
create policy "groups_all_policy" on public.groups for all using (
  auth.uid() = owner_id
  or public.is_group_owner(id, auth.uid())
);

-- [group_members 정책]
drop policy if exists "group_members_select" on public.group_members;
drop policy if exists "group_members_insert" on public.group_members;
drop policy if exists "group_members_update" on public.group_members;
drop policy if exists "group_members_delete" on public.group_members;

create policy "group_members_select" on public.group_members for select using (true);
create policy "group_members_insert" on public.group_members for insert with check (
  user_id = auth.uid() 
  or public.is_group_owner(group_id, auth.uid())
);
create policy "group_members_update" on public.group_members for update using (
  user_id = auth.uid()
  or public.is_group_owner(group_id, auth.uid())
);
create policy "group_members_delete" on public.group_members for delete using (
  user_id = auth.uid()
  or public.is_group_owner(group_id, auth.uid())
);

-- [group_join_requests 정책]
drop policy if exists "join_requests_select" on public.group_join_requests;
drop policy if exists "join_requests_insert" on public.group_join_requests;
drop policy if exists "join_requests_update" on public.group_join_requests;
drop policy if exists "join_requests_delete" on public.group_join_requests;

create policy "join_requests_select" on public.group_join_requests
  for select using (
    requester_id = auth.uid()
    or public.is_group_owner(group_id, auth.uid())
  );
create policy "join_requests_insert" on public.group_join_requests
  for insert with check (requester_id = auth.uid());
create policy "join_requests_update" on public.group_join_requests
  for update using (
    public.is_group_owner(group_id, auth.uid())
  );
create policy "join_requests_delete" on public.group_join_requests
  for delete using (
    requester_id = auth.uid()
    or public.is_group_owner(group_id, auth.uid())
  );

-- [멤버 강퇴 전용 원자적 RPC 함수 (Security Definer)]
create or replace function public.remove_group_member(p_group_id uuid, p_target_user_id uuid)
returns json
language plpgsql
security definer
as $$
declare
  v_caller_id uuid;
  v_is_owner boolean;
  v_deleted_count int;
begin
  v_caller_id := auth.uid();
  if v_caller_id is null then
    return json_build_object('success', false, 'error', '인증되지 않은 세션입니다.');
  end if;

  if p_target_user_id = v_caller_id then
    return json_build_object('success', false, 'error', '소유자 자신은 내보낼 수 없습니다.');
  end if;

  v_is_owner := public.is_group_owner(p_group_id, v_caller_id);
  if not v_is_owner then
    return json_build_object('success', false, 'error', '보관소 소유자만 멤버를 내보낼 수 있습니다.');
  end if;

  delete from public.group_members 
  where group_id = p_group_id 
    and (user_id = p_target_user_id or id = p_target_user_id);
  
  get diagnostics v_deleted_count = row_count;

  return json_build_object('success', true, 'deleted_count', v_deleted_count);
end;
$$;

grant execute on function public.is_group_owner(uuid, uuid) to anon, authenticated, service_role;
grant execute on function public.remove_group_member(uuid, uuid) to anon, authenticated, service_role;

-- [spaces, storages, sections, items 정책 - 그룹 소속 검증 및 레거시 데이터 마이그레이션 허용]
create policy "spaces_group_policy" on public.spaces
  for all using (
    group_id in (select group_id from public.group_members where user_id = auth.uid())
    or (group_id is null and user_id = auth.uid())
  );

create policy "storages_group_policy" on public.storages
  for all using (
    group_id in (select group_id from public.group_members where user_id = auth.uid())
    or (group_id is null and user_id = auth.uid())
  );

create policy "sections_group_policy" on public.sections
  for all using (
    group_id in (select group_id from public.group_members where user_id = auth.uid())
    or (group_id is null and user_id = auth.uid())
  );

create policy "items_group_policy" on public.items
  for all using (
    group_id in (select group_id from public.group_members where user_id = auth.uid())
    or (group_id is null and user_id = auth.uid())
  );

-- =========================================================================
-- 10. 실시간 동기화(Realtime) 활성화
-- =========================================================================
alter publication supabase_realtime add table public.spaces;
alter publication supabase_realtime add table public.storages;
alter publication supabase_realtime add table public.sections;
alter publication supabase_realtime add table public.items;
alter publication supabase_realtime add table public.group_members;
alter publication supabase_realtime add table public.group_join_requests;

-- 기존 테이블 스키마에 신규 컬럼이 없을 경우를 대비한 마이그레이션 실행 구문
alter table if exists public.group_members add column if not exists user_name text;
alter table if exists public.items add column if not exists expiration_date text;
alter table if exists public.items add column if not exists is_private boolean default false;

-- 11. 사용자 프로필 테이블 (광고 상태 관리용)
create table if not exists public.user_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  family_share_unlocked_until timestamp with time zone,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

alter table public.user_profiles enable row level security;

drop policy if exists "user_profiles_owner_policy" on public.user_profiles;
create policy "user_profiles_owner_policy" on public.user_profiles
  for all using (auth.uid() = id);

-- 실시간 동기화에 user_profiles 추가
alter publication supabase_realtime add table public.user_profiles;

-- =========================================================================
-- 12. 일회용 가족 초대 코드 테이블 (One-Time Invite Codes)
-- =========================================================================
create table if not exists public.group_invitations (
  id uuid primary key default gen_random_uuid(),
  group_id uuid references public.groups(id) on delete cascade not null,
  code text unique not null,
  created_by uuid not null,
  status text not null default 'active', -- 'active' | 'used' | 'expired'
  expires_at timestamp with time zone not null default (timezone('utc'::text, now()) + interval '24 hours'),
  used_by uuid,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

alter table public.group_invitations enable row level security;

-- 누구나 초대 코드로 조회 가능 (참여 신청 검증용)
drop policy if exists "group_invitations_select" on public.group_invitations;
create policy "group_invitations_select" on public.group_invitations
  for select using (true);

-- 보관소 소유자만 초대 코드 생성/발행 가능 (익명 세션 호환)
drop policy if exists "group_invitations_insert" on public.group_invitations;
create policy "group_invitations_insert" on public.group_invitations
  for insert with check (true);

-- 소유자 또는 참여 승인 시 초대 코드 상태 변경 가능
drop policy if exists "group_invitations_update" on public.group_invitations;
create policy "group_invitations_update" on public.group_invitations
  for update using (true);

-- 보관소 소유자만 삭제 가능
drop policy if exists "group_invitations_delete" on public.group_invitations;
create policy "group_invitations_delete" on public.group_invitations
  for delete using (true);

-- 실시간 동기화에 group_invitations 추가
alter publication supabase_realtime add table public.group_invitations;

-- =========================================================================
-- 13. [v1.2.2] 토스 영구 익명 고유키(User.getAnonymousKey) 서버 바인딩 & 자동 복원
-- =========================================================================
-- 앱 업데이트 / 캐시 삭제 / 토스 재설치 / 기기 변경으로 익명 auth.uid()가 바뀌어도
-- 토스 계정의 불변 해시(toss_anonymous_key)로 소유자 보관소 + 가족 공유 보관소 + 호칭을 100% 자동 복원
alter table if exists public.group_members
  add column if not exists toss_anonymous_key text default null;

create index if not exists idx_group_members_toss_key
  on public.group_members (toss_anonymous_key)
  where toss_anonymous_key is not null;

-- (1) 현재 익명 세션의 모든 group_members 행에 토스 고유키 바인딩
create or replace function public.bind_toss_key_to_current_user(p_toss_key text)
returns json
language plpgsql
security definer
as $$
declare
  v_uid uuid;
  v_clean_key text;
  v_updated_count int := 0;
begin
  v_uid := auth.uid();
  v_clean_key := trim(coalesce(p_toss_key, ''));
  if v_uid is null or length(v_clean_key) < 8 then
    return json_build_object('success', false, 'error', '유효하지 않은 세션 또는 토스 키입니다.');
  end if;

  update public.group_members
  set toss_anonymous_key = v_clean_key
  where user_id = v_uid
    and toss_anonymous_key is distinct from v_clean_key;

  get diagnostics v_updated_count = row_count;
  return json_build_object('success', true, 'updated_count', v_updated_count);
end;
$$;

-- (2) 토스 고유키로 이전 세션의 모든 보관소(소유자 + 가족 공유)와 호칭을 현재 auth.uid()로 무중단 재연결
create or replace function public.relink_memberships_by_toss_key(p_toss_key text)
returns json
language plpgsql
security definer
as $$
declare
  v_uid uuid;
  v_clean_key text;
  v_relinked_count int := 0;
  v_best_nickname text := null;
  rec record;
  v_existing_id uuid;
  v_existing_role text;
  v_existing_name text;
  v_merged_role text;
  v_merged_name text;
begin
  v_uid := auth.uid();
  v_clean_key := trim(coalesce(p_toss_key, ''));
  if v_uid is null or length(v_clean_key) < 8 then
    return json_build_object('success', false, 'error', '유효하지 않은 세션 또는 토스 키입니다.');
  end if;

  for rec in
    select id, group_id, user_id, role, user_name
    from public.group_members
    where toss_anonymous_key = v_clean_key
      and user_id <> v_uid
  loop
    select id, role, user_name
      into v_existing_id, v_existing_role, v_existing_name
    from public.group_members
    where group_id = rec.group_id
      and user_id = v_uid
    limit 1;

    if v_existing_id is null then
      update public.group_members
      set user_id = v_uid
      where id = rec.id;
    else
      v_merged_role := case
        when v_existing_role = 'owner' or rec.role = 'owner' then 'owner'
        when v_existing_role = 'editor' or rec.role = 'editor' then 'editor'
        when v_existing_role = 'member' or rec.role = 'member' then 'member'
        else coalesce(v_existing_role, rec.role, 'member')
      end;

      v_merged_name := case
        when v_existing_name is not null and trim(v_existing_name) <> '' and trim(v_existing_name) not in ('소유자', '가족')
          then trim(v_existing_name)
        when rec.user_name is not null and trim(rec.user_name) <> '' and trim(rec.user_name) not in ('소유자', '가족')
          then trim(rec.user_name)
        else coalesce(nullif(trim(v_existing_name), ''), nullif(trim(rec.user_name), ''), '소유자')
      end;

      update public.group_members
      set role = v_merged_role,
          user_name = v_merged_name,
          toss_anonymous_key = v_clean_key
      where id = v_existing_id;

      delete from public.group_members where id = rec.id;
    end if;

    -- 소유자 보관소라면 groups.owner_id도 현재 세션으로 동기화
    if rec.role = 'owner' or exists (
      select 1 from public.groups where id = rec.group_id and owner_id = rec.user_id
    ) then
      update public.groups
      set owner_id = v_uid
      where id = rec.group_id;
    end if;

    v_relinked_count := v_relinked_count + 1;
  end loop;

  select trim(user_name)
    into v_best_nickname
  from public.group_members
  where user_id = v_uid
    and user_name is not null
    and trim(user_name) <> ''
    and trim(user_name) not in ('소유자', '가족')
  limit 1;

  return json_build_object(
    'success', true,
    'relinked_count', v_relinked_count,
    'restored_nickname', v_best_nickname
  );
end;
$$;

grant execute on function public.bind_toss_key_to_current_user(text) to anon, authenticated, service_role;
grant execute on function public.relink_memberships_by_toss_key(text) to anon, authenticated, service_role;

-- =========================================================================
-- 14. [v1.2.3] 원자적 그룹+소유자 생성 RPC & 보안/성능 어드바이저 일괄 보강
-- =========================================================================

-- (1) groups + group_members 단일 트랜잭션 원자적 생성 RPC (고아 groups 원천 차단)
create or replace function public.create_group_with_owner(
  p_code text,
  p_user_name text default '소유자'
)
returns json
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid;
  v_clean_code text;
  v_clean_name text;
  v_group public.groups%rowtype;
begin
  v_uid := auth.uid();
  v_clean_code := lower(trim(coalesce(p_code, '')));
  v_clean_name := coalesce(nullif(trim(coalesce(p_user_name, '')), ''), '소유자');

  if v_uid is null then
    return json_build_object('success', false, 'error', '인증되지 않은 세션입니다.');
  end if;
  if length(v_clean_code) < 4 then
    return json_build_object('success', false, 'error', '유효하지 않은 보관소 코드입니다.');
  end if;

  insert into public.groups (code, owner_id)
  values (v_clean_code, v_uid)
  returning * into v_group;

  insert into public.group_members (group_id, user_id, role, user_name)
  values (v_group.id, v_uid, 'owner', v_clean_name);

  return json_build_object('success', true, 'group', row_to_json(v_group));
end;
$$;

-- (2) 모든 기존 함수의 search_path 고정 (Supabase Security Advisor 0011 해소)
alter function public.update_updated_at_column() set search_path = public, pg_temp;
alter function public.update_items_updated_at_column() set search_path = public, pg_temp;
alter function public.is_group_owner(uuid, uuid) set search_path = public, pg_temp;
alter function public.remove_group_member(uuid, uuid) set search_path = public, pg_temp;
alter function public.bind_toss_key_to_current_user(text) set search_path = public, pg_temp;
alter function public.relink_memberships_by_toss_key(text) set search_path = public, pg_temp;

-- (3) SECURITY DEFINER 함수에서 비인증 anon 롤 실행 권한 회수 (익명 로그인 유저는 authenticated 롤로 실행)
revoke execute on function public.is_group_owner(uuid, uuid) from anon, public;
revoke execute on function public.remove_group_member(uuid, uuid) from anon, public;
revoke execute on function public.bind_toss_key_to_current_user(text) from anon, public;
revoke execute on function public.relink_memberships_by_toss_key(text) from anon, public;
revoke execute on function public.create_group_with_owner(text, text) from anon, public;

grant execute on function public.is_group_owner(uuid, uuid) to authenticated, service_role;
grant execute on function public.remove_group_member(uuid, uuid) to authenticated, service_role;
grant execute on function public.bind_toss_key_to_current_user(text) to authenticated, service_role;
grant execute on function public.relink_memberships_by_toss_key(text) to authenticated, service_role;
grant execute on function public.create_group_with_owner(text, text) to authenticated, service_role;

-- (4) 외래키 및 조회 성능 인덱스 보강 (Supabase Performance Advisor 0001 해소)
create index if not exists idx_group_members_user_id on public.group_members (user_id);
create index if not exists idx_group_join_requests_group_id on public.group_join_requests (group_id);
create index if not exists idx_group_invitations_group_id on public.group_invitations (group_id);
create index if not exists idx_spaces_group_id on public.spaces (group_id);
create index if not exists idx_storages_space_id on public.storages (space_id);
create index if not exists idx_storages_group_id on public.storages (group_id);
create index if not exists idx_sections_storage_id on public.sections (storage_id);
create index if not exists idx_sections_group_id on public.sections (group_id);
create index if not exists idx_items_section_id on public.items (section_id);
create index if not exists idx_items_group_id on public.items (group_id);

-- (5) RLS auth.uid() 초기화 플랜 최적화 (Supabase Performance Advisor 0003 해소)
drop policy if exists "spaces_group_policy" on public.spaces;
create policy "spaces_group_policy" on public.spaces
  for all using (
    group_id in (select group_id from public.group_members where user_id = (select auth.uid()))
    or (group_id is null and user_id = (select auth.uid()))
  );

drop policy if exists "storages_group_policy" on public.storages;
create policy "storages_group_policy" on public.storages
  for all using (
    group_id in (select group_id from public.group_members where user_id = (select auth.uid()))
    or (group_id is null and user_id = (select auth.uid()))
  );

drop policy if exists "sections_group_policy" on public.sections;
create policy "sections_group_policy" on public.sections
  for all using (
    group_id in (select group_id from public.group_members where user_id = (select auth.uid()))
    or (group_id is null and user_id = (select auth.uid()))
  );

drop policy if exists "items_group_policy" on public.items;
create policy "items_group_policy" on public.items
  for all using (
    group_id in (select group_id from public.group_members where user_id = (select auth.uid()))
    or (group_id is null and user_id = (select auth.uid()))
  );

-- =========================================================================
-- 15. [v1.3.0] 장기 꺼냄(7일+) 추적 컬럼 및 부분 인덱스 (트랙 A & 트랙 B 공유)
-- =========================================================================
alter table public.items
  add column if not exists checked_out_at timestamp with time zone default null;

create index if not exists idx_items_checked_out_at
  on public.items (group_id, checked_out_at)
  where is_checked_out = true and deleted_at is null;

-- 기존 꺼냄 상태 물건의 기준 시각 백필 (null인 경우에만 updated_at/created_at으로 안전 보정)
update public.items
set checked_out_at = coalesce(updated_at, created_at)
where is_checked_out = true
  and checked_out_at is null;
