# Walkthrough — v1.1.0-b00313

## 변경 요약
**새 물건 등록(`AddTab`)**과 **물건 정보 수정 3곳(`홈`, `위치 탐색`, `검색`)**의 **유통기한 설정** 및 **태그 입력** UI를 직관적이고 간결한 공통 컴포넌트로 전면 개편했습니다.

1. **직관적인 유통기한 설정 컴포넌트 (`ExpirationDateField`)** ([ExpirationDateField.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/ExpirationDateField.tsx))
   - 헷갈리던 이중 부정 체크박스(`☑ 유통기한 없음 (N/A)`)와 비활성 가짜 입력칸을 제거하고, 토스 스타일 **`ON / OFF` 토글 스위치**로 변경했습니다.
   - **OFF 상태**: 깔끔한 1줄 카드(`유통기한 설정 · 알림을 받으려면 켜주세요`)로 표시되며, 카드나 스위치를 누르면 바로 켜집니다.
   - **ON 상태**: 날짜 선택창과 함께 **`+1주` · `+1개월` · `+3개월` · `+6개월` · `+1년`** 원터치 빠른 기간 칩을 제공하여 터치 한 번으로 유통기한을 입력할 수 있습니다.
2. **스마트·간략 태그 편집 컴포넌트 (`TagEditorField`)** ([TagEditorField.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/TagEditorField.tsx))
   - 선택된 태그는 깔끔한 `#태그 ×` 칩으로 표시하고, 기존 태그 목록에서는 **이미 선택된 태그를 제외**하여 위·아래 중복 노출을 없앴습니다.
   - 평소에는 **`기존 태그 선택 (N) ▾`** 기본 접힘 토글로 슬림하게 유지되며, 입력창에 글자를 입력하면 매칭되는 기존 태그만 자동으로 바로 제안합니다.
3. **4개 화면 전체 통일 적용 및 번들 경량화**
   - [AddTab.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/AddTab.tsx), [ExploreTab.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/ExploreTab.tsx), [SearchTab.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/SearchTab.tsx), [ItemDetailBottomSheet.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/ItemDetailBottomSheet.tsx)에 일괄 적용했습니다.

## 수정 파일
- `src/components/ExpirationDateField.tsx` (신규)
- `src/components/TagEditorField.tsx` (신규)
- `src/components/AddTab.tsx`
- `src/components/ExploreTab.tsx`
- `src/components/SearchTab.tsx`
- `src/components/ItemDetailBottomSheet.tsx`
- `src/version.ts` (`b00312` → `b00313`)
- `.env` (`v1.1.0-b00312` → `v1.1.0-b00313`)

## 빌드 및 검증
- TypeScript TDZ 검사 (`TS2448`/`TS2454`) 0건 확인
- `npm run build` (`vite build && ait build`) 정상 통과 (`family-inventory.ait` 생성 확인)
