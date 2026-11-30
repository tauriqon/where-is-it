# Walkthrough — v1.1.0-b00317

## 변경 요약
- **유통기한 설정 안내 문구 명확화** ([ExpirationDateField.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/ExpirationDateField.tsx))
  - 푸시 알림으로 오해할 수 있던 부제(`알림을 받으려면 켜주세요`)를 실제 동작에 맞게 **`만료 임박 시 홈 화면에 표시돼요`**로 수정했습니다.

## 수정 파일
- `src/components/ExpirationDateField.tsx`
- `src/version.ts` (`b00316` → `b00317`)
- `.env` (`v1.1.0-b00316` → `v1.1.0-b00317`)

## 빌드 및 검증
- `npm run build` (`vite build && ait build`) 정상 통과 (`family-inventory.ait` 생성 확인)
