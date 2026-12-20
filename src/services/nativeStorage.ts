import { Storage as TossNativeStorage, Migration, User as TossUser } from '@apps-in-toss/web-framework';

/**
 * [v1.2.2] 토스 앱인토스 공식 네이티브 영구 저장소(Storage) 래퍼 + 이전 오리진 자동 이관
 * - WebView localStorage는 새 버전(.ait) 배포/오리진 변경/캐시 정리 시 초기화될 수 있으나,
 *   토스 네이티브 Storage는 앱이 종료·업데이트되어도 기기에 영구 유지됨.
 * - v1.2.1 → v1.2.2 첫 업데이트 시에는 토스 공식 getOriginStorage()로 이전 오리진의
 *   localStorage(Supabase 세션, 활성 보관소, 호칭, 온보딩 여부 등)를 자동 무중단 이관함.
 * - 토스 앱 외부(일반 웹 브라우저)에서는 localStorage로 안전하게 폴백.
 */
export const NATIVE_STORAGE_KEYS = {
  MASTER_CODE: 'wii_native_master_code',
  ACTIVE_GROUP_ID: 'wii_native_active_group_id',
  MY_NICKNAME: 'wii_native_my_nickname',
  ONBOARDING_SEEN: 'wii_native_onboarding_seen',
  SAFETY_BANNER_V122_SEEN: 'wii_v122_safety_banner_dismissed',
} as const;

let previousOriginStoragePromise: Promise<Record<string, string | null> | null> | null = null;
let tossAnonymousKeyPromise: Promise<string | null> | null = null;

/**
 * [v1.2.2] 토스 공식 User.getAnonymousKey()로 사용자별 영구 고유 해시 키를 1회 조회(메모이즈).
 * - 별도 로그인 팝업/약관 동의 없이 토스 계정 단위 영구 불변 해시 발급 (Android/iOS 5.232.0+)
 * - 앱 업데이트/캐시 삭제/재설치/기기 변경 시에도 소유자·가족 보관소와 호칭을 서버에서 자동 복원하는 키로 사용
 * - 토스 앱 외부(일반 브라우저)나 구버전 토스 앱에서는 안전하게 null 반환
 */
export const getTossAnonymousKey = (): Promise<string | null> => {
  if (tossAnonymousKeyPromise) {
    return tossAnonymousKeyPromise;
  }

  tossAnonymousKeyPromise = (async () => {
    try {
      if (typeof TossUser === 'undefined' || typeof TossUser?.getAnonymousKey !== 'function') {
        return null;
      }
      if (typeof TossUser.getAnonymousKey.isSupported === 'function' && !TossUser.getAnonymousKey.isSupported()) {
        return null;
      }
      const res = await Promise.race([
        TossUser.getAnonymousKey(),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 3500)),
      ]);
      if (res && res.type === 'HASH' && typeof res.hash === 'string' && res.hash.trim().length >= 8) {
        return res.hash.trim();
      }
      return null;
    } catch (err) {
      console.warn('[NativeStorage] User.getAnonymousKey unavailable or failed:', err);
      return null;
    }
  })();

  return tossAnonymousKeyPromise;
};

/**
 * 토스 공식 Migration API(getOriginStorage)로 이전 오리진의 localStorage를 1회 조회(메모이즈).
 * 일반 웹 브라우저나 구버전 토스 앱에서는 안전하게 null 반환.
 */
const loadPreviousOriginLocalStorage = (): Promise<Record<string, string | null> | null> => {
  if (previousOriginStoragePromise) {
    return previousOriginStoragePromise;
  }

  previousOriginStoragePromise = (async () => {
    try {
      if (typeof Migration === 'undefined' || typeof Migration?.getOriginStorage !== 'function') {
        return null;
      }
      const result = await Promise.race([
        Migration.getOriginStorage(),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 3500)),
      ]);
      if (result && result.previous && result.previous.localStorage) {
        return result.previous.localStorage;
      }
      return null;
    } catch (err) {
      console.warn('[NativeStorage] getOriginStorage unavailable or failed:', err);
      return null;
    }
  })();

  return previousOriginStoragePromise;
};

const hasNativeStorage = (): boolean => {
  try {
    return (
      typeof TossNativeStorage !== 'undefined' &&
      typeof TossNativeStorage?.getItem === 'function' &&
      typeof TossNativeStorage?.setItem === 'function'
    );
  } catch {
    return false;
  }
};

export const nativeStorage = {
  getItem: async (key: string): Promise<string | null> => {
    if (hasNativeStorage()) {
      try {
        const val = await TossNativeStorage.getItem(key);
        if (val !== null && val !== undefined && val !== '') {
          return val;
        }
      } catch (err) {
        console.warn(`[NativeStorage] getItem(${key}) failed, falling back to localStorage:`, err);
      }
    }
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },

  setItem: async (key: string, value: string): Promise<void> => {
    try {
      localStorage.setItem(key, value);
    } catch {
      // ignore localStorage errors
    }
    if (hasNativeStorage()) {
      try {
        await TossNativeStorage.setItem(key, value);
      } catch (err) {
        console.warn(`[NativeStorage] setItem(${key}) failed:`, err);
      }
    }
  },

  removeItem: async (key: string): Promise<void> => {
    try {
      localStorage.removeItem(key);
    } catch {
      // ignore
    }
    if (hasNativeStorage() && typeof TossNativeStorage.removeItem === 'function') {
      try {
        await TossNativeStorage.removeItem(key);
      } catch (err) {
        console.warn(`[NativeStorage] removeItem(${key}) failed:`, err);
      }
    }
  },

  clearAllBackupKeys: async (): Promise<void> => {
    await Promise.all([
      nativeStorage.removeItem(NATIVE_STORAGE_KEYS.MASTER_CODE),
      nativeStorage.removeItem(NATIVE_STORAGE_KEYS.ACTIVE_GROUP_ID),
      nativeStorage.removeItem(NATIVE_STORAGE_KEYS.MY_NICKNAME),
      nativeStorage.removeItem(NATIVE_STORAGE_KEYS.ONBOARDING_SEEN),
    ]);
  },

  /**
   * 이전 오리진 localStorage에서 특정 키를 조회하고, 발견 시 현재 localStorage + 네이티브 Storage로 즉시 이관
   */
  getFromPreviousOrigin: async (key: string): Promise<string | null> => {
    const prevStorage = await loadPreviousOriginLocalStorage();
    if (!prevStorage) return null;
    const prevVal = prevStorage[key];
    if (typeof prevVal === 'string' && prevVal.length > 0) {
      await nativeStorage.setItem(key, prevVal);
      return prevVal;
    }
    return null;
  },

  /**
   * 이전 오리진에 저장된 앱 설정 키(활성 보관소, 호칭, 온보딩, 알림일, 핀 목록)를 일괄 무중단 이관
   */
  migratePreviousOriginAppKeys: async (): Promise<void> => {
    const prevStorage = await loadPreviousOriginLocalStorage();
    if (!prevStorage) return;

    const mirrorKeyIfMissing = async (localKey: string, nativeKey?: string) => {
      const prevVal = prevStorage[localKey];
      if (typeof prevVal !== 'string' || prevVal.length === 0) return;
      try {
        if (!localStorage.getItem(localKey)) {
          localStorage.setItem(localKey, prevVal);
        }
      } catch {
        // ignore
      }
      if (nativeKey) {
        const existingNative = await nativeStorage.getItem(nativeKey);
        if (!existingNative) {
          await nativeStorage.setItem(nativeKey, prevVal);
        }
      }
    };

    await Promise.all([
      mirrorKeyIfMissing('wii_active_group_id', NATIVE_STORAGE_KEYS.ACTIVE_GROUP_ID),
      mirrorKeyIfMissing('wii_my_nickname', NATIVE_STORAGE_KEYS.MY_NICKNAME),
      mirrorKeyIfMissing('wii_onboarding_seen_v1', NATIVE_STORAGE_KEYS.ONBOARDING_SEEN),
      mirrorKeyIfMissing('wii_expiration_notify_days'),
    ]);

    // 기기별 핀 고정 목록(wii_pinned_items_*)도 함께 이관
    for (const [k, v] of Object.entries(prevStorage)) {
      if (k.startsWith('wii_pinned_items_') && typeof v === 'string' && v.length > 0) {
        try {
          if (!localStorage.getItem(k)) {
            localStorage.setItem(k, v);
          }
        } catch {
          // ignore
        }
      }
    }
  },
};
