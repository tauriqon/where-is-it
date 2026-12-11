# Walkthrough — `v1.2.0-b00365`

## 개요
- **버전**: `v1.2.0-b00365`
- **목적**: **Phase 3 Step 7** — 상위 보관위치(공간·수납처·세부위치) 삭제 시 하위 물건을 잃어버리지 않고 **'미분류' 안전 이동** 또는 **'30일 휴지통' 이동** 중 선택해 일괄 정리할 수 있는 보존 가드 바텀시트 구현

## 구현 내역
1. **`src/contexts/DataContext.tsx`**
   - `ensureUnclassifiedSection(excludeSectionIds)` 헬퍼 추가: `'미분류 > 임시 보관함 > 기본 칸'`을 자동 조회하고 없으면 생성하여 재사용.
   - `deleteLocationWithGuard(type, id, mode)` 통합 메서드 추가:
     - `mode: 'unclassified'`: 하위 활성 물건과 기존 휴지통 물건을 모두 `'미분류 > 임시 보관함 > 기본 칸'`으로 이동(`section_id` 업데이트)한 뒤 선택한 위치만 삭제.
     - `mode: 'trash'`: DB의 `ON DELETE CASCADE`로 휴지통 물건까지 영구 삭제되는 사고를 막기 위해, 안전한 위치(`미분류` 또는 잔여 세부위치)로 `section_id`를 선이동한 뒤 `softDelete` 처리하여 30일 내 언제든 복원 가능하도록 보호.
     - `mode: 'empty'`: 하위 활성 물건이 없는 빈 위치 일괄 삭제 시에도, 혹시 연결돼 있던 기존 휴지통 물건이 있다면 안전 위치로 선이동 후 삭제.
     - 완료 후 `refreshData(true)`로 전체 트리 및 휴지통 상태 정합성 동기화.

2. **`src/components/SettingsTab.tsx`**
   - 기존의 단순 차단 `alert`를 **「보관위치 삭제 옵션」 바텀시트**로 교체 (보관소 소유자 전용 `canManageStructure` 유지).
   - 삭제 대상 경로(`공간 > 수납처 > 세부위치`)와 하위 수납처/세부위치/물건 개수를 배지로 요약 표시.
   - **하위 물건이 1개 이상일 때**:
     - `📦 물건은 '미분류'로 옮기고 위치만 삭제 (추천)` — 대상 자체가 `'미분류'`인 경우 자동 비활성화 및 안내 문구 표시.
     - `🗑️ 물건도 함께 30일 휴지통으로 보내고 삭제`
   - **하위 물건은 없고 빈 위치만 있을 때**:
     - `하위 빈 위치와 함께 삭제` 원클릭 버튼 제공.
   - 안드로이드/토스 뒤로가기 시 바텀시트 닫기(`registerBackHandler`) 연동.

3. **로드맵 및 버전 업데이트**
   - `docs/roadmap_and_summary.md`: Step 7 완료 (`✅ b00365`) 및 다음 단계 Step 8 표시.
   - `src/version.ts`: `b00364` → `b00365`
   - `.env`: `v1.2.0-b00364` → `v1.2.0-b00365`

## 검증
- `npx tsc --noEmit`: 0 errors
- `npm run build`: `vite build` 및 `ait build` 성공
