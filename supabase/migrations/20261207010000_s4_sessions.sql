-- S4. 운영자가 이번 주 회차를 만든다
-- 만드는 것: cohorts(기수), sessions(회차), 권한(RLS), 회차 만들기 함수
-- 체크 시간(시작 30분 전 ~ 시작 3시간 후)은 저장하지 않고 starts_at으로 계산한다(D6).

-- 1) 기수: 회차 4개 묶음 (D3)
create table public.cohorts (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  number int not null check (number >= 1),          -- 몇 기
  created_at timestamptz not null default now(),
  unique (group_id, number)
);

-- 2) 회차
create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  cohort_id uuid not null references public.cohorts (id) on delete cascade,
  number_in_cohort int not null check (number_in_cohort between 1 and 4), -- 기수 안에서 몇 회차
  starts_at timestamptz not null,                   -- 시작 시각
  created_by uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (cohort_id, number_in_cohort)
);

create index sessions_group_id_starts_at_idx on public.sessions (group_id, starts_at);

-- 3) 권한(RLS): 그 모임의 운영자만 본다. 직접 넣기·고치기·지우기 규칙은 없다 → 아래 함수로만 만든다.
alter table public.cohorts enable row level security;
alter table public.sessions enable row level security;

create policy "운영자만 기수를 본다"
  on public.cohorts
  for select
  to authenticated
  using ((select public.is_group_operator(group_id)));

create policy "운영자만 회차를 본다"
  on public.sessions
  for select
  to authenticated
  using ((select public.is_group_operator(group_id)));

-- 4) 회차 만들기
-- 날짜와 시작 시각은 한국 시간으로 받는다.
-- 가장 최근 기수에 회차가 4개 미만이면 거기에 붙이고, 4개면 새 기수를 만든다(D3).
create function public.create_session(p_group_id uuid, p_date date, p_time time)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_cohort_id uuid;
  v_cohort_number int;
  v_count int;
  v_session_id uuid;
begin
  if v_user_id is null then
    raise exception '로그인이 필요해요' using errcode = '42501';
  end if;

  if not public.is_group_operator(p_group_id) then
    raise exception '이 모임의 운영자가 아니에요' using errcode = '42501';
  end if;

  if p_date is null or p_time is null then
    raise exception '날짜와 시작 시각을 넣어 주세요' using errcode = '22023';
  end if;

  -- 두 운영자가 동시에 만들어도 기수·회차 번호가 겹치지 않도록 이 모임을 잠깐 잠근다
  perform 1 from public.groups where id = p_group_id for update;

  -- 가장 최근 기수와 그 기수의 회차 수
  select c.id, c.number, count(s.id)
    into v_cohort_id, v_cohort_number, v_count
  from public.cohorts c
  left join public.sessions s on s.cohort_id = c.id
  where c.group_id = p_group_id
  group by c.id, c.number
  order by c.number desc
  limit 1;

  if v_cohort_id is null or v_count >= 4 then
    insert into public.cohorts (group_id, number)
    values (p_group_id, coalesce(v_cohort_number, 0) + 1)
    returning id into v_cohort_id;
    v_count := 0;
  end if;

  insert into public.sessions (group_id, cohort_id, number_in_cohort, starts_at, created_by)
  values (
    p_group_id,
    v_cohort_id,
    v_count + 1,
    (p_date + p_time) at time zone 'Asia/Seoul',   -- 한국 시간 → 저장용 시각
    v_user_id
  )
  returning id into v_session_id;

  return v_session_id;
end;
$$;

revoke execute on function public.create_session(uuid, date, time) from public, anon;
grant execute on function public.create_session(uuid, date, time) to authenticated;
