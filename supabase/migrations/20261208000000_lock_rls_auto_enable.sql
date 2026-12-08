-- RLS 점검에서 나온 ⚠ 고치기 (2026-12-08)
-- rls_auto_enable(): 새 표를 만들면 RLS를 자동으로 켜 주는 함수(이벤트 트리거용).
-- 앱 사용자(로그인 안 한 사람, 로그인한 운영자)가 직접 부를 일이 없으므로 실행 권한을 뺀다.
-- 권한을 빼도 DB가 표를 만들 때 스스로 부르는 자동 기능은 그대로 동작한다. RLS는 끄지 않는다.

revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
