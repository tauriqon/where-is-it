# Walkthrough — v1.2.0 (b00344)

## 변경 요약
**Phase 3 (`v1.2.0`) Step 2 — 30일 스마트 휴지통 (`Soft Delete` & 원클릭 복원)**을 구현했습니다. 이제 실수로 물건을 삭제해 5초 실행 취소가 지나더라도, **설정 > 휴지통**에서 30일간 안전하게 보관된 물건을 사진과 함께 원클릭으로 복원할 수 있습니다.

---

## 주요 변경 사항

### 1. DB 스키마 & Soft Delete 데이터 계층
- [schema.sql](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/supabase/schema.sql): `public.items`에 `deleted_at timestamp with time zone default null` 컬럼과 `idx_items_group_deleted_at` 인덱스 추가.
- [index.ts](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/types/index.ts): `Item` 인터페이스에 `deleted_at?: string | null` 추가.
- [db.ts](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/services/db.ts):
  - `dbService.items.softDelete(id)`: `deleted_at` 기록(Storage 사진 30일 보존). `deleted_at` 컬럼 미반영 환경에서는 기존 하드 삭제로 안전 폴백.
  - `dbService.items.restore(id, fallbackSectionId?)`: `deleted_at = null` 복원(원래 세부위치가 삭제된 경우 기본 위치로 안전 재배치).
  - `dbService.items.purgeExpired(groupId, 30)`: 30일 경과 항목 DB 행 + Storage 사진 자동 영구 파기.

### 2. 상태 분리 및 자동 만료 정리 ([DataContext.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/contexts/DataContext.tsx))
- `items`(활성 물건)와 `trashedItems`(휴지통 물건, 최근 삭제순)를 분리해 기존 홈·탐색·검색·중복 감지 화면에 전혀 영향 없이 휴지통 항목을 격리.
- 5초 Undo 토스트 만료/바로 삭제 시 영구 파기 대신 `softDelete` 실행.
- `restoreItem`, `permanentlyDeleteItem`, `emptyTrash` 액션 추가 및 데이터 로드 시 30일 초과 항목 백그라운드 자동 정리.

### 3. 설정 탭 `휴지통` 메뉴 및 전용 화면 ([SettingsTab.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/SettingsTab.tsx), [App.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/App.tsx))
- 설정 메인 메뉴에 **`휴지통`** 항목 및 보관 수량 배지 추가.
- 휴지통 전용 화면(`subPage === 'trash'`):
  - 30일 자동 삭제 안내 및 `[전체 비우기]` 버튼(위험 확인 모달 포함)
  - 각 항목별 썸네일, 원래 위치, `D-N` 남은 일수 배지(3일 이하 강조), 원클릭 **`[복원]`**, 개별 **`[영구 삭제]`** 제공.

---

## 검증 결과
- **타입 검사**: `npx tsc --noEmit` 0 오류 통과
- **프로덕션 빌드**: `npm run build` (`vite build && ait build`) 정상 통과
