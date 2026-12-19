# Walkthrough — `v1.2.0-b00375`

## 개요
- **버전**: `v1.2.0-b00375`
- **목적**: 신규 자연 유입 사용자의 첫 등록 전환율 및 리텐션 제고, 그리고 토스 광고 활성 유지를 위한 **1페이지 웰컴 모달 · 빈 홈 30초 퀵 스타트 · 설정 30초 핵심 사용 가이드 · 광고 임계값 조정** 구현

## 구현 내역
1. **신규 사용자용 1페이지 웰컴 모달** ([`src/components/WelcomeModal.tsx`](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/WelcomeModal.tsx), `src/App.tsx`, `src/components/AddTab.tsx`)
   - 최초 방문 시(`items.length === 0 && localStorage['wii_onboarding_seen_v1'] !== '1'`) 1페이지 풀스크린 웰컴 화면 자동 노출.
   - 핵심 가치 3줄 카드(`서랍 1컷 AI 다중 등록`, `정확한 이름 몰라도 바로 검색`, `가족 실시간 공유 & 꺼냄 표시`)와 메인 CTA **`✨ 지금 서랍 1장 찍어보기`**(누르면 `AddTab` 1컷 다중 모드로 직행) 제공.
2. **빈 홈 화면(`0개`) → 30초 첫 등록 가이드 카드** ([`src/components/HomeTab.tsx`](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/HomeTab.tsx))
   - 물건 0개일 때 기존의 단순 회색 안내 박스 대신 **`✨ 서랍 사진 1장으로 AI 다중 등록`** CTA 및 추천 물건 퀵 칩(`🛂 여권`, `💊 상비약`, `🔌 충전기 · 건전지` — 탭 시 등록 화면에 이름 자동 프리필) 제공.
3. **설정 > 「30초 핵심 사용 가이드」 바텀시트** ([`src/components/SettingsTab.tsx`](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/SettingsTab.tsx))
   - 설정 메인 메뉴 최상단에 `사용 가이드` 항목 추가 → 5개 핵심 기능 아코디언 카드 + 하단 `✨ 첫 소개 화면 보기` 버튼(웰컴 화면 재오픈).
4. **전면 광고 노출 조건 현실화** ([`src/services/ads.ts`](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/services/ads.ts))
   - `MIN_ITEMS_FOR_ADS`: `10` → **`5`**
   - `SAVE_EDIT_FREQUENCY`: `5` → **`4`**, `SEARCH_VIEW_FREQUENCY`: `7` → **`5`** *(5분 쿨다운 유지)*
5. **버전 업데이트**
   - `src/version.ts`: `b00374` → `b00375`
   - `.env`: `v1.2.0-b00374` → `v1.2.0-b00375`

## 검증
- `npx tsc --noEmit`: 0 errors
- `npm run build`: `vite build` 및 `ait build` 성공
