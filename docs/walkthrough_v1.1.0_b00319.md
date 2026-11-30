# Walkthrough — v1.1.0 (b00319)

## 변경 요약
검색 탭([SearchTab.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/SearchTab.tsx)) 초기 화면에 **자동 무한 스크롤 전체 물건 목록**을 추가하고, 모바일 가로폭에서 잘리던 **검색 입력창 placeholder 텍스트**를 간결하게 개선했습니다.

---

## 주요 변경 사항

### 1. 검색 초기 화면 `전체 물건` 목록 + 자동 무한 스크롤
- **검색어가 비어 있을 때도 전체 물건 탐색 가능**: `최근 검색어`와 `자주 찾는 태그` 바로 아래에 `전체 물건 N개` 섹션을 표시합니다.
- **검색 결과와 동일한 UI/UX 통일**:
  - 우측 상단 `리스트(≡) / 2열 사진(⊞)` 보기 전환 토글 지원 (`wii_search_view_mode` 연동)
  - 2개 이상 공간에 물건이 분포할 경우 `전체 N` / `공간별 카운트` 빠른 필터 칩 제공
- **성능 최적화 (무한 스크롤 & 이미지 지연 로딩)**:
  - 초기 렌더링은 **20개**로 제한하고, 하단 감지 요소(`loadMoreSentinelRef`)가 뷰포트 하단 `200px` 이내에 진입하면 `IntersectionObserver`로 **20개씩 자동 추가 렌더링**합니다.
  - 검색어 변경 또는 공간 필터 변경 시 표시 개수가 자동으로 20개로 초기화됩니다.
  - 리스트/그리드 모든 썸네일 `<img>`에 `loading="lazy" decoding="async"`를 적용해 대량 물건에서도 초기 진입과 스크롤 부하를 최소화했습니다.

### 2. 검색어 입력창 기본 텍스트(Placeholder) 잘림 수정
- 기존: `"물건명, 초성(예: ㅇㅍ), 태그, 설명 검색"` (`paddingLeft: 48px`)
- 변경: `"이름, 초성(ㅇㅍ), 태그 검색"` (`paddingLeft: 44px`, `fontSize: 15px`)
- 모바일 화면에서도 안내 문구가 오른쪽으로 잘리지 않고 끝까지 깔끔하게 표시됩니다.

---

## 검증 결과
- **TypeScript TDZ 체크**: `SearchTab.tsx` 내 `TS2448`/`TS2454` 오류 없음 확인
- **프로덕션 빌드**: `npm run build` (`vite build && ait build`) 정상 통과
