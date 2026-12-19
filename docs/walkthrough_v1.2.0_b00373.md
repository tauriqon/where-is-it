# Walkthrough — `v1.2.0-b00373`

## 개요
- **버전**: `v1.2.0-b00373`
- **목적**: **Phase 3 Step 9** — 홈 상단 **'자주 찾는 물건 📌 핀(Pin)'** 고정 기능 구현 (가족 각자 기기별로 독립 고정 가능한 방식 B 채택)

## 구현 내역
1. **`src/contexts/DataContext.tsx`**
   - 보관소별 로컬 저장소 키(`wii_pinned_items_${activeGroup.id}`) 기반의 `pinnedItemIds`, `isItemPinned(itemId)`, `togglePinItem(itemId)` 추가 (최대 20개, 최신 고정순).
   - 가족 공유 시 구성원마다 각자 자주 찾는 물건을 간섭 없이 독립적으로 고정할 수 있으며, `보기 전용(viewer)` 멤버도 자유롭게 사용 가능.
   - 별도 DB SQL 실행 및 `updated_at` 변동 없이 0ms 즉시 반영.

2. **`src/components/PinToggleButton.tsx`** (신규 공용 컴포넌트)
   - 홈(`ItemDetailBottomSheet.tsx`), 위치 탐색(`ExploreTab.tsx`), 검색(`SearchTab.tsx`) 3곳의 물건 상세 바텀시트(`CheckOutStatusBar` 하단)에 **`자주 찾는 물건 고정` / `내 홈 상단에 고정됨`** 원탭 토글 바 배치.

3. **`src/components/HomeTab.tsx`**
   - `현재 꺼내 둔 물건` 바로 아래에 **`자주 찾는 물건`** 섹션 추가 (고정 물건이 1개 이상일 때만 노출, 삭제된 물건은 활성 `items` 매칭으로 자동 제외).
   - 세로 공간을 절약하는 **가로 스크롤 컴팩트 카드**(`썸네일 + 물건명 + 위치 요약 + 📌 / 📤 꺼냄 배지`)로 표시하며, 탭 시 즉시 물건 상세 바텀시트 오픈.
   - 4개 이상일 때 헤더 우측에 **`더보기 >`** 버튼 노출 → 탭 시 **`자주 찾는 물건 (N)` 바텀시트**에서 전체 확인 및 개별 `[해제]` 지원 (안드로이드/토스 뒤로가기 연동).

4. **로드맵 및 버전 업데이트**
   - `docs/roadmap_and_summary.md`: Step 9 완료 (`✅ b00373`), 마지막 단계 Step 10 표시.
   - `src/version.ts`: `b00372` → `b00373`
   - `.env`: `v1.2.0-b00372` → `v1.2.0-b00373`

## 검증
- `npx tsc --noEmit`: 0 errors
- `npm run build`: `vite build` 및 `ait build` 성공
