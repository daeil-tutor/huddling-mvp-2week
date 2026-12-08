-- RLS 보안 점검 (읽기 전용: 아무것도 바꾸지 않는다)
-- Supabase SQL Editor에서 실행한다. '판정'에 ⚠가 있는 줄만 보면 된다.
--   table    : public 스키마의 표마다 RLS가 켜져 있는지
--   policy   : 정책이 누구(역할)에게, 어떤 조건으로 열려 있는지
--   function : 앱에서 부를 수 있는 함수가 안전하게 설정됐는지
--   view     : 뷰(표처럼 보이는 저장된 조회)가 RLS를 우회하지 않는지

with t as (
  select 'table' as 구분,
         c.relname::text as 이름,
         case when c.relrowsecurity then 'RLS 켜짐' else 'RLS 꺼짐' end as 상태,
         case when c.relrowsecurity then '정상' else '⚠ RLS 꺼짐' end as 판정
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r', 'p')
),
p as (
  select 'policy',
         tablename || ' / ' || policyname,
         cmd || ' · 대상 ' || array_to_string(roles::text[], ',')
           || ' · 조건 ' || coalesce(qual, '-') || ' · 넣기조건 ' || coalesce(with_check, '-'),
         case
           when 'anon' = any(roles::text[]) or 'public' = any(roles::text[]) then '⚠ 로그인 안 한 사람에게 열림'
           when qual = 'true' or with_check = 'true' then '⚠ 조건 없이 모두 허용'
           else '정상'
         end
  from pg_policies
  where schemaname = 'public'
),
f as (
  select 'function',
         p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')',
         case when p.prosecdef then 'security definer' else 'invoker' end
           || ' · anon 실행 ' || case when has_function_privilege('anon', p.oid, 'execute') then '가능' else '불가' end
           || ' · search_path ' || case when p.proconfig is null then '고정 안 됨' else '고정' end,
         case
           when p.prosecdef and has_function_privilege('anon', p.oid, 'execute') then '⚠ 로그인 안 한 사람이 실행 가능'
           when p.prosecdef and p.proconfig is null then '⚠ search_path 고정 필요'
           else '정상'
         end
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  left join pg_depend d on d.objid = p.oid and d.deptype = 'e'   -- 확장 기능이 만든 함수는 뺀다
  where n.nspname = 'public' and d.objid is null
),
v as (
  select 'view',
         c.relname::text,
         coalesce(array_to_string(c.reloptions, ','), '옵션 없음'),
         case when c.reloptions::text like '%security_invoker=true%' then '정상' else '⚠ RLS 우회 가능' end
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('v', 'm')
)
select *
from (
  select * from t
  union all select * from p
  union all select * from f
  union all select * from v
) 결과
order by (판정 <> '정상') desc, 구분, 이름;   -- ⚠ 줄을 맨 위에
