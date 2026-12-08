# Walkthrough — v1.2.0 (b00350)

## 변경 요약
**Phase 3 (`v1.2.0`) Step 4 (🥇 서랍 1컷 다중 인식 & 원탭 일괄 등록)**와 **Step 5 (🥈 동의어·상황 기반 AI 태그 확장)**를 함께 구현했습니다. 이제 서랍이나 선반 전체를 사진 1장으로 찍으면 AI가 여러 물건(최대 12개)과 실생활 동의어·상황 태그를 한 번에 추출하고, 체크리스트에서 확인·수정 후 원탭으로 일괄 저장할 수 있습니다.

---

## 주요 변경 사항

### 1. Edge Function `recognize-item` 고도화 ([index.ts](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/supabase/functions/recognize-item/index.ts))
- **`mode: 'multi'` 지원 추가**: 서랍/선반/냉장고 사진 1장에서 배경 가구를 제외하고 보관 물건 최대 12개를 `{ name, quantity, tags }` 배열로 추출 및 정제(`parseAndSanitizeMultiResponse`, 중복 제거·수량 1~99 클램프).
- **동의어·상황 기반 시맨틱 태그 프롬프트 확장 (Step 5)**: 단건(`item`)·다중(`multi`) 모드 모두에서 단순 카테고리뿐 아니라 실생활 동의어·용도·상황 키워드 태그(예: `여권` → `해외여행, 비행기, 신분증`, `C타입 케이블` → `충전기, 충전선`)를 자동 추천해 기존 검색 엔진에서 시맨틱 검색 체감을 극대화.

### 2. 클라이언트 AI Vision 다중 인식 서비스 ([aiVision.ts](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/services/aiVision.ts))
- `recognizeMultipleItems(file, existingTags)` 추가: 다중 객체 식별 정밀도를 위해 1024px JPEG로 전송하며, 구버전 Edge Function 응답(`{ name, tags }`)이 오더라도 단일 항목 배열로 안전하게 폴백.

### 3. 물건 등록 화면 `✨ 1컷 다중` 모드 추가 ([AddTab.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/AddTab.tsx))
- 고정 상단 헤더에 **`단건` | `✨ 1컷 다중`** 2탭 전환 토글 추가 (기존 단건 등록 UX 100% 유지).
- **1컷 다중 등록 워크플로우**:
  1. 서랍/선반 사진 1장 촬영 또는 앨범 선택 (`이 사진을 각 물건에 함께 첨부` 옵션 기본 ON — 사진은 Storage에 1회만 업로드해 공유).
  2. 공통 보관 위치(`EditLocationPicker`) 선택.
  3. AI 추출 체크리스트에서 체크 선택/해제, 이름 인라인 수정, 수량(`-`/`+`) 조절, 같은 위치 중복 경고(`⚠️ 같은 위치에 이미 있음`), AI 동의어 태그 확인, `+ 항목 추가` 지원.
  4. 하단 고정 푸터 **`[N개 한 번에 저장]`** 버튼으로 원탭 일괄 저장.

---

## 검증 결과
- **타입 검사**: `npx tsc --noEmit` 0 오류 통과
- **프로덕션 빌드**: `npm run build` (`vite build && ait build`) 정상 통과
