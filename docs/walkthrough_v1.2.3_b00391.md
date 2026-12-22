# Walkthrough — v1.2.3 (b00391)

## 개요
운영 DB 전수 분석에서 발견된 **동시 익명 로그인 Race Condition (0초 간격 2개 동시 계정 생성 → JWT 덮어쓰기 → `group_members`·기본 `spaces` 시딩 누락 및 고아 `groups` 발생)**을 2중 방어(진입 차단 + 싱글톤 락 + 단일 트랜잭션 원자적 RPC)로 원천 차단하고, Supabase Security/Performance Advisor 경고를 일괄 보강했습니다.

---

## 주요 변경 사항

### 1. 1차 진입 차단 — `AuthContext.tsx`
- **[src/contexts/AuthContext.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/contexts/AuthContext.tsx)**
  - `hasStartedSessionInitRef` 및 `sessionLoadInFlightRef` 추가.
  - React 19 `<StrictMode>` 이중 마운트나 웹뷰 빠른 재진입 시 `loadUserSession()`이 2번 동시 진입하는 현상을 원천 차단 (`forceRetry` 시에만 명시적 재시도 허용).

### 2. 2차 싱글톤 락 & 원자적 그룹 생성 — `db.ts`
- **[src/services/db.ts](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/services/db.ts)**
  - `inFlightAnonymousSignIn` 모듈 레벨 싱글톤 Promise 락 추가: 같은 기기에서 `signInAnonymously()`가 동시 다발 호출되어도 네트워크 요청은 1회만 보내고 동일 Promise 결과를 공유(Promise Coalescing).
  - 익명 가입 직전 `supabase.auth.getSession()` 선확인으로 이미 세션이 존재하면 중복 `auth.users` 생성을 원천 방지.
  - `groups.create()`를 단일 트랜잭션 RPC(`create_group_with_owner`) 우선 호출로 전환(미배포 환경 폴백 시에도 `group_members` 실패 시 `groups` 즉시 롤백 삭제)하여 멤버 없는 고아 `groups` 발생률 0% 보장.
  - 초기 소유자 호칭 필터에서 `'소유자'` 외 `'가족'`도 제외하도록 보강.

### 3. DB 원자적 RPC 및 보안/성능 어드바이저 일괄 보강 — `schema.sql`
- **[supabase/schema.sql](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/supabase/schema.sql)** (Section 14)
  - `public.create_group_with_owner(p_code, p_user_name)` 원자적 RPC 추가 (`SECURITY DEFINER SET search_path = public, pg_temp`).
  - 모든 DB 함수에 `SET search_path = public, pg_temp` 고정 (`0011_function_search_path_mutable` 해소).
  - 모든 `SECURITY DEFINER` RPC에서 비인증 `anon` 롤 실행 권한 회수(`authenticated, service_role`만 허용).
  - 외래키 인덱스 10개 추가 (`0001_unindexed_foreign_keys` 해소) 및 `spaces/storages/sections/items` RLS 정책 `auth.uid()` → `(select auth.uid())` 최적화 (`0003_auth_rls_initplan` 해소).

---

## 검증 결과
- `npx tsc --noEmit`: 통과 (0 errors)
- `npm run build` (`vite build && ait build`): 통과 (`family-inventory.ait` 생성 완료, `deploymentId: 01a29c18-f6b3-7ad6-94ab-23409b01ea29`)
