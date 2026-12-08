# Walkthrough — v1.2.0 (b00352)

## 변경 요약
`✨ 1컷 다중 등록`에 **물건별 자동 이미지 추출(크롭) 저장** 기능을 추가했습니다. 서랍·선반 사진 1장을 찍으면 Gemini Vision이 각 물건의 위치 좌표(`box_2d`)까지 함께 반환하고, 앱 내부 `<canvas>`에서 여백(12%)을 더해 개별 물건 이미지를 자동으로 잘라 미리보기 및 저장합니다.

---

## 주요 변경 사항

### 1. Edge Function `box_2d` 좌표 출력 & 모델 우선순위 최적화 ([index.ts](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/supabase/functions/recognize-item/index.ts))
- `mode === 'multi'`에서 바운딩 박스 정밀도가 높은 `gemini-3.5-flash` / `gemini-3.8-flash` 모델을 우선 시도(`MULTI_CANDIDATE_MODELS`).
- 각 물건 항목에 `box_2d: [ymin, xmin, ymax, xmax]` (0~1000 정규화 정수) 반환 및 최소 크기 검증(3% 미만 비정상 좌표 자동 필터링).

### 2. 클라이언트 `<canvas>` 자동 크롭 유틸 ([aiVision.ts](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/services/aiVision.ts))
- `cropImageByBox2d(file, box2d, 0.12, 512)` 추가: iOS/Android 웹뷰 호환(`FileReader` 폴백 포함), 최대 512px 경량 JPEG(20~40KB)로 개별 `File` + 미리보기 DataURL 생성.

### 3. 다중 등록 체크리스트 썸네일 미리보기 & 3단 사진 저장 옵션 ([AddTab.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/AddTab.tsx))
- 사진 하단에 **`✂️ 물건별 크롭` | `🖼️ 전체 사진` | `사진 안 함`** 3단 선택 토글 추가 (기본값: `물건별 크롭`).
- 체크리스트 각 항목 왼쪽에 잘린 개별 썸네일(`38×38`)을 즉시 미리보기로 표시.
- 일괄 저장 시 크롭된 개별 이미지를 `Promise.all`로 병렬 업로드하며, 좌표가 없거나 크롭에 실패한 항목은 자동으로 전체 사진 1회 공유 업로드로 안전 폴백.

---

## 검증 결과
- **타입 검사**: `npx tsc --noEmit` 0 오류 통과
- **프로덕션 빌드**: `npm run build` (`vite build && ait build`) 정상 통과
