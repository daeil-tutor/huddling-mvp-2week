-- S2. 운영자가 정기 모임을 만들고 출석 링크를 받는다
-- 만드는 것: groups(정기 모임), group_operators(모임의 운영자 목록), 권한(RLS), 모임 만들기 함수

-- 1) 정기 모임
create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 50),
  check_token text not null unique,               -- 출석 링크값 (/c/[check_token])
  created_by uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

-- 2) 모임의 운영자 목록 (한 모임에 같은 사람은 한 번만)
create table public.group_operators (
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

create index group_operators_user_id_idx on public.group_operators (user_id);

-- 3) 권한(RLS) 켜기: 규칙에 맞는 줄만 보이고, 규칙이 없으면 아무것도 못 한다
alter table public.groups enable row level security;
alter table public.group_operators enable row level security;

-- "지금 로그인한 사람이 이 모임의 운영자인가?"
-- 권한 규칙 안에서 운영자 목록을 다시 읽을 때 규칙이 끝없이 반복되지 않도록
-- 표의 권한 규칙을 거치지 않고 확인한다(security definer).
create function public.is_group_operator(p_group_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.group_operators
    where group_id = p_group_id
      and user_id = (select auth.uid())
  );
$$;

revoke execute on function public.is_group_operator(uuid) from public, anon;
grant execute on function public.is_group_operator(uuid) to authenticated;

-- 정기 모임은 그 모임의 운영자만 볼 수 있다
create policy "운영자만 모임을 본다"
  on public.groups
  for select
  to authenticated
  using ((select public.is_group_operator(id)));

-- 운영자 목록은 자기 줄만 볼 수 있다 (다른 운영자 보기는 S3에서 넓힌다)
create policy "자기 운영자 줄만 본다"
  on public.group_operators
  for select
  to authenticated
  using (user_id = (select auth.uid()));

-- 표에 직접 넣기·고치기·지우기 규칙은 만들지 않는다 → 아래 함수로만 만든다.

-- 4) 정기 모임 만들기
-- 모임 만들기 + 남이 짐작할 수 없는 링크값 만들기 + 만든 사람을 운영자로 등록을 한 번에 한다.
-- 중간에 실패하면 전부 취소되어 반쯤 만들어진 모임이 남지 않는다.
create function public.create_group(p_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_name text := btrim(coalesce(p_name, ''));
  v_group_id uuid;
begin
  if v_user_id is null then
    raise exception '로그인이 필요해요' using errcode = '42501';
  end if;

  if char_length(v_name) < 1 or char_length(v_name) > 50 then
    raise exception '모임 이름은 1~50자로 넣어 주세요' using errcode = '22023';
  end if;

  insert into public.groups (name, check_token, created_by)
  values (
    v_name,
    -- 무작위 값 2개(약 244비트)를 이어 붙인 64자리 값
    replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
    v_user_id
  )
  returning id into v_group_id;

  insert into public.group_operators (group_id, user_id)
  values (v_group_id, v_user_id);

  return v_group_id;
end;
$$;

revoke execute on function public.create_group(text) from public, anon;
grant execute on function public.create_group(text) to authenticated;
