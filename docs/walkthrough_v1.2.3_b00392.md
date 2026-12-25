# Walkthrough — v1.2.3 (b00392)

## 개요
2026년 12월 26일 시행되는 앱인토스 **인앱 광고 운영 정책(자연 유입 500명 미만 미니앱 광고 회수 및 `1005`/`1003` 에러 처리 필수 준수)**에 100% 대응하도록 `src/services/ads.ts`에 Circuit Breaker 및 백오프 에러 처리를 적용했습니다.

---

## 주요 변경 사항

### 1. 인앱 광고 에러 코드 분기 & 반복 요청 차단 — `src/services/ads.ts`
- **[src/services/ads.ts](file:///Users/daewookim/.gemini/antigravity/scratch/where-is-it/src/services/ads.ts)**
  - `extractAdErrorCode()`: 토스 SDK 에러 객체(`code`, `errorCode`, 중첩 `error`, 메시지 문자열)에서 공식 에러 코드 `1005` / `1003` 추출.
  - **`1005 (광고가 제한된 지면 — 광고 회수 상태)`**: 수신 즉시 `isAdPlacementRestricted = true` 전환하여 해당 세션 동안 모든 전면/보상형 광고 로드 및 노출 요청을 전면 중단(불필요한 반복 요청 0건, 사전 안내 토스트 미노출).
  - **`1003 (광고 재고 부족)` · `failedToShow` · 기타 `onError` · 타임아웃**: 로딩 상태를 즉시 해제하고 최소 **3분(`RETRY_BACKOFF_MS = 180,000ms`) 백오프**를 적용해 짧은 간격 반복 요청 차단.
  - **`triggerRewardedAd()` 안정화**: `1005`·`failedToShow`·`onError`·타임아웃 시에도 화면 멈춤이나 테스트 알림창 없이 정상 통과하도록 안전 가드 적용.
  - `isAdRestricted()` 헬퍼 export 추가.

---

## 검증 결과
- `npx tsc --noEmit`: 통과 (0 errors)
- `npm run build` (`vite build && ait build`): 통과 (`family-inventory.ait` 생성 완료, `deploymentId: 01a2ac25-44ce-7bac-a456-cae14a7c6a49`)
