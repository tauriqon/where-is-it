# Walkthrough — v1.1.0-b00311

## 변경 요약
- **물건 등록(`AddTab`) 진입 시 `Cannot access 'Le' before initialization` 크래시 긴급 수정**
  - [AddTab.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/AddTab.tsx)에서 보관위치 드롭다운 자동 스크롤 `useEffect`가 `isSpaceDropdownOpen` / `isStorageDropdownOpen` / `isSectionDropdownOpen` 상태 선언보다 위쪽에 배치되어 발생하던 Temporal Dead Zone(TDZ) `ReferenceError`를 수정했습니다.
  - 해당 `useEffect`를 드롭다운 상태 선언 바로 아래로 이동하고, 주요 컴포넌트 전체에 대해 TypeScript TDZ 검사(`TS2448`/`TS2454`) 통과를 확인했습니다.

## 수정 파일
- `src/components/AddTab.tsx`
- `src/version.ts` (`b00310` → `b00311`)
- `.env` (`v1.1.0-b00310` → `v1.1.0-b00311`)

## 빌드 및 검증
- TypeScript TDZ 검사 (`TS2448`/`TS2454`) 0건 확인
- `npm run build` (`vite build && ait build`) 정상 통과 (`family-inventory.ait` 생성 확인)
