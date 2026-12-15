# Walkthrough — `v1.2.0-b00368`

## 개요
- **버전**: `v1.2.0-b00368`
- **목적**: **Phase 3 Step 8** — `위치 탐색` 탭의 **물건 다중 선택 일괄 이동**과 `설정 > 보관위치 관리`의 **수납처 / 세부위치 통째 이동(Move)** 구현

## 구현 내역
1. **`src/contexts/DataContext.tsx`**
   - `moveStorageToSpace(storageId, targetSpaceId)` 추가: 수납처를 다른 공간으로 통째 이동 (목표 공간 내 중복 이름 검증 포함, 하위 세부위치와 물건 그대로 유지).
   - `moveSectionToStorage(sectionId, targetStorageId)` 추가: 세부위치를 다른 수납처로 통째 이동 (목표 수납처 내 중복 이름 검증 포함, 하위 물건 그대로 유지).
   - 물건 일괄 이동은 Step 7에서 구축한 `moveItemsToSection` 공용 함수 재사용.

2. **`src/components/ExploreTab.tsx`**
   - 세부위치(Level 4) 물건 목록 상단에 `보관된 물건 N개` + **`[일괄 이동]`** 버튼 추가 (`canEditItems` 권한 & 다른 세부위치가 존재할 때 노출).
   - **「물건 일괄 이동」 바텀시트**: 물건 체크리스트(기본 전체 선택 + 전체 선택/해제) + 목표 3계층 위치 선택기(`공간 > 수납처 > 세부 위치`, 현재 위치 제외) + 안드로이드/토스 뒤로가기 연동.

3. **`src/components/SettingsTab.tsx`**
   - `설정 > 보관위치 관리`의 각 수납처 및 세부위치 카드에 **`[이동]`**(`ArrowRightLeft`) 아이콘 버튼 추가 (보관소 소유자 전용 `canManageStructure`).
   - **「수납처 통째 이동」 / 「세부 위치 통째 이동」 바텀시트**:
     - 함께 이동되는 하위 세부위치·물건 개수 요약 표시.
     - 현재 소속 부모를 제외한 목표 공간 / 목표 공간·수납처 선택기 제공.
     - 이동 완료 시 대상 공간·수납처 아코디언을 자동으로 펼쳐 결과 즉시 확인 가능.

4. **로드맵 및 버전 업데이트**
   - `docs/roadmap_and_summary.md`: Step 8 완료 (`✅ b00368`), 다음 단계 Step 9 표시.
   - `src/version.ts`: `b00367` → `b00368`
   - `.env`: `v1.2.0-b00367` → `v1.2.0-b00368`

## 검증
- `npx tsc --noEmit`: 0 errors
- `npm run build`: `vite build` 및 `ait build` 성공
