# Walkthrough — v1.1.0 (b00341)

## 변경 요약
물건 등록([AddTab.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/AddTab.tsx))에서 AI가 물건 이름과 태그를 채워준 뒤 **다른 사진으로 변경할 경우, 새 사진에 맞춰 이름과 태그를 자동으로 다시 인식해 갱신**하도록 개선했습니다.

---

## 주요 변경 사항

### 1. AI 자동 입력 상태에서 사진 변경 시 자동 재인식
- `aiAutoFilledRef`를 추가해 현재 이름이 AI가 채운 값인지 추적합니다.
- 사용자가 직접 이름을 수정(`onChange`)하면 `aiAutoFilled`가 즉시 `false`로 전환되어 수동 입력 내용을 보호합니다.
- 아직 직접 수정하지 않은 상태(`aiAutoFilled === true`)에서 다른 사진을 선택/촬영하면 새 사진 기준으로 AI가 이름과 태그를 다시 분석해 업데이트합니다.

---

## 검증 결과
- **TypeScript TDZ 체크**: `AddTab.tsx` 내 `TS2448`/`TS2454` 오류 없음 확인
- **프로덕션 빌드**: `npm run build` (`vite build && ait build`) 정상 통과
