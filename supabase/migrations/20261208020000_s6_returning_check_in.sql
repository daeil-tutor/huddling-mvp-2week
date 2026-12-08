-- S6. 멤버가 다음 주에 같은 브라우저로 링크만 눌러 체크한다
-- 새 표 없음. member_devices로 멤버를 찾고 attendances에 줄을 추가한다.
-- 멤버는 여전히 표를 직접 읽거나 쓸 수 없고, 아래 함수만 부를 수 있다.

-- 1) 기기 표시값(해시)으로 그 모임의 멤버 찾기
-- 다른 정기 모임의 멤버는 찾지 않는다. 아래 함수 안에서만 쓰고, 앱에서 직접 부를 수는 없다.
create function public.find_member_by_device(p_group_id uuid, p_token_hash text)
returns uuid
language sql
stable
set search_path = ''
as $$
  select m.id
  from public.member_devices d
  join public.members m on m.id = d.member_id
  where d.token_hash = p_token_hash
    and m.group_id = p_group_id
  limit 1;
$$;

revoke execute on function public.find_member_by_device(uuid, text) from public, anon, authenticated;

-- 2) 다시 온 멤버 정보: 이름과 "지금 회차에 이미 체크했는지"만 알려 준다
-- 링크가 틀렸거나 이 모임에서 멤버를 못 찾으면 null을 돌려준다.
create function public.get_returning_member(p_token text, p_token_hash text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_group_id uuid;
  v_member_id uuid;
  v_member_name text;
  v_session_id uuid;
begin
  select g.id into v_group_id
  from public.groups g
  where g.check_token = p_token;

  if v_group_id is null or p_token_hash is null then
    return null;
  end if;

  v_member_id := public.find_member_by_device(v_group_id, p_token_hash);
  if v_member_id is null then
    return null;
  end if;

  select m.name into v_member_name from public.members m where m.id = v_member_id;
  v_session_id := public.find_open_session(v_group_id);

  return jsonb_build_object(
    'member_name', v_member_name,
    'already_checked', v_session_id is not null and exists (
      select 1 from public.attendances a
      where a.session_id = v_session_id and a.member_id = v_member_id
    )
  );
end;
$$;

revoke execute on function public.get_returning_member(text, text) from public;
grant execute on function public.get_returning_member(text, text) to anon, authenticated;

-- 3) 다시 온 멤버 체크: 쿠키에 연결된 그 멤버의 출석만 남긴다(본인 체크)
-- 돌려주는 값: checked(체크됨) / already_checked(이미 체크함) / closed(체크 시간 아님)
--             / invalid_link(없는 링크) / unknown_member(이 모임에서 멤버를 못 찾음)
create function public.check_in_returning_member(p_token text, p_token_hash text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_group_id uuid;
  v_member_id uuid;
  v_session_id uuid;
begin
  select g.id into v_group_id
  from public.groups g
  where g.check_token = p_token;

  if v_group_id is null then
    return 'invalid_link';
  end if;

  v_member_id := public.find_member_by_device(v_group_id, p_token_hash);
  if v_member_id is null then
    return 'unknown_member';
  end if;

  v_session_id := public.find_open_session(v_group_id);
  if v_session_id is null then
    return 'closed';
  end if;

  begin
    insert into public.attendances (session_id, member_id, source)
    values (v_session_id, v_member_id, 'self');
  exception when unique_violation then
    return 'already_checked';
  end;

  return 'checked';
end;
$$;

revoke execute on function public.check_in_returning_member(text, text) from public;
grant execute on function public.check_in_returning_member(text, text) to anon, authenticated;
