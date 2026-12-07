# Walkthrough — v1.2.0 (b00345)

## 변경 요약
**Phase 3 (`v1.2.0`) Step 3 — 가족 공유 멤버 권한 관리 (`소유자` / `공동 편집` / `보기 전용`) & 안전 가드**를 구현했습니다. 이제 보관소 소유자가 가족 멤버별로 **`✏️ 공동 편집`**과 **`👀 보기 전용`** 권한을 1탭으로 전환할 수 있으며, 보관위치 삭제·휴지통 영구 삭제/비우기 등 파괴적 작업은 소유자 전용으로 안전하게 보호됩니다.

---

## 주요 변경 사항

### 1. 3단계 역할 모델 & RLS 정책 확장
- [AuthContext.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/contexts/AuthContext.tsx): `myRole` (`'owner' | 'editor' | 'viewer'`, 기존 `'member'`는 `'editor'` 자동 호환), `canEditItems`, `canManageStructure`, `updateMemberRole` 추가.
- [db.ts](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/services/db.ts): `dbService.groups.updateMemberRole(groupId, targetUserId, role)` 구현.
- [schema.sql](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/supabase/schema.sql): `group_members_update` RLS 정책에서 소유자(`is_group_owner`)가 멤버의 `role`을 변경할 수 있도록 확장.

### 2. 소유자 멤버 권한 전환 UI & 구조/휴지통 안전 가드 ([SettingsTab.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/SettingsTab.tsx))
- **가족 공유 멤버 목록**: 각 멤버별 권한 배지(`👑 소유자` / `✏️ 공동 편집` / `👀 보기 전용`) 표시 및 소유자용 **`[보기 전용]` / `[편집 허용]`** 1탭 전환 버튼 추가.
- **보관위치 관리**: 공간·수납처·세부위치 삭제는 `canManageStructure`(소유자 전용) 가드 적용.
- **휴지통**: `[전체 비우기]` 및 개별 `[영구 삭제]`는 소유자 전용, `[복원]`은 소유자 및 공동 편집 멤버에게 허용.

### 3. `보기 전용(viewer)` 멤버 읽기 전용 가드
- [AddTab.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/AddTab.tsx): 보기 전용 권한으로 참여 중일 때 전용 안내 화면 표시.
- [ItemDetailBottomSheet.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/ItemDetailBottomSheet.tsx), [ExploreTab.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/ExploreTab.tsx), [SearchTab.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/SearchTab.tsx): 물건 상세 바텀시트에서 `[수정하기]` / `[삭제]` 버튼 대신 `👀 보기 전용 권한으로 참여 중이에요 (수정·삭제 불가)` 안내 표시.

---

## 검증 결과
- **타입 검사**: `npx tsc --noEmit` 0 오류 통과
- **프로덕션 빌드**: `npm run build` (`vite build && ait build`) 정상 통과
