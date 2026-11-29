# Walkthrough — v1.1.0-b00300

## 변경 요약
물건 등록 화면(`AddTab`)에서 불필요한 스크롤을 획기적으로 줄여, **스크롤 없이 한 화면에서 즉시 물건을 등록**할 수 있도록 4가지 UX 개선을 모두 적용했습니다.

1. **선택 항목 `추가 정보 입력 (선택) ▾` 아코디언 기본 접힘**
   - [AddTab.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/AddTab.tsx)에서 유통기한 · 개인 물건 설정 · 수량 · 태그 · 설명 및 메모를 하나의 접힘 아코디언으로 정리했습니다.
   - 접힌 상태에서도 AI가 자동 입력한 태그 수(`태그 N`), 수량(`수량 N`), 유통기한, 메모 여부를 요약 뱃지로 한눈에 확인할 수 있습니다.
2. **`[저장]` / `[취소]` 하단 고정 시트(Bottom Fixed Sheet) 적용**
   - [App.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/App.tsx)에서 물건 등록 화면(`activeTab === 'add'`) 진입 시 하단 네비게이션 탭 바와 플로팅 최상단 이동 버튼을 숨겨 입력 공간을 확보했습니다.
   - [AddTab.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/AddTab.tsx) 하단에 `[저장]` / `[취소]` 버튼을 고정 배치하여 스크롤 없이 언제든 바로 저장할 수 있습니다.
3. **3단계 보관 위치 1줄 요약 카드 자동 접힘**
   - 이전 사용 위치가 기억되었거나 3단계(공간·수납처·세부위치)가 모두 선택된 경우 `📍 거실 › 장식장 › 1단 [변경]` 1줄 요약 카드로 컴팩트하게 표시합니다.
   - `[변경]`을 누르거나 아직 선택되지 않은 단계가 있을 때만 3단계 드롭다운을 펼치며, 3단계 세부위치를 선택하면 자동으로 다시 요약 카드로 접힙니다.
4. **사진 미리보기 & 폼 간격 다이어트**
   - 사진 첨부 전 영역(`minHeight: 96px`)과 첨부 후 미리보기 높이(`height: 164px`)를 컴팩트하게 최적화하고 폼 간격(`gap: 16px`)을 정돈해 한 화면에 필수 항목이 모두 들어오도록 개선했습니다.

## 수정 파일
- `src/components/AddTab.tsx`
- `src/App.tsx`
- `src/version.ts` (`b00299` → `b00300`)
- `.env` (`v1.1.0-b00299` → `v1.1.0-b00300`)

## 빌드 및 검증
- `npm run build` (`vite build && ait build`) 정상 통과 (`family-inventory.ait` 생성 확인)
