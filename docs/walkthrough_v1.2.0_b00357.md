# Walkthrough — v1.2.0 (b00357)

## 변경 요약
`✨ 1컷 다중 등록`([AddTab.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/AddTab.tsx))의 용어·레이아웃·중복 버튼을 사용자 친화적으로 정제했습니다.

---

## 주요 변경 사항 ([AddTab.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/AddTab.tsx))
1. **쉬운 용어로 통일**: `✂️ 물건별 크롭` → **`✂️ 개별 사진`** (`🖼️ 전체 사진` · `사진 안 함`과 직관적인 대구 구성).
2. **2줄 카드로 물건 이름 잘림 해소**:
   - 1줄: `[체크]` `[썸네일]` **`[물건 이름 입력칸 — 전체 폭 확보]`** `[×]`
   - 2줄: `[- 수량 +]` + **`[상세 옵션]`** 버튼 + 배지/태그
3. **중복 버튼 정제**: 사진 우측 상단 `[×]`와 기능이 겹치던 `인식된 물건` 헤더의 `[초기화]` 버튼을 제거해 헤더를 `[전체 해제]` `[+ 추가]`만으로 간결하게 정리.

---

## 검증 결과
- **타입 검사**: `npx tsc --noEmit` 0 오류 통과
- **프로덕션 빌드**: `npm run build` (`vite build && ait build`) 정상 통과
