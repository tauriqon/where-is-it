# Walkthrough — v1.1.0 (b00342)

## 변경 요약
토스 앱인토스 전면 광고 지면(`ait.v2.live.41b1a3be69b94e33`)의 미노출(23일간 0회)로 인한 삭제 예정 안내에 대응해, **전면 광고 로드 완료(`loaded`) 보장 · 백그라운드 프리로드**를 구현하고 **최소 보관 물건 기준을 30개에서 10개로 완화·단일화**했습니다.

---

## 주요 변경 사항

### 1. 전면 광고 로드-후-노출(`load → loaded → show`) 정상화 ([ads.ts](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/services/ads.ts))
- **기존 문제**: `GoogleAdMob.loadAppsInTossAdMob()` 호출 직후 로드 완료(`loaded`) 이벤트를 기다리지 않고 즉시 `showAppsInTossAdMob()`을 호출해, 캐시된 광고가 없을 때 조용히 실패(`failedToShow`)하고 5분 쿨다운만 소비되는 문제가 있었습니다.
- **개선**:
  - `loadInterstitialAd()`를 추가해 `isAppsInTossAdMobLoaded()` 캐시 확인 → 미로드 시 `loadAppsInTossAdMob()`의 `'loaded'` 이벤트까지 안전하게 대기(8초 타임아웃, 중복 로드 요청 병합).
  - `preloadInterstitialAd()`를 추가해 보관 물건이 10개 이상일 때와 광고 종료 후 다음 광고를 백그라운드에서 미리 로드.
  - 광고가 실제로 준비(`isReady === true`)된 경우에만 사전 안내 토스트(`"💡 잠시 후 안내 광고가 표시됩니다."`)를 띄우고 재생해, 로드 실패 시 오안내와 불필요한 5분 쿨다운을 방지.
  - 실제 노출(`show`/`impression`/`dismissed`) 성공 시에만 5분 쿨다운(`LAST_SHOWN_TIME`)을 기록하고, 동시 중복 호출 방지 가드(`isShowingInterstitial`)와 시작 무응답 타임아웃(10초)을 추가.

### 2. 전면 광고 노출 최소 기준 `10개` 완화 및 상수 단일화
- `MIN_ITEMS_FOR_ADS`를 `30` → `10`으로 낮추고 `export`하여 [DataContext.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/contexts/DataContext.tsx)와 [SearchTab.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/components/SearchTab.tsx)에 하드코딩되어 있던 `>= 30` 조건을 모두 `MIN_ITEMS_FOR_ADS`로 통일했습니다.
- [DataContext.tsx](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/contexts/DataContext.tsx)에서 `items.length >= MIN_ITEMS_FOR_ADS`가 되는 시점에 자동으로 `preloadInterstitialAd()`를 호출합니다.

---

## 검증 결과
- **TypeScript 체크**: `src/services/ads.ts`, `src/contexts/DataContext.tsx`, `src/components/SearchTab.tsx` 오류 없음 확인
- **프로덕션 빌드**: `npm run build` (`vite build && ait build`) 정상 통과
