# Walkthrough — v1.2.0 (b00355)

## 변경 요약
홈 화면([HomeTab.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/HomeTab.tsx))의 섹션 제목을 **`최근 활동 물건` → `최근 정리한 물건`**으로 자연스럽게 개선하고, **기본 `6개` 노출 · `1컷 다중 등록` 직후에는 등록된 개수만큼 유동 확장 · 단건 등록 시 기본 `6개`로 자동 복귀**하도록 구현했습니다.

---

## 주요 변경 사항
- **홈 섹션 제목 변경 및 유동 노출 개수 적용** ([HomeTab.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/HomeTab.tsx)):
  - `최근 활동 물건` → **`최근 정리한 물건`**
  - `wii_home_recent_limit` 값을 읽어 기본 `6개`, 1컷 다중 등록 직후에는 `Math.max(6, 등록 개수)`만큼 노출.
- **등록 모드별 노출 개수 동기화** ([AddTab.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/AddTab.tsx)):
  - `1컷 다중 등록` 저장 성공 시 `wii_home_recent_limit`를 `Math.max(6, targets.length)`로 저장.
  - `단건 등록` 저장 성공 시 `wii_home_recent_limit`를 제거해 기본 `6개`로 자동 복귀.

---

## 검증 결과
- **타입 검사**: `npx tsc --noEmit` 0 오류 통과
- **프로덕션 빌드**: `npm run build` (`vite build && ait build`) 정상 통과
