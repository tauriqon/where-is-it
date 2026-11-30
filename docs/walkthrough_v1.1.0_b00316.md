# Walkthrough — v1.1.0-b00316

## 변경 요약
- **태그 입력 박스 안내 문구 잘림 수정** ([TagEditorField.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/TagEditorField.tsx))
  - 모바일 화면에서 길어 잘리던 placeholder(`태그 입력 또는 기존 태그 검색`)를 간결한 **`태그 입력 또는 검색`**(`13.5px`)으로 조정하여 모든 화면 너비에서 온전히 보이도록 개선했습니다.

## 수정 파일
- `src/components/TagEditorField.tsx`
- `src/version.ts` (`b00315` → `b00316`)
- `.env` (`v1.1.0-b00315` → `v1.1.0-b00316`)

## 빌드 및 검증
- `npm run build` (`vite build && ait build`) 정상 통과 (`family-inventory.ait` 생성 확인)
