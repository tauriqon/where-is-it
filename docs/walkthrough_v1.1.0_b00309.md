# Walkthrough — v1.1.0-b00309

## 변경 요약
**`추가 정보 수정 ▾` / `추가 정보 입력 ▾`** 아코디언을 열었을 때 펼쳐진 항목(유통기한·수량·태그·메모)이 바텀시트/화면 하단 밖으로 펼쳐져 보이지 않던 현상을 자동 스크롤로 해결했습니다.

1. **아코디언 오픈 시 부드러운 자동 스크롤 (`scrollIntoView`) 적용**
   - [ExploreTab.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/ExploreTab.tsx), [SearchTab.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/SearchTab.tsx), [ItemDetailBottomSheet.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/ItemDetailBottomSheet.tsx), [AddTab.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/AddTab.tsx)에서 추가 정보 토글을 여는 즉시 아코디언 헤더가 상단으로 부드럽게 올라오며 내부 입력 카드들이 눈앞에 바로 보이도록 개선했습니다.

## 수정 파일
- `src/components/ExploreTab.tsx`
- `src/components/SearchTab.tsx`
- `src/components/ItemDetailBottomSheet.tsx`
- `src/components/AddTab.tsx`
- `src/version.ts` (`b00308` → `b00309`)
- `.env` (`v1.1.0-b00308` → `v1.1.0-b00309`)

## 빌드 및 검증
- `npm run build` (`vite build && ait build`) 정상 통과 (`family-inventory.ait` 생성 확인)
