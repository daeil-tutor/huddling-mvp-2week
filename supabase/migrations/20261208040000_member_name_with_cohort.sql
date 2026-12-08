-- decisions D5 변경 반영 (2026-12-08)
-- 한 모임 안에서 "이름+기수"가 같아야 같은 사람이다. 이름이 같아도 기수가 다르면 다른 사람이다.
-- (예: 1기 김민수와 3기 김민수는 같은 모임에 함께 있을 수 있다)
-- 체크 함수(check_in_new_member)는 그대로 둔다. 이 규칙이 바뀌면 이름+기수가 같을 때만 'duplicate_name'을 돌려준다.

-- 1) 예전 규칙 "모임 안에서 이름은 겹칠 수 없다"를 지운다
alter table public.members
  drop constraint members_group_id_name_key;

-- 2) 새 규칙 "모임 안에서 이름+기수는 겹칠 수 없다"를 건다
--    기수가 비어 있는 예전 멤버("기수 없음")는 이 규칙에서 서로 다른 사람으로 본다. [가정]
alter table public.members
  add constraint members_group_id_name_cohort_key unique (group_id, name, cohort_number);
