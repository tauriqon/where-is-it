# Walkthrough — v1.1.0 (b00325)

## 변경 요약
바텀시트([BottomSheet.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/BottomSheet.tsx))의 스와이프/플릭 다운 닫기 임계값을 실수 방지 및 손맛에 맞게 상향 조정했습니다.

---

## 주요 변경 사항

### 1. 바텀시트 닫기 임계값 조정
- **천천히 드래그 닫기 거리**: `90px` → **`200px`**
- **빠르게 던지기(플릭) 최소 이동 거리**: `24px` → **`50px`** (`velocityY >= 0.45 px/ms`)
- 살짝 건드리거나 조금만 내렸을 때 의도치 않게 닫히는 경우를 줄이고, 확실히 내리거나 던질 때만 닫히도록 감도를 개선했습니다.

---

## 검증 결과
- **TypeScript TDZ 체크**: `BottomSheet.tsx` 내 `TS2448`/`TS2454` 오류 없음 확인
- **프로덕션 빌드**: `npm run build` (`vite build && ait build`) 정상 통과
