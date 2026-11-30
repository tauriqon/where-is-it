# Walkthrough — v1.1.0 (b00331)

## 변경 요약
공통 보관 위치 선택기([EditLocationPicker.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/EditLocationPicker.tsx))에서 `⌄` 아이콘(또는 요약 카드)을 눌러 3단계 위치 선택 박스를 펼칠 때, **3단계 전체가 화면 안에 보이도록 자동 스크롤**을 추가했습니다.

---

## 주요 변경 사항

### 1. 보관 위치 펼침(`⌄`) 시 자동 스크롤 추가
- `isExpanded`가 `false → true`로 전환될 때 `expandedBoxRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' })`를 실행해, 펼쳐진 `1단계(공간) ~ 3단계(세부위치)` 박스 전체가 하단 고정 버튼 위로 한 번에 보이도록 개선했습니다.
- `scrollMarginTop: 12px`, `scrollMarginBottom: 16px`을 함께 적용해 화면 위아래 여백도 자연스럽게 확보했습니다.
- 최초 마운트 시(위치가 아직 선택되지 않아 처음부터 펼쳐진 상태)에는 불필요하게 스크롤이 내려가지 않도록 `prevExpandedRef`로 사용자 펼침 동작만 감지합니다.

---

## 검증 결과
- **TypeScript TDZ 체크**: `EditLocationPicker.tsx` 내 `TS2448`/`TS2454` 오류 없음 확인
- **프로덕션 빌드**: `npm run build` (`vite build && ait build`) 정상 통과
