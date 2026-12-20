import { Storage as TossNativeStorage } from '@apps-in-toss/web-framework';

/**
 * [v1.2.2] 토스 앱인토스 공식 네이티브 영구 저장소(Storage) 래퍼
 * - WebView localStorage는 새 버전(.ait) 배포/오리진 변경/캐시 정리 시 초기화될 수 있으나,
 *   토스 네이티브 Storage는 앱이 종료·업데이트되어도 기기에 영구 유지됨.
 * - 토스 앱 외부(일반 웹 브라우저)에서는 localStorage로 안전하게 폴백.
 */
export const NATIVE_STORAGE_KEYS = {
  MASTER_CODE: 'wii_native_master_code',
  ACTIVE_GROUP_ID: 'wii_native_active_group_id',
  MY_NICKNAME: 'wii_native_my_nickname',
  ONBOARDING_SEEN: 'wii_native_onboarding_seen',
} as const;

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
};
