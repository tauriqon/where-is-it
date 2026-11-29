# Walkthrough — v1.1.0-b00301

## 변경 요약
1. **물건 등록 추가 정보(`추가 정보 입력 (선택)`) 전체 카드 그룹화 및 통일감 개선**
   - [AddTab.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/AddTab.tsx) 내 `유통기한`, `개인 물건`, `수량`, `태그`, `설명 및 메모` 5개 항목 모두 동일한 둥근 그룹 카드(`var(--bg-subtle)` + `var(--border-medium)`)로 명확히 구획했습니다.
   - 카드 내부 입력창·날짜·메모 영역은 흰색(`#fff`) 배경을 적용해 대비와 가독성을 높였습니다.
2. **`수량` 스테퍼 컴팩트 1줄화**
   - 과도하게 크던 `40px` 원형 버튼을 `32px` 아담한 버튼으로 조정하고, 왼쪽 `수량` 라벨과 오른쪽 `[-] 1 [+]` 스테퍼를 **1줄 가로 배치**하여 전체 밸런스를 맞췄습니다.
3. **사진 하단 안내 문구 개선**
   - 사진 미리보기 하단의 `[AI 분석 완료 ...]` 바를 제거하고, **`📷 사진을 터치하면 다시 촬영하거나 변경할 수 있어요`** 안내 문구(클릭 시 사진 선택창 바로 오픈)로 교체했습니다.

## 수정 파일
- `src/components/AddTab.tsx`
- `src/version.ts` (`b00300` → `b00301`)
- `.env` (`v1.1.0-b00300` → `v1.1.0-b00301`)

## 빌드 및 검증
- `npm run build` (`vite build && ait build`) 정상 통과 (`family-inventory.ait` 생성 확인)
