# Walkthrough — v1.1.0-b00310

## 변경 요약
**새 물건 등록(`AddTab`)**의 보관위치(1·2·3단계) 드롭다운에도 수정 화면과 동일한 **인라인 펼침 목록 + 자동 스크롤**을 적용했습니다. (`추가 정보 입력 ▾` 자동 스크롤은 이전 빌드에서 적용 완료)

1. **보관위치 1·2·3단계 드롭다운 인라인 전환 및 자동 스크롤**
   - [AddTab.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/AddTab.tsx)에서 `position: absolute` + 투명 `fixed` 백드롭을 제거하고, 자연스럽게 아래로 펼쳐지는 인라인 스크롤 목록(`maxHeight: 210px`, `-webkit-overflow-scrolling: touch`)으로 변경했습니다.
   - 드롭다운을 여는 즉시 `scrollIntoView({ behavior: 'smooth', block: 'nearest' })`로 하단 고정 `[저장] [취소]` 바 위로 목록 전체와 `+ 새 ○○ 추가하기` 버튼이 깔끔하게 보이도록 자동 스크롤합니다.

## 수정 파일
- `src/components/AddTab.tsx`
- `src/version.ts` (`b00309` → `b00310`)
- `.env` (`v1.1.0-b00309` → `v1.1.0-b00310`)

## 빌드 및 검증
- `npm run build` (`vite build && ait build`) 정상 통과 (`family-inventory.ait` 생성 확인)
