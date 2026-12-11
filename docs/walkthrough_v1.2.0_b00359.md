# Walkthrough — v1.2.0 (b00359)

## 변경 요약
**Phase 3 (`v1.2.0`) Step 6 — `[보관 중 / 꺼냄]` 원탭 상태 토글**을 구현했습니다. 이제 서랍이나 수납함에서 물건을 꺼내 사용 중일 때 1탭으로 `꺼냄` 상태를 표시하고, 가족 공유 시 누가 꺼냈는지도 함께 확인할 수 있습니다.

---

## 주요 변경 사항

### 1. DB 스키마 & 상태 관리
- [schema.sql](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/supabase/schema.sql), [index.ts](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/types/index.ts): `items.is_checked_out` (`boolean default false`) 및 `items.checked_out_by` (`text default null`) 추가.
- [DataContext.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/contexts/DataContext.tsx): `toggleItemCheckOut(id, actorName)` 추가 (전면 광고 트리거에서 제외해 빠른 1탭 UX 보장).
  - `[꺼내기]` 시: `is_checked_out = true`, `checked_out_by = 사용자 호칭`
  - `[제자리로]` 시: `is_checked_out = false`, `checked_out_by = null`로 깔끔하게 복귀.

### 2. 상세 바텀시트 공통 원탭 토글 ([CheckOutStatusBar.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/CheckOutStatusBar.tsx))
- [ItemDetailBottomSheet.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/ItemDetailBottomSheet.tsx), [ExploreTab.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/ExploreTab.tsx), [SearchTab.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/SearchTab.tsx) 3곳의 상세 시트에 공통 적용.
- `👀 보기 전용(viewer)` 권한 멤버에게는 현재 상태(`꺼내 사용 중`)만 표시하고 토글 버튼은 숨김 처리.

### 3. 목록·검색 `📤 꺼냄` 배지 & 홈 `지금 꺼내 둔 물건` 브리핑
- [HomeTab.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/HomeTab.tsx), [ExploreTab.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/ExploreTab.tsx), [SearchTab.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/SearchTab.tsx)의 리스트/그리드 카드에 `📤 꺼냄` 배지 표시.
- [HomeTab.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/HomeTab.tsx)에 꺼내 둔 물건이 1개 이상일 때만 노출되는 **`지금 꺼내 둔 물건`** 브리핑 섹션 추가 (탭 시 바로 상세 시트를 열어 `[제자리로]` 처리 가능).

---

## 검증 결과
- **타입 검사**: `npx tsc --noEmit` 0 오류 통과
- **프로덕션 빌드**: `npm run build` (`vite build && ait build`) 정상 통과
