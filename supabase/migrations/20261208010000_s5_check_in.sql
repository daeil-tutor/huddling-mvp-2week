-- S5. 멤버가 처음으로 링크를 눌러 이름을 남기고 체크한다
-- 만드는 것: members(멤버), member_devices(멤버의 기기 표시), attendances(출석), 권한(RLS), 체크 함수
-- 멤버는 로그인하지 않는다(D1). 멤버는 표를 직접 읽거나 쓸 수 없고, 아래 함수 2개만 부를 수 있다.

-- 1) 멤버: 한 모임 안에서 이름은 겹칠 수 없다(D5)
create table public.members (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 20 and name = btrim(name)),
  created_at timestamptz not null default now(),
  unique (group_id, name)
);

-- 2) 멤버의 기기 표시: 쿠키 값은 저장하지 않고, 되돌릴 수 없게 바꾼 값(SHA-256)만 저장한다
create table public.member_devices (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members (id) on delete cascade,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now()
);

create index member_devices_member_id_idx on public.member_devices (member_id);

-- 3) 출석: 한 회차에 한 멤버는 한 번만
create table public.attendances (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions (id) on delete cascade,
  member_id uuid not null references public.members (id) on delete cascade,
  source text not null default 'self' check (source in ('self')),  -- self = 본인 체크 (운영자 넣기는 S9에서 추가)
  created_at timestamptz not null default now(),
  unique (session_id, member_id)
);

create index attendances_member_id_idx on public.attendances (member_id);

-- 4) 권한(RLS)
alter table public.members enable row level security;
alter table public.member_devices enable row level security;
alter table public.attendances enable row level security;

-- 멤버·출석은 그 모임의 운영자만 볼 수 있다(S8에서 사용). 멤버 화면에는 나오지 않는다(D11).
create policy "운영자만 멤버를 본다"
  on public.members
  for select
  to authenticated
  using ((select public.is_group_operator(group_id)));

create policy "운영자만 출석을 본다"
  on public.attendances
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.sessions s
      where s.id = session_id
        and public.is_group_operator(s.group_id)
    )
  );

-- member_devices에는 규칙을 만들지 않는다 → 아무도 직접 보거나 바꿀 수 없다.
-- 넣기·고치기·지우기 규칙도 만들지 않는다 → 아래 함수로만 넣는다.

-- 5) 지금 체크할 수 있는 회차 찾기 (D6: 시작 30분 전 ~ 시작 3시간 후)
-- 체크 시간이 겹치는 회차가 둘이면 시작 시각이 지금과 더 가까운 회차를 고른다.
-- 아래 함수 안에서만 쓰고, 앱에서 직접 부를 수는 없다.
create function public.find_open_session(p_group_id uuid)
returns uuid
language sql
stable
set search_path = ''
as $$
  select s.id
  from public.sessions s
  where s.group_id = p_group_id
    and now() >= s.starts_at - interval '30 minutes'
    and now() <= s.starts_at + interval '3 hours'
  order by abs(extract(epoch from (now() - s.starts_at)))
  limit 1;
$$;

revoke execute on function public.find_open_session(uuid) from public, anon, authenticated;

-- 6) 체크 화면 정보: 링크값으로 모임 이름, 지금 회차, 다음 회차 시각만 알려 준다
create function public.get_check_page(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_group_id uuid;
  v_group_name text;
  v_session_id uuid;
  v_cohort_number int;
  v_number_in_cohort int;
  v_next_starts_at timestamptz;
begin
  select g.id, g.name into v_group_id, v_group_name
  from public.groups g
  where g.check_token = p_token;

  if v_group_id is null then
    return jsonb_build_object('status', 'invalid');
  end if;

  v_session_id := public.find_open_session(v_group_id);

  if v_session_id is not null then
    select c.number, s.number_in_cohort into v_cohort_number, v_number_in_cohort
    from public.sessions s
    join public.cohorts c on c.id = s.cohort_id
    where s.id = v_session_id;

    return jsonb_build_object(
      'status', 'open',
      'group_name', v_group_name,
      'cohort_number', v_cohort_number,
      'number_in_cohort', v_number_in_cohort
    );
  end if;

  select min(s.starts_at) into v_next_starts_at
  from public.sessions s
  where s.group_id = v_group_id
    and s.starts_at - interval '30 minutes' > now();

  return jsonb_build_object(
    'status', 'closed',
    'group_name', v_group_name,
    'next_starts_at', v_next_starts_at
  );
end;
$$;

revoke execute on function public.get_check_page(text) from public;
grant execute on function public.get_check_page(text) to anon, authenticated;

-- 7) 처음 체크하기: 멤버를 만들고, 기기 표시를 남기고, 지금 회차에 본인 체크 출석을 남긴다
-- 돌려주는 값: checked(체크됨) / duplicate_name(이미 있는 이름) / closed(체크 시간 아님)
--             / invalid_link(없는 링크) / invalid_name(이름 규칙에 안 맞음)
create function public.check_in_new_member(p_token text, p_name text, p_token_hash text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
  v_group_id uuid;
  v_session_id uuid;
  v_member_id uuid;
begin
  if char_length(v_name) < 1 or char_length(v_name) > 20 then
    return 'invalid_name';
  end if;

  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    raise exception '기기 표시값이 올바르지 않아요' using errcode = '22023';
  end if;

  select g.id into v_group_id
  from public.groups g
  where g.check_token = p_token;

  if v_group_id is null then
    return 'invalid_link';
  end if;

  v_session_id := public.find_open_session(v_group_id);
  if v_session_id is null then
    return 'closed';
  end if;

  begin
    insert into public.members (group_id, name)
    values (v_group_id, v_name)
    returning id into v_member_id;
  exception when unique_violation then
    return 'duplicate_name';
  end;

  insert into public.member_devices (member_id, token_hash)
  values (v_member_id, p_token_hash);

  insert into public.attendances (session_id, member_id, source)
  values (v_session_id, v_member_id, 'self');

  return 'checked';
end;
$$;

revoke execute on function public.check_in_new_member(text, text, text) from public;
grant execute on function public.check_in_new_member(text, text, text) to anon, authenticated;
