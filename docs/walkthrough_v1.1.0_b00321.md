# Walkthrough — v1.1.0 (b00321)

## 변경 요약
검색 탭([SearchTab.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/SearchTab.tsx))에서 스크롤할 때도 **공간 필터 칩(`전체 N`, `📚 서재 6` 등)이 상단에 고정**되어 언제든 다른 공간으로 즉시 전환할 수 있도록 개선했습니다.

---

## 주요 변경 사항

### 1. 검색창 + 공간 필터 칩 상단 고정(Sticky)
- 기존에는 검색 입력창만 상단에 고정되어, 목록을 아래로 스크롤하면 공간 필터 칩이 화면 위로 사라졌습니다.
- **검색창 + 공간 필터 칩 2줄만** 상단 Sticky 영역에 배치하고, `전체 물건 N개` + `리스트/2열 사진 토글` 줄은 스크롤과 함께 자연스럽게 올라가도록 구성해 상단 고정 높이 부담을 최소화했습니다.
- 검색창 포커스(`최근 검색어 · 자주 찾는 태그` 화면) 시에는 공간 필터 칩이 자동으로 숨겨집니다.

### 2. 공간 칩 전환 시 자동 상단 스크롤 보정
- 목록을 아래로 스크롤한 상태에서 다른 공간 필터 칩을 탭하면, `listTopRef.scrollIntoView`(`scrollMarginTop: 115px`)로 목록 최상단으로 부드럽게 이동해 필터 전환 직후 바로 첫 항목부터 확인할 수 있습니다.

---

## 검증 결과
- **TypeScript TDZ 체크**: `SearchTab.tsx` 내 `TS2448`/`TS2454` 오류 없음 확인
- **프로덕션 빌드**: `npm run build` (`vite build && ait build`) 정상 통과
