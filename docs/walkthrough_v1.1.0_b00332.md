# Walkthrough — v1.1.0 (b00332)

## 변경 요약
물건 등록(`AddTab`)과 물건 수정 바텀시트(`BottomSheet`) 모두에서 `EditLocationPicker`의 `⌄` 펼침 및 드롭다운 자동 스크롤이 **하단 고정 바에 가리지 않고 동일하게 동작**하도록 통일했습니다.

---

## 원인 및 수정 내용

### 1. `AddTab` 하단 고정 바(`position: fixed`) 대응 스크롤 보정
- **원인**: `AddTab`의 하단 `[저장] [취소]` 바가 스크롤 영역 위에 `position: fixed`로 떠 있어, 기존 `block: 'nearest'` + `scrollMarginBottom: '16px'`만으로는 펼쳐진 위치 선택 영역이 하단 고정 바 뒤로 가려져 자동 스크롤이 거의 작동하지 않는 것처럼 보였습니다.
- **수정** ([EditLocationPicker.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/EditLocationPicker.tsx)):
  - `⌄` 펼침 시 `block: 'start'`(`scrollMarginTop: '14px'`)로 통일해 등록·수정 어느 화면에서나 `📍 보관 위치` 박스가 화면 상단에 맞춰 깔끔하게 올라오도록 변경했습니다.
  - 펼쳐진 박스 및 1·2·3단계 드롭다운 목록(`activeDropdownRef`) 모두 `scrollMarginBottom: '96px'`을 적용해 `AddTab`의 하단 고정 바 위로도 충분히 여유 있게 보이도록 맞췄습니다.

---

## 검증 결과
- **TypeScript TDZ 체크**: `EditLocationPicker.tsx` 내 `TS2448`/`TS2454` 오류 없음 확인
- **프로덕션 빌드**: `npm run build` (`vite build && ait build`) 정상 통과
