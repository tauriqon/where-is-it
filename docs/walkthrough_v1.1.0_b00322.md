# Walkthrough — v1.1.0 (b00322)

## 변경 요약
공통 바텀시트 컴포넌트([BottomSheet.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/BottomSheet.tsx)) 상단 헤더 및 드래그 핸들(`--`)에 **아래로 당기거나 빠르게 던져서(플릭) 닫는 제스처**를 추가했습니다.

---

## 주요 변경 사항

### 1. 바텀시트 스와이프/플릭 다운 닫기
- **헤더 전체 터치 인식**: 상단 `--` 바를 포함한 `.bottom-sheet-header` 영역(`X` 닫기 버튼 제외)을 터치해 아래로 내리면 시트가 손가락에 맞춰 1:1로 이동하며 배경 어둡기도 비례해 옅어집니다.
- **거리 + 속도(던지기) 판정**:
  - `90px` 이상 아래로 당기거나,
  - `24px` 이상 이동하면서 하향 속도 `0.45 px/ms` 이상으로 빠르게 던지면 `180ms` 슬라이드 아웃 애니메이션 후 자동으로 닫힙니다.
  - 기준 미달 시 원래 위치로 부드럽게 복원됩니다.
- **WebView 충돌 방지 및 기존 동작 호환**:
  - `touch-action: none` 및 `setPointerCapture` 적용으로 모바일 WebView 스크롤 튕김을 방지했습니다.
  - 기존 `X` 버튼, 바깥 영역 탭, `--` 바 단순 탭 닫기는 그대로 유지됩니다.
  - 공통 `BottomSheet`에 구현되어 홈·위치 탐색·검색·설정 등 모든 바텀시트에 일괄 적용됩니다.

---

## 검증 결과
- **TypeScript TDZ 체크**: `BottomSheet.tsx` 내 `TS2448`/`TS2454` 오류 없음 확인
- **프로덕션 빌드**: `npm run build` (`vite build && ait build`) 정상 통과
