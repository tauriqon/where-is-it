# Walkthrough — v1.1.0-b00312

## 변경 요약
- **홈 화면에서 유통기한 도래 물건을 '유통기한 없음(N/A)'으로 수정해도 목록에서 사라지지 않던 버그 수정**
  - [ItemDetailBottomSheet.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/ItemDetailBottomSheet.tsx#L495)의 `handleSaveEdit`에서 유통기한을 해제할 때 `expiration_date`에 `null` 대신 `undefined`를 전달하고 있었습니다.
  - JSON 직렬화 시 `undefined` 필드가 누락되어 Supabase `UPDATE` 요청에 포함되지 않으면서 기존 유통기한이 그대로 남던 문제를 `editHasExpiration ? (editExpirationDate || null) : null`로 수정했습니다.
  - 이제 홈 화면 바텀시트에서 '유통기한 없음(N/A)'으로 수정 완료하면 즉시 DB에 `null`로 반영되어 `유통기한 도래 물건` 목록에서 바로 사라집니다.

## 수정 파일
- `src/components/ItemDetailBottomSheet.tsx`
- `src/version.ts` (`b00311` → `b00312`)
- `.env` (`v1.1.0-b00311` → `v1.1.0-b00312`)

## 빌드 및 검증
- `npm run build` (`vite build && ait build`) 정상 통과 (`family-inventory.ait` 생성 확인)
