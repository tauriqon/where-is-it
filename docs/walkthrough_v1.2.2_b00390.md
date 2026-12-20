# Walkthrough — v1.2.2 (b00390)

## 개요
토스 공식 `User.getAnonymousKey()`를 Supabase 서버 DB에 영구 바인딩하여, **앱 업데이트·캐시 삭제·토스 재설치·기기 변경이 발생해도 소유자 보관소, 가족 공유 보관소 연결, 본인 호칭, 권한이 서버에서 100% 자동 복원**되는 영구 신원 연결 아키텍처를 구현했습니다.

---

## 주요 변경 사항

### 1. Supabase 영구 바인딩 스키마 및 원자적 RPC 추가
- **[supabase/schema.sql](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/supabase/schema.sql)**
  - `public.group_members`에 `toss_anonymous_key text` 컬럼 및 부분 인덱스(`idx_group_members_toss_key`) 추가.
  - `public.bind_toss_key_to_current_user(p_toss_key text)`: 현재 세션(`auth.uid()`)의 모든 `group_members` 행(소유자 + 가족 공유)에 토스 고유 해시 키를 자동 기록.
  - `public.relink_memberships_by_toss_key(p_toss_key text)`: 새 익명 세션이 발급된 경우 동일 `toss_anonymous_key`를 가진 기존 모든 `group_members` 행의 `user_id`(및 소유자 보관소의 `groups.owner_id`)를 현재 `auth.uid()`로 무중단 재연결(중복 행 자동 병합 + 실제 호칭 우선 보존 + 강퇴/퇴장 멤버 재추가 방지).

### 2. 토스 `User.getAnonymousKey()` 래퍼 및 AuthContext 연동
- **[src/services/nativeStorage.ts](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/services/nativeStorage.ts)**
  - `getTossAnonymousKey()` 추가: `User.getAnonymousKey()` 지원 여부 확인 + 1회 메모이즈 + 3.5초 타임아웃 보호 + 일반 웹 브라우저 안전 폴백(`null`).
- **[src/contexts/AuthContext.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/contexts/AuthContext.tsx)**
  - `loadUserSession()`에서 `getMyGroups()` 호출 직전 `relink_memberships_by_toss_key` 실행 → 이전 소유자/가족 공유 보관소 및 실제 호칭 자동 복원.
  - `loadUserSession()` 완료 후 및 `refreshGroups()` 호출 시 `bind_toss_key_to_current_user` 실행 → 새로 가입/승인된 가족 공유 보관소까지 즉시 토스 고유키 바인딩.
  - `switchActiveGroup()` 시 선택한 활성 보관소 ID를 토스 네이티브 `Storage`에도 함께 영구 저장.

---

## 검증 결과
- `npx tsc --noEmit`: 통과 (0 errors)
- `npm run build` (`vite build && ait build`): 통과 (`family-inventory.ait` 생성 완료, `deploymentId: 01a291ec-2874-735c-9caa-314498462ac1`)
