import { createClient } from '@supabase/supabase-js';
import { nativeStorage } from './services/nativeStorage';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

// Supabase가 올바르게 설정되었는지 확인
export const isSupabaseConfigured = 
  !!supabaseUrl && 
  supabaseUrl.trim() !== '' && 
  !supabaseUrl.includes('your-project-id') &&
  !!supabaseAnonKey && 
  supabaseAnonKey.trim() !== '' && 
  !supabaseAnonKey.includes('your-anon-key');

/**
 * [v1.2.2 핵심] Supabase Auth 세션 전용 토스 네이티브 영구 저장소 어댑터
 * - 새 버전(.ait) 배포/오리진 변경으로 WebView localStorage가 초기화되어도
 *   토스 네이티브 Storage에 백업된 Supabase 세션(refresh_token)을 자동 복원하여
 *   소유자·가족 기기 모두 기존 user_id, 공유 보관소, 호칭이 절대 풀리지 않도록 보장.
 */
const tossSupabaseStorageAdapter = {
  getItem: async (key: string): Promise<string | null> => {
    try {
      const localVal = localStorage.getItem(key);
      if (localVal) {
        // 기존 localStorage 세션을 토스 네이티브 Storage에도 안전하게 미러링
        void nativeStorage.setItem(key, localVal);
        return localVal;
      }
    } catch {
      // ignore localStorage read errors
    }

    // localStorage가 비어 있다면 토스 네이티브 Storage에서 영구 백업 세션 복원
    const nativeVal = await nativeStorage.getItem(key);
    if (nativeVal) {
      try {
        localStorage.setItem(key, nativeVal);
      } catch {
        // ignore
      }
      return nativeVal;
    }

    // [v1.2.2] v1.2.1 → v1.2.2 첫 업데이트 시 이전 오리진 localStorage에서 기존 세션 자동 이관
    const migratedVal = await nativeStorage.getFromPreviousOrigin(key);
    if (migratedVal) {
      return migratedVal;
    }
    return null;
  },

  setItem: async (key: string, value: string): Promise<void> => {
    await nativeStorage.setItem(key, value);
  },

  removeItem: async (key: string): Promise<void> => {
    await nativeStorage.removeItem(key);
  },
};

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        storage: tossSupabaseStorageAdapter,
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    })
  : null;

if (!isSupabaseConfigured) {
  console.warn(
    '⚠️ Supabase environment variables are not configured. The app will automatically run in local storage simulation mode.'
  );
}
