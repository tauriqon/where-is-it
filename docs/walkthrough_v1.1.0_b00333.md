# Walkthrough — v1.1.0 (b00333)

## 변경 요약
물건 등록([AddTab.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/AddTab.tsx))의 화면 및 스크롤 레이아웃을 `[물건 정보 수정]` 바텀시트([BottomSheet.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/BottomSheet.tsx))와 동일한 **`[상단 고정 헤더] + [가운데 독립 스크롤 본문] + [하단 고정 푸터]`** flex 구조로 완전 통일했습니다.

---

## 주요 변경 사항

### 1. `AddTab` 3단 Flex 구조 통일 ([App.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/App.tsx), [AddTab.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/AddTab.tsx))
- `activeTab === 'add'`일 때 `<main>`의 외곽 스크롤과 패딩을 비활성화하고 flex 컬럼 컨테이너로 전환했습니다.
- **고정 상단 헤더**: `+ 물건 등록` 타이틀이 상단에 고정되어 스크롤해도 사라지지 않습니다.
- **가운데 독립 스크롤 본문**: `bodyScrollRef`가 헤더와 푸터 사이 영역만 독립 스크롤되어 본문이 하단 버튼 뒤로 비치거나 이중 하단 여백이 생기지 않습니다.
- **고정 하단 액션 푸터**: 기존의 `position: fixed` 부유 바를 `BottomSheet`와 동일한 flex 하단 푸터(`minHeight: 46px`, `flex: 2 / 1`)로 교체하고 `form="add-item-form"`으로 연결했습니다.

### 2. `EditLocationPicker` 하단 스크롤 마진 정리
- 등록·수정 양쪽 모두 하단 고정 푸터 위에서 스크롤 영역이 깔끔하게 끝나므로 [EditLocationPicker.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/EditLocationPicker.tsx)의 `scrollMarginBottom`을 `20px`로 통일했습니다.

---

## 검증 결과
- **TypeScript TDZ 체크**: `App.tsx`, `AddTab.tsx`, `EditLocationPicker.tsx` 내 `TS2448`/`TS2454` 오류 없음 확인
- **프로덕션 빌드**: `npm run build` (`vite build && ait build`) 정상 통과
