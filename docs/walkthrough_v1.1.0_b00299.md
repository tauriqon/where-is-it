# Walkthrough — v1.1.0-b00299

## 변경 요약
- **공간·수납처·세부 위치 추가 완료 알림창(`alert`) 제거 및 비차단 토스트 전환**
  - [SettingsTab.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/SettingsTab.tsx)의 `handleLocationSubmit`에서 추가 완료 시 뜨던 블로킹 확인창(`alert(...)`)을 제거했습니다.
  - 대신 성공 햅틱 피드백(`triggerHaptic('success')`)과 자연스러운 2초 비차단 토스트(`showToast`)를 띄우며 즉시 이전 화면(물건 등록 화면 또는 보관위치 추가 화면)으로 전환되도록 개선했습니다.

## 수정 파일
- `src/components/SettingsTab.tsx`
- `src/version.ts` (`b00298` → `b00299`)
- `.env` (`v1.1.0-b00298` → `v1.1.0-b00299`)

## 빌드 및 검증
- `npm run build` (`vite build && ait build`) 정상 통과 (`family-inventory.ait` 생성 확인)
