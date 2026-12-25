import { GoogleAdMob } from '@apps-in-toss/web-framework';
import { showToast } from '../utils/toast';

const INTERSTITIAL_AD_GROUP_ID = import.meta.env.VITE_INTERSTITIAL_AD_GROUP_ID || 'ait.v2.live.41b1a3be69b94e33';
const REWARDED_AD_GROUP_ID = import.meta.env.VITE_REWARDED_AD_GROUP_ID || 'test-rewarded-ad';

// 로컬 스토리지 키 관리
const STORAGE_KEYS = {
  SAVE_EDIT_COUNT: 'wii_ad_save_edit_count',
  SEARCH_VIEW_COUNT: 'wii_ad_search_view_count',
  LAST_SHOWN_TIME: 'wii_ad_last_shown_time',
} as const;

// 광고 정책 상수
export const MIN_ITEMS_FOR_ADS = 5; // 5개 이상 보관 시 노출 대상
const SAVE_EDIT_FREQUENCY = 4; // 등록/수정 4회마다 1회
const SEARCH_VIEW_FREQUENCY = 5; // 검색상세 5회마다 1회
const COOLDOWN_MS = 5 * 60 * 1000; // 최소 5분 시간 쿨다운 (300,000ms)
const LOAD_TIMEOUT_MS = 8000; // 광고 로드 최대 대기 시간 (8초)
const SHOW_START_TIMEOUT_MS = 10000; // 광고 시작 이벤트 대기 타임아웃 (10초)
const RETRY_BACKOFF_MS = 3 * 60 * 1000; // 로드/노출 실패(1003/기타 오류) 시 최소 3분 재시도 금지

// 앱인토스 공식 인앱 광고 에러 코드 (2026-12-26 광고 운영 정책 대응)
const AD_ERROR_NO_FILL = 1003; // 광고 재고 부족
const AD_ERROR_RESTRICTED_PLACEMENT = 1005; // 광고가 제한된 지면 (광고 회수 상태)

// 전면 광고 로드/재생 상태 관리 (중복 로드, 동시 송출, 실패 반복 요청 방지)
let isInterstitialLoaded = false;
let interstitialLoadPromise: Promise<boolean> | null = null;
let isShowingInterstitial = false;
let isAdPlacementRestricted = false; // 1005 수신 시 해당 세션 광고 요청 전면 중단
let nextAllowedLoadTime = 0; // 실패(1003/네트워크/타임아웃) 후 백오프 종료 시각

/**
 * 광고 제한(1005) 상태 여부 반환 (UI에서 광고 버튼 숨김 분기용)
 */
export const isAdRestricted = (): boolean => isAdPlacementRestricted;

/**
 * 토스 SDK 광고 에러 객체/문자열에서 공식 에러 코드(1005, 1003 등)를 안전하게 추출
 */
const extractAdErrorCode = (err: unknown): number | null => {
  if (typeof err === 'number' && Number.isFinite(err)) return err;
  if (typeof err === 'string') {
    if (err.includes('1005')) return AD_ERROR_RESTRICTED_PLACEMENT;
    if (err.includes('1003')) return AD_ERROR_NO_FILL;
    return null;
  }
  if (err && typeof err === 'object') {
    const obj = err as Record<string, unknown>;
    const rawCode =
      obj.code ??
      obj.errorCode ??
      (obj.error && typeof obj.error === 'object'
        ? (obj.error as Record<string, unknown>).code ?? (obj.error as Record<string, unknown>).errorCode
        : undefined);
    if (typeof rawCode === 'number' && Number.isFinite(rawCode)) return rawCode;
    if (typeof rawCode === 'string') {
      const parsed = parseInt(rawCode, 10);
      if (Number.isFinite(parsed)) return parsed;
    }
    const msg = typeof obj.message === 'string' ? obj.message : JSON.stringify(obj);
    if (msg.includes('1005')) return AD_ERROR_RESTRICTED_PLACEMENT;
    if (msg.includes('1003')) return AD_ERROR_NO_FILL;
  }
  return null;
};

/**
 * 광고 로드/노출 에러 공통 처리 (1005 세션 중단 / 1003·기타 3분 백오프)
 */
const handleAdFailure = (context: string, err?: unknown): void => {
  const code = extractAdErrorCode(err);
  isInterstitialLoaded = false;

  if (code === AD_ERROR_RESTRICTED_PLACEMENT) {
    isAdPlacementRestricted = true;
    console.warn(`[Ads] ${context}: Placement restricted (1005). Halting all ad requests for this session.`);
    return;
  }

  nextAllowedLoadTime = Date.now() + RETRY_BACKOFF_MS;
  if (code === AD_ERROR_NO_FILL) {
    console.warn(`[Ads] ${context}: No ad fill (1003). Backing off for ${RETRY_BACKOFF_MS / 1000}s.`);
  } else {
    console.warn(`[Ads] ${context}: Ad failed (code=${code ?? 'unknown'}). Backing off for ${RETRY_BACKOFF_MS / 1000}s.`, err);
  }
};

/**
 * 안전한 로컬 스토리지 숫자 읽기
 */
const getStoredNumber = (key: string, defaultValue: number = 0): number => {
  try {
    const val = localStorage.getItem(key);
    return val !== null ? parseInt(val, 10) || defaultValue : defaultValue;
  } catch {
    return defaultValue;
  }
};

/**
 * 안전한 로컬 스토리지 숫자 저장
 */
const setStoredNumber = (key: string, value: number): void => {
  try {
    localStorage.setItem(key, value.toString());
  } catch (e) {
    console.warn(`[Ads] Failed to save ${key} to localStorage:`, e);
  }
};

/**
 * 전면 광고를 미리 로드하고 'loaded' 이벤트를 대기합니다.
 * - 이미 캐시되어 있으면 즉시 true 반환
 * - 중복 로드 요청은 하나의 Promise로 병합
 */
export const loadInterstitialAd = async (timeoutMs: number = LOAD_TIMEOUT_MS): Promise<boolean> => {
  // 1005(광고가 제한된 지면) 수신 시 세션 내 추가 요청 전면 중단
  if (isAdPlacementRestricted) {
    return false;
  }

  // 직전 로드 실패(1003/네트워크/타임아웃) 백오프 기간 중 짧은 간격 반복 요청 차단
  if (Date.now() < nextAllowedLoadTime) {
    return false;
  }

  const canLoad = typeof GoogleAdMob !== 'undefined' &&
                  GoogleAdMob?.loadAppsInTossAdMob?.isSupported &&
                  GoogleAdMob.loadAppsInTossAdMob.isSupported();

  if (!canLoad) {
    return false;
  }

  // 네이티브 캐시 상태 먼저 확인 (지원 시)
  try {
    if (GoogleAdMob?.isAppsInTossAdMobLoaded?.isSupported?.()) {
      const cached = await GoogleAdMob.isAppsInTossAdMobLoaded({
        adGroupId: INTERSTITIAL_AD_GROUP_ID,
      });
      if (cached) {
        isInterstitialLoaded = true;
        return true;
      }
      isInterstitialLoaded = false;
    } else if (isInterstitialLoaded) {
      return true;
    }
  } catch (err) {
    console.warn('[Ads] Failed to check cached ad status:', err);
  }

  if (interstitialLoadPromise) {
    return interstitialLoadPromise;
  }

  interstitialLoadPromise = new Promise<boolean>((resolve) => {
    let settled = false;
    let cleanup: (() => void) | undefined;

    const finish = (loaded: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        cleanup?.();
      } catch {
        // ignore cleanup error
      }
      isInterstitialLoaded = loaded;
      resolve(loaded);
    };

    const timer = setTimeout(() => {
      handleAdFailure(`Interstitial load timed out (${timeoutMs}ms)`);
      finish(false);
    }, timeoutMs);

    try {
      cleanup = GoogleAdMob.loadAppsInTossAdMob({
        options: { adGroupId: INTERSTITIAL_AD_GROUP_ID },
        onEvent: (event) => {
          console.log('[Ads] Interstitial Load Event:', event.type);
          if (event.type === 'loaded') {
            nextAllowedLoadTime = 0;
            finish(true);
          }
        },
        onError: (err) => {
          handleAdFailure('Interstitial load onError', err);
          finish(false);
        },
      });
    } catch (e) {
      handleAdFailure('Interstitial load crash', e);
      finish(false);
    }
  }).finally(() => {
    interstitialLoadPromise = null;
  });

  return interstitialLoadPromise;
};

/**
 * 백그라운드에서 전면 광고를 미리 로드합니다. (비차단)
 */
export const preloadInterstitialAd = (): void => {
  loadInterstitialAd().catch((err) => {
    console.warn('[Ads] Background preload failed:', err);
  });
};

/**
 * 전면 광고 송출 코어 로직
 * - 5분 쿨다운 검증
 * - 광고 로드 완료('loaded') 보장 후 사전 안내 토스트 노출 (실패 시 오안내 방지)
 * - 실제 노출 성공 시에만 쿨다운 기록 및 다음 광고 백그라운드 프리로드
 */
const showInterstitialCore = async (reason: string): Promise<boolean> => {
  if (isAdPlacementRestricted) {
    return false;
  }

  if (isShowingInterstitial) {
    console.log(`[Ads] Interstitial already showing. Skipping: ${reason}`);
    return false;
  }

  const now = Date.now();
  const lastShownTime = getStoredNumber(STORAGE_KEYS.LAST_SHOWN_TIME, 0);

  // 1. 5분 시간 쿨다운 검증
  if (now - lastShownTime < COOLDOWN_MS) {
    const remainingSec = Math.ceil((COOLDOWN_MS - (now - lastShownTime)) / 1000);
    console.log(`[Ads] Cooldown active (${remainingSec}s remaining). Skipping ad for: ${reason}`);
    return false;
  }

  const isSupported = typeof GoogleAdMob !== 'undefined' &&
                      GoogleAdMob?.showAppsInTossAdMob?.isSupported &&
                      GoogleAdMob.showAppsInTossAdMob.isSupported();

  if (!isSupported) {
    showToast('💡 잠시 후 안내 광고가 표시됩니다.', 2200, 'info');
    await new Promise(resolve => setTimeout(resolve, 1000));
    setStoredNumber(STORAGE_KEYS.LAST_SHOWN_TIME, Date.now());
    console.log(`[Ads] AdMob not supported in this environment (${reason}). Showing simulated interstitial ad.`);
    showToast('📺 [광고 시뮬레이션] 무료 보관 안내 광고가 정상 완료되었습니다.', 2500, 'success');
    return true;
  }

  isShowingInterstitial = true;
  try {
    // 2. 광고가 로드되어 있는지 먼저 보장 (미로드 시 loaded 이벤트까지 대기)
    const isReady = await loadInterstitialAd(LOAD_TIMEOUT_MS);
    if (!isReady) {
      console.warn(`[Ads] Interstitial ad not ready (${reason}). Skipping without cooldown.`);
      return false;
    }

    // 3. 광고 준비 완료 후 사용자에게 부드러운 사전 안내 토스트 노출 (돌발 팝업 방지 UX)
    showToast('💡 잠시 후 안내 광고가 표시됩니다.', 2200, 'info');
    await new Promise(resolve => setTimeout(resolve, 1000));

    // 4. 광고 재생
    const shown = await new Promise<boolean>((resolve) => {
      let settled = false;
      let didShowOrImpress = false;
      let cleanup: (() => void) | undefined;

      const finish = (result: boolean) => {
        if (settled) return;
        settled = true;
        clearTimeout(startTimer);
        try {
          cleanup?.();
        } catch {
          // ignore cleanup error
        }
        resolve(result);
      };

      // 광고가 아예 열리지 않고 무응답일 때를 대비한 안전 타임아웃 (show/impression 수신 시 해제)
      const startTimer = setTimeout(() => {
        if (!didShowOrImpress) {
          handleAdFailure('Interstitial show start timed out');
          finish(false);
        }
      }, SHOW_START_TIMEOUT_MS);

      try {
        cleanup = GoogleAdMob.showAppsInTossAdMob({
          options: { adGroupId: INTERSTITIAL_AD_GROUP_ID },
          onEvent: (event) => {
            console.log('[Ads] Interstitial Event:', event.type);
            if (event.type === 'show' || event.type === 'impression') {
              didShowOrImpress = true;
              clearTimeout(startTimer);
              isInterstitialLoaded = false;
              setStoredNumber(STORAGE_KEYS.LAST_SHOWN_TIME, Date.now());
            } else if (event.type === 'dismissed') {
              isInterstitialLoaded = false;
              if (!didShowOrImpress) {
                setStoredNumber(STORAGE_KEYS.LAST_SHOWN_TIME, Date.now());
              }
              finish(true);
            } else if (event.type === 'failedToShow') {
              handleAdFailure('Interstitial failedToShow', event);
              finish(false);
            }
          },
          onError: (err) => {
            handleAdFailure('Interstitial show onError', err);
            finish(false);
          },
        });
      } catch (e) {
        handleAdFailure('Interstitial show crash', e);
        finish(false);
      }
    });

    // 5. 노출 종료 후 다음 광고를 백그라운드에서 미리 로드
    if (shown) {
      setTimeout(() => preloadInterstitialAd(), 1500);
    }
    return shown;
  } finally {
    isShowingInterstitial = false;
  }
};

/**
 * [정책 1] 물건 등록 및 수정 시 광고 트리거
 * - 보관 물건 10개 이상 보유 시에만 활성화
 * - 등록/수정 5회마다 1회 노출
 * - 직전 광고 노출 후 5분 쿨다운 필수 충족
 */
export const triggerSaveEditAd = async (totalItemCount: number): Promise<boolean> => {
  if (totalItemCount < MIN_ITEMS_FOR_ADS) {
    return false;
  }

  const currentCount = getStoredNumber(STORAGE_KEYS.SAVE_EDIT_COUNT, 0) + 1;
  setStoredNumber(STORAGE_KEYS.SAVE_EDIT_COUNT, currentCount);

  console.log(`[Ads] Save/Edit action counted: ${currentCount} (trigger at multiple of ${SAVE_EDIT_FREQUENCY})`);

  if (currentCount % SAVE_EDIT_FREQUENCY === 0) {
    return await showInterstitialCore(`Save/Edit #${currentCount}`);
  }
  // 다음 트리거에 대비해 백그라운드 프리로드
  preloadInterstitialAd();
  return false;
};

/**
 * [정책 2] 검색 결과 상세 조회 시 광고 트리거
 * - 보관 물건 10개 이상 보유 시에만 활성화
 * - 검색 상세 조회 7회마다 1회 노출
 * - 직전 광고 노출 후 5분 쿨다운 필수 충족
 */
export const triggerSearchViewAd = async (totalItemCount: number): Promise<boolean> => {
  if (totalItemCount < MIN_ITEMS_FOR_ADS) {
    return false;
  }

  const currentCount = getStoredNumber(STORAGE_KEYS.SEARCH_VIEW_COUNT, 0) + 1;
  setStoredNumber(STORAGE_KEYS.SEARCH_VIEW_COUNT, currentCount);

  console.log(`[Ads] Search View action counted: ${currentCount} (trigger at multiple of ${SEARCH_VIEW_FREQUENCY})`);

  if (currentCount % SEARCH_VIEW_FREQUENCY === 0) {
    return await showInterstitialCore(`Search View #${currentCount}`);
  }
  // 다음 트리거에 대비해 백그라운드 프리로드
  preloadInterstitialAd();
  return false;
};

/**
 * 하위 호환성을 위한 기존 triggerInterstitialAd 래퍼
 */
export const triggerInterstitialAd = async (): Promise<boolean> => {
  return triggerSaveEditAd(MIN_ITEMS_FOR_ADS);
};

/**
 * 가족 공유 활성화를 위해 보상형 동영상 광고를 재생합니다.
 */
export const triggerRewardedAd = async (onSuccess: () => void): Promise<void> => {
  // 1005(광고가 제한된 지면) 상태에서는 광고 요청 없이 기능을 정상 이용할 수 있도록 즉시 통과
  if (isAdPlacementRestricted) {
    onSuccess();
    return;
  }

  const isSupported = typeof GoogleAdMob !== 'undefined' && 
                      GoogleAdMob?.showAppsInTossAdMob?.isSupported && 
                      GoogleAdMob.showAppsInTossAdMob.isSupported();

  // 1. 토스 SDK 미지원 환경이거나 아직 토스 콘솔 광고 그룹 ID가 등록되지 않은 테스트 모드일 때
  const isTestAdGroup = REWARDED_AD_GROUP_ID.startsWith('test-');

  if (!isSupported || isTestAdGroup) {
    onSuccess();
    return;
  }

  // 2. 실토스 앱 SDK 연동 (실패·1005·타임아웃 시에도 절대 화면이 멈추지 않도록 안전 가드)
  return new Promise((resolve) => {
    let settled = false;
    let rewarded = false;
    let cleanup: (() => void) | undefined;

    const finish = (grantReward: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        cleanup?.();
      } catch {}
      if (grantReward) {
        onSuccess();
      }
      resolve();
    };

    const timer = setTimeout(() => {
      handleAdFailure('Rewarded ad timed out');
      finish(true);
    }, SHOW_START_TIMEOUT_MS);

    try {
      cleanup = GoogleAdMob.showAppsInTossAdMob({
        options: { adGroupId: REWARDED_AD_GROUP_ID },
        onEvent: (event) => {
          console.log('[Ads] Rewarded Event:', event.type);
          if (event.type === 'userEarnedReward') {
            rewarded = true;
          } else if (event.type === 'dismissed') {
            finish(rewarded);
          } else if (event.type === 'failedToShow') {
            handleAdFailure('Rewarded failedToShow', event);
            finish(true);
          }
        },
        onError: (err) => {
          handleAdFailure('Rewarded show onError', err);
          finish(true);
        },
      });
    } catch (e) {
      handleAdFailure('Rewarded show crash', e);
      finish(true);
    }
  });
};
