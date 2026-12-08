-- decisions D3 변경 · D12 추가 반영 (2026-12-08)
-- 1) 모임에는 기수가 없다. 회차는 모임 안에서 1회차, 2회차… 번호만 가진다.
-- 2) 완주 기준은 모임마다 정한다(N회 이상, 비어 있으면 완주 판정 없음).
-- 3) 기수(1기~5기)는 사람마다 고유한 정보다. 멤버가 첫 체크 때 고른다.
-- 이미 있는 회차·출석 기록은 그대로 남는다. 모임에 붙어 있던 기수 묶음(cohorts)만 없어진다.

-- ───────────── S2: 모임의 완주 기준 ─────────────
alter table public.groups
  add column completion_min int check (completion_min between 1 and 100);  -- 비어 있으면 완주 판정 없음

drop function public.create_group(text);

create function public.create_group(p_name text, p_completion_min int default null)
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

  if p_completion_min is not null and (p_completion_min < 1 or p_completion_min > 100) then
    raise exception '완주 기준은 1~100회로 넣어 주세요' using errcode = '22023';
  end if;

  insert into public.groups (name, completion_min, check_token, created_by)
  values (
    v_name,
    p_completion_min,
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

revoke execute on function public.create_group(text, int) from public, anon;
grant execute on function public.create_group(text, int) to authenticated;

-- ───────────── S4: 회차는 모임 안 번호만 ─────────────
alter table public.sessions add column number int;

-- 이미 있는 회차는 만든 순서대로 1, 2, 3… 번호를 매긴다
update public.sessions s
set number = r.rn
from (
  select id, row_number() over (partition by group_id order by created_at, id) as rn
  from public.sessions
) r
where r.id = s.id;

alter table public.sessions
  alter column number set not null,
  add constraint sessions_number_check check (number >= 1),
  add constraint sessions_group_id_number_key unique (group_id, number);

alter table public.sessions
  drop column cohort_id,
  drop column number_in_cohort;

drop table public.cohorts;  -- 기수 표와 그 권한 규칙이 함께 지워진다

create or replace function public.create_session(p_group_id uuid, p_date date, p_time time)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_number int;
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

  -- 두 운영자가 동시에 만들어도 회차 번호가 겹치지 않도록 이 모임을 잠깐 잠근다
  perform 1 from public.groups where id = p_group_id for update;

  select coalesce(max(s.number), 0) + 1 into v_number
  from public.sessions s
  where s.group_id = p_group_id;

  insert into public.sessions (group_id, number, starts_at, created_by)
  values (
    p_group_id,
    v_number,
    (p_date + p_time) at time zone 'Asia/Seoul',   -- 한국 시간 → 저장용 시각
    v_user_id
  )
  returning id into v_session_id;

  return v_session_id;
end;
$$;

-- 체크 화면 정보: 기수 대신 회차 번호를 알려 준다
create or replace function public.get_check_page(p_token text)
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
  v_session_number int;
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
    select s.number into v_session_number
    from public.sessions s
    where s.id = v_session_id;

    return jsonb_build_object(
      'status', 'open',
      'group_name', v_group_name,
      'session_number', v_session_number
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

-- ───────────── S5: 멤버의 기수 (사람마다 고유한 값, 1~5) ─────────────
alter table public.members
  add column cohort_number int check (cohort_number between 1 and 5);  -- 비어 있으면 "기수 없음"(이 변경 전 멤버)

drop function public.check_in_new_member(text, text, text);

-- 돌려주는 값: checked / duplicate_name / closed / invalid_link / invalid_name / invalid_cohort(기수를 안 고름)
create function public.check_in_new_member(
  p_token text,
  p_name text,
  p_cohort_number int,
  p_token_hash text
)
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

  if p_cohort_number is null or p_cohort_number < 1 or p_cohort_number > 5 then
    return 'invalid_cohort';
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
    insert into public.members (group_id, name, cohort_number)
    values (v_group_id, v_name, p_cohort_number)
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

revoke execute on function public.check_in_new_member(text, text, int, text) from public;
grant execute on function public.check_in_new_member(text, text, int, text) to anon, authenticated;
