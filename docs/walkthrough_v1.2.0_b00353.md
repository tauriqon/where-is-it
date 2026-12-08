# Walkthrough — v1.2.0 (b00353)

## 변경 요약
`✨ 1컷 다중 등록`에서 `box_2d` 좌표 추가 후 응답이 지연되거나 JSON 잘림으로 0개가 반환되던 문제를 해결했습니다.

---

## 주요 변경 사항
1. **고속 모델 우선 복원 & 토큰 상한 확대** ([index.ts](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/supabase/functions/recognize-item/index.ts)):
   - `mode === 'multi'`에서도 고속 모델(`gemini-3.5-flash-lite` → `gemini-flash-lite-latest` → `gemini-3.5-flash`) 순서를 사용해 대기 시간을 대폭 단축.
   - `maxOutputTokens`를 `1200` → `2048`로 확대.
2. **잘린 JSON 부분 복구 파서 추가** ([index.ts](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/supabase/functions/recognize-item/index.ts)):
   - 응답 끝부분이 잘려 전체 `JSON.parse`가 실패하더라도, 완성된 개별 `{ "name": ... }` 객체들을 정규식으로 복구해 인식된 물건을 최대한 보존.
3. **응답 지연 vs 미인식 안내 구분** ([AddTab.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/AddTab.tsx)):
   - `result === null`(서버 지연/오류)과 `result.items.length === 0`(물건 없음) 토스트 메시지를 명확히 분리.

---

## 검증 결과
- **타입 검사**: `npx tsc --noEmit` 0 오류 통과
- **프로덕션 빌드**: `npm run build` (`vite build && ait build`) 정상 통과
