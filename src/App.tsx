import React, { useState, useEffect, useRef, Suspense } from 'react';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { DataProvider, useData } from './contexts/DataContext';
import { Home, Layers, Plus, Search, CheckCircle2, Settings, ChevronDown, ChevronUp } from 'lucide-react';
import { isSupabaseConfigured } from './supabase';
import HomeTab from './components/HomeTab';
import BottomSheet from './components/BottomSheet';
import { graniteEvent, closeView, generateHapticFeedback, Screen } from '@apps-in-toss/web-framework';
import { APP_VERSION, ENABLE_FAMILY_SYNC } from './version';
import { nativeStorage, NATIVE_STORAGE_KEYS } from './services/nativeStorage';

const ExploreTab = React.lazy(() => import('./components/ExploreTab'));
const AddTab = React.lazy(() => import('./components/AddTab'));
const SearchTab = React.lazy(() => import('./components/SearchTab'));
const SettingsTab = React.lazy(() => import('./components/SettingsTab'));
const WelcomeModal = React.lazy(() => import('./components/WelcomeModal'));

const TabLoadingFallback: React.FC = () => (
  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '280px', gap: '10px' }}>
    <div style={{ width: '32px', height: '32px', border: '3px solid var(--toss-blue-light)', borderTopColor: 'var(--toss-blue)', borderRadius: '50%', animation: 'spin 0.9s linear infinite' }} />
    <span style={{ fontSize: '13.5px', color: 'var(--text-tertiary)', fontWeight: '600' }}>화면 불러오는 중...</span>
  </div>
);

const isTossInApp = typeof window !== 'undefined' && (
  window.navigator.userAgent.toLowerCase().includes('toss') ||
  new URLSearchParams(window.location.search).get('platform') === 'toss'
);

export const triggerHaptic = (
  type:
    | 'tickWeak'
    | 'tap'
    | 'tickMedium'
    | 'softMedium'
    | 'basicWeak'
    | 'basicMedium'
    | 'success'
    | 'error'
    | 'wiggle'
    | 'confetti' = 'basicMedium'
) => {
  try {
    generateHapticFeedback({ type });
  } catch (e) {
    // 일반 브라우저 대응용 예외 처리
  }
};

const AppContent: React.FC = () => {
  const { user, loading: authLoading, authError, activeGroup, myGroups, switchActiveGroup, submitJoinRequest, familyShareUnlockedUntil, isOwner: authIsOwner } = useAuth();
  const { dbError, items, loading: dataLoading } = useData();
  const [addParams, setAddParams] = useState<{
    initialMode?: 'single' | 'multi';
    presetName?: string;
    presetLocation?: {
      spaceName: string;
      spaceIcon?: string;
      storageName: string;
      storageIcon?: string;
      sectionName: string;
    };
  } | null>(null);
  const [isWelcomeOpen, setIsWelcomeOpen] = useState(false);

  // [v1.2.0 신규 사용자 활성화] 최초 방문(물건 0개 & 미확인) 시 1페이지 웰컴 모달 자동 노출
  useEffect(() => {
    if (authLoading || dataLoading || !user) return;
    if (items.length > 0) return;
    try {
      if (localStorage.getItem('wii_onboarding_seen_v1') !== '1') {
        setIsWelcomeOpen(true);
      }
    } catch {
      // ignore storage errors
    }
  }, [authLoading, dataLoading, user, items.length]);

  const markWelcomeSeen = () => {
    try {
      localStorage.setItem('wii_onboarding_seen_v1', '1');
    } catch {
      // ignore
    }
    setIsWelcomeOpen(false);
  };
  
  // 5대 탭 통합 정의 (미완료 등록 드래프트가 있거나 직전 등록 탭 상태인 경우 복구, 그 외에는 'home' 화면)
  const [activeTab, setActiveTab] = useState<'home' | 'explore' | 'add' | 'search' | 'settings'>(() => {
    try {
      const hasDraft = localStorage.getItem('wii_add_item_draft') || sessionStorage.getItem('wii_add_item_draft');
      const savedTab = sessionStorage.getItem('wii_active_tab');
      if (savedTab === 'add' || hasDraft) {
        return 'add';
      }
    } catch {}
    return 'home';
  });
  
  // 설정 탭 내부의 하브 페이지 상태 관리 ('main' | 'manage' | 'add' | 'icons' | 'sync' | 'expiration' | 'reset' | 'profile' | 'recovery' | 'trash')
  const [settingsSubPage, setSettingsSubPage] = useState<'main' | 'manage' | 'add' | 'icons' | 'sync' | 'expiration' | 'reset' | 'profile' | 'recovery' | 'trash'>('main');

  // 앱 마운트 시 이전 탭 잔존 캐시 소거 (단, 등록 중 재로딩 발생 시 드래프트/add 탭 보호)
  useEffect(() => {
    try {
      const hasDraft = localStorage.getItem('wii_add_item_draft') || sessionStorage.getItem('wii_add_item_draft');
      const savedTab = sessionStorage.getItem('wii_active_tab');
      if (savedTab !== 'add' && !hasDraft) {
        localStorage.removeItem('wii_active_tab');
        sessionStorage.removeItem('wii_active_tab');
      }
      localStorage.removeItem('wii_settings_subpage');
      // 기존에 남아있던 미완료 물건 수정 임시저장본 전체 일괄 소거
      Object.keys(localStorage).forEach(key => {
        if (key.startsWith('wii_edit_item_draft_')) {
          localStorage.removeItem(key);
        }
      });
    } catch (e) {}
  }, []);

  const handleSettingsSubPageChange = (subPage: 'main' | 'manage' | 'add' | 'icons' | 'sync' | 'expiration' | 'reset' | 'profile' | 'recovery' | 'trash') => {
    setSettingsSubPage(subPage);
  };

  // 워크스페이스(보관소) 전환 바텀시트 열림 상태
  const [isWorkspaceSwitchOpen, setIsWorkspaceSwitchOpen] = useState(false);
  const [zoomedImageUrl, setZoomedImageUrl] = useState<string | null>(null);
  const zoomedImageUrlRef = React.useRef<string | null>(null);
  zoomedImageUrlRef.current = zoomedImageUrl;

  // 확대 사진의 원본 픽셀 치수 (WebKit flex 계산 오류 원천 차단용)
  const [zoomDimensions, setZoomDimensions] = useState<{ width: number; height: number } | null>(null);

  // zoomedImageUrl 변경 시마다 백그라운드 Image 디코딩 병렬 실행
  useEffect(() => {
    if (!zoomedImageUrl) {
      setZoomDimensions(null);
      return;
    }
    setZoomDimensions(null);

    const img = new Image();
    img.src = zoomedImageUrl;
    if (img.complete && img.naturalWidth > 0) {
      setZoomDimensions({ width: img.naturalWidth, height: img.naturalHeight });
    } else {
      img.onload = () => {
        if (img.naturalWidth > 0) {
          setZoomDimensions({ width: img.naturalWidth, height: img.naturalHeight });
        }
      };
      img.onerror = () => {
        console.warn('Failed to load zoomed image:', zoomedImageUrl);
      };
    }
  }, [zoomedImageUrl]);

  // 디바이스 뷰포트 대비 최적 픽셀 치수 계산 함수 (고정 px 단위로 Safari 버그 완벽 무력화)
  const getZoomedDisplaySize = () => {
    if (!zoomDimensions) return null;
    const { width: nw, height: nh } = zoomDimensions;
    if (nw <= 0 || nh <= 0) return null;

    const viewportW = typeof window !== 'undefined' ? window.innerWidth : 390;
    const viewportH = typeof window !== 'undefined' ? window.innerHeight : 844;

    const maxW = Math.min(viewportW * 0.92, 440);
    const maxH = Math.min(viewportH * 0.82, 680);

    const aspect = nw / nh;
    let targetW = maxW;
    let targetH = maxW / aspect;

    if (targetH > maxH) {
      targetH = maxH;
      targetW = maxH * aspect;
    }

    return {
      width: Math.round(targetW),
      height: Math.round(targetH)
    };
  };

  const handleOpenZoom = (url: string | null) => {
    if (url) {
      triggerHaptic('light');
      setZoomedImageUrl(url);
    }
  };

  const handleCloseZoom = () => {
    triggerHaptic('light');
    setZoomedImageUrl(null);
  };

  const groupCode = activeGroup?.code || null;
  
  // 종료 확인 모달 관련 상태
  const [isExitModalOpen, setIsExitModalOpen] = useState(false);

  // 뒤로가기(backEvent) LIFO 위임 시스템
  const backHandlersRef = React.useRef<(() => boolean)[]>([]);

  const registerBackHandler = (handler: () => boolean) => {
    backHandlersRef.current.push(handler);
    return () => {
      backHandlersRef.current = backHandlersRef.current.filter(h => h !== handler);
    };
  };

  // 탭 전환(이탈) 가드 시스템 (등록 화면 등 작성 중 이탈 시도시 확인)
  const tabLeaveHandlersRef = React.useRef<((targetTab: string, params?: any) => boolean)[]>([]);

  const registerTabLeaveHandler = (handler: (targetTab: string, params?: any) => boolean) => {
    tabLeaveHandlersRef.current.push(handler);
    return () => {
      tabLeaveHandlersRef.current = tabLeaveHandlersRef.current.filter(h => h !== handler);
    };
  };

  // 딥링크 공유 코드를 통한 자동 동기화 가입 신청 상태
  const [incomingSyncCode, setIncomingSyncCode] = useState<string | null>(null);
  const [incomingSyncNickname, setIncomingSyncNickname] = useState('');
  const [isSubmittingIncomingSync, setIsSubmittingIncomingSync] = useState(false);

  useEffect(() => {
    if (!incomingSyncCode) return;
    let cancelled = false;
    const loadSavedNick = async () => {
      try {
        const localNick = localStorage.getItem('wii_my_nickname')?.trim();
        const nativeNick = (await nativeStorage.getItem(NATIVE_STORAGE_KEYS.MY_NICKNAME))?.trim();
        const candidate = [nativeNick, localNick].find(n => n && n !== '소유자' && n !== '가족') || '';
        if (!cancelled && candidate) {
          setIncomingSyncNickname(candidate);
        }
      } catch {}
    };
    void loadSavedNick();
    return () => { cancelled = true; };
  }, [incomingSyncCode]);

  useEffect(() => {
    if (typeof window === 'undefined' || !ENABLE_FAMILY_SYNC) return;
    const urlParams = new URLSearchParams(window.location.search);
    const code = urlParams.get('code');
    if (code && !authLoading) {
      if (activeGroup?.code !== code) {
        setIncomingSyncCode(code);
      }
      // URL에서 code 파라미터 안전하게 지우기 (뒤로가기 시 반복 팝업 차단)
      const newUrl = new URL(window.location.href);
      newUrl.searchParams.delete('code');
      window.history.replaceState({}, '', newUrl.toString());
    }
  }, [authLoading, activeGroup]);

  const handleAcceptIncomingSync = async () => {
    if (!incomingSyncCode) return;
    setIsSubmittingIncomingSync(true);
    try {
      triggerHaptic('success');
      const cleanedInput = incomingSyncNickname.trim();
      const savedLocal = localStorage.getItem('wii_my_nickname')?.trim();
      const savedNative = (await nativeStorage.getItem(NATIVE_STORAGE_KEYS.MY_NICKNAME))?.trim();
      const candidate = [cleanedInput, savedNative, savedLocal].find(
        (n): n is string => Boolean(n && n !== '소유자' && n !== '가족')
      );
      const finalNickname = candidate || '가족';
      if (candidate) {
        try { localStorage.setItem('wii_my_nickname', candidate); } catch {}
        void nativeStorage.setItem(NATIVE_STORAGE_KEYS.MY_NICKNAME, candidate);
      }
      await submitJoinRequest(incomingSyncCode, finalNickname);
      alert(`가족 보관소 "${incomingSyncCode}"에 공유를 신청했습니다!\n소유자가 승인하면 동기화가 활성화됩니다.`);
      setIncomingSyncCode(null);
      setIncomingSyncNickname('');
      // 동기화 탭으로 바로 이동
      setActiveTab('settings');
      handleSettingsSubPageChange('sync');
    } catch (e: any) {
      triggerHaptic('error');
      alert(e.message || '공유 신청에 실패했습니다. 코드를 확인해 주세요.');
    } finally {
      setIsSubmittingIncomingSync(false);
    }
  };

  const handleConfirmExit = () => {
    triggerHaptic('basicMedium');
    try {
      closeView();
    } catch (e) {
      console.warn('Failed to call closeView:', e);
      setIsExitModalOpen(false);
    }
  };

  const handleBackAction = () => {
    // 포커스된 입력 필드가 있다면 가상 키보드 및 포커스 즉시 해제 (안드로이드 터치 지연 방지)
    if (typeof document !== 'undefined' && document.activeElement && 'blur' in document.activeElement) {
      (document.activeElement as HTMLElement).blur();
    }

    // 0-0. 종료 확인 모달이 열려있다면 모달 닫기
    if (isExitModalOpen) {
      setIsExitModalOpen(false);
      return;
    }

    // 0. 확대 이미지 뷰가 열려있다면 최우선으로 닫기
    if (zoomedImageUrlRef.current) {
      handleCloseZoom();
      return;
    }

    // 0-1. 워크스페이스 전환 바텀시트가 열려있다면 닫기
    if (isWorkspaceSwitchOpen) {
      setIsWorkspaceSwitchOpen(false);
      return;
    }

    // 1. 등록된 하위 핸들러가 있다면 최근 등록된 순서(LIFO)대로 처리 시도
    if (backHandlersRef.current.length > 0) {
      const handlers = backHandlersRef.current;
      // 최근에 추가된(스택 가장 위) 핸들러부터 실행
      for (let i = handlers.length - 1; i >= 0; i--) {
        const handled = handlers[i]();
        if (handled) return; // 하나라도 처리했다면 중단
      }
    }

    // 2. 기본 뒤로가기 처리
    if (activeTab === 'settings' && settingsSubPage !== 'main') {
      handleSettingsSubPageChange('main');
      return;
    }
    if (activeTab !== 'home') {
      handleNavigateTab('home');
      return;
    }
    triggerHaptic('error');
    setIsExitModalOpen(true);
  };

  const handleBackActionRef = React.useRef(handleBackAction);
  handleBackActionRef.current = handleBackAction;

  // iOS 스와이프 뒤로가기(화면 테두리 쓸어넘겨 앱 강제 종료) 방지
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      Screen.setIosSwipeBack({ isEnabled: false }).catch((err: any) => {
        console.warn('Screen.setIosSwipeBack failed:', err);
      });
    } catch (e) {
      console.warn('Toss SDK Screen not available or failed:', e);
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    let unsubscriptionBack: (() => void) | null = null;

    try {
      unsubscriptionBack = graniteEvent.addEventListener('backEvent', {
        onEvent: () => {
          handleBackActionRef.current();
        },
        onError: (err: any) => {
          console.error('Toss SDK backEvent error:', err);
        }
      });
    } catch (e) {
      console.warn('Toss SDK not available or failed to register backEvent:', e);
    }

    return () => {
      if (unsubscriptionBack) {
        try {
          unsubscriptionBack();
        } catch (e) {
          console.error('Toss SDK unsubscriptionBack error:', e);
        }
      }
    };
  }, []);
  
  const forceReload = (_resetTab = false) => {
    try {
      localStorage.removeItem('wii_active_tab');
      localStorage.removeItem('wii_settings_subpage');
    } catch (e) {}
    const url = new URL(window.location.href);
    url.searchParams.set('t', Date.now().toString());
    window.location.href = url.toString();
  };
  
  // 탭 간 데이터 전달용 파라미터 상태
  const [exploreParams, setExploreParams] = useState<{
    spaceId?: string | null;
    storageId?: string | null;
    sectionId?: string | null;
    selectedItemId?: string | null;
  } | null>(null);

  // 메인 스크롤 뷰포트 Ref 및 최상단 이동(Top) 버튼 표시 상태
  const mainScrollRef = useRef<HTMLElement>(null);
  const [showScrollTop, setShowScrollTop] = useState(false);

  const handleMainScroll = (e?: React.UIEvent<HTMLElement>) => {
    const top = e?.currentTarget?.scrollTop ?? mainScrollRef.current?.scrollTop ?? 0;
    setShowScrollTop(top > 40);
  };

  useEffect(() => {
    const handleScroll = () => {
      const mainTop = mainScrollRef.current ? mainScrollRef.current.scrollTop : 0;
      const winTop = window.scrollY || document.documentElement.scrollTop || document.body.scrollTop || 0;
      const top = Math.max(mainTop, winTop);
      setShowScrollTop(top > 40);
    };

    const mainEl = mainScrollRef.current;
    if (mainEl) {
      mainEl.addEventListener('scroll', handleScroll, { passive: true });
    }
    window.addEventListener('scroll', handleScroll, { passive: true });

    return () => {
      if (mainEl) {
        mainEl.removeEventListener('scroll', handleScroll);
      }
      window.removeEventListener('scroll', handleScroll);
    };
  }, [user, authLoading, activeTab, settingsSubPage]);

  // 탭 또는 설정 서브페이지 전환 시 스크롤 위치 초기화 및 Top 버튼 숨김
  // (단, 물건 등록 화면에서 새 공간/수납처 추가 후 복귀하는 경우는 직전 스크롤 복원을 위해 초기화 생략)
  useEffect(() => {
    const shouldPreserveAddScroll =
      activeTab === 'add' && Boolean(sessionStorage.getItem('wii_add_restore_scroll_top'));
    if (shouldPreserveAddScroll) {
      return;
    }
    setShowScrollTop(false);
    if (mainScrollRef.current) {
      mainScrollRef.current.scrollTop = 0;
    }
  }, [activeTab, settingsSubPage]);


  const handleNavigateTab = (
    tab: 'home' | 'explore' | 'add' | 'search' | 'settings', 
    params: any = null
  ) => {
    if (tab === activeTab && !params) {
      // 1. 이미 설정 탭에 머물고 있는 상태에서 다시 '설정' 탭을 누른 경우:
      // 서브페이지에 들어가 있었다면 설정 메인 홈('main')으로 즉시 복귀!
      if (tab === 'settings' && settingsSubPage !== 'main') {
        triggerHaptic('tap');
        setSettingsSubPage('main');
        if (mainScrollRef.current) {
          mainScrollRef.current.scrollTo({ top: 0, behavior: 'smooth' });
        }
        return;
      }
      // 2. 이미 해당 탭의 루트에 있다면 최상단으로 부드럽게 스크롤 (글로벌 탭 Pop-to-Root / Scroll-to-Top)
      if (mainScrollRef.current) {
        triggerHaptic('tickWeak');
        mainScrollRef.current.scrollTo({ top: 0, behavior: 'smooth' });
      }
      return;
    }

    // 탭 전환 가드 인터셉터 실행 (작성 중 이탈 시도시 확인)
    if (tabLeaveHandlersRef.current.length > 0) {
      for (const handler of tabLeaveHandlersRef.current) {
        const canLeave = handler(tab, params);
        if (!canLeave) {
          return; // 사용자가 취소(머무르기)를 선택함
        }
      }
    }

    triggerHaptic('basicMedium');
    // 모바일 포커스 아웃 버그 강제 차단
    if (document.activeElement && 'blur' in document.activeElement) {
      try {
        (document.activeElement as HTMLElement).blur();
      } catch (e) {
        console.error('Focus blur error:', e);
      }
    }

    if (tab === 'explore' && params) {
      setExploreParams(params);
    }
    if (tab === 'add' && params) {
      setAddParams(params);
    }

    let sub = 'main';
    // 설정 탭 내부 서브 라우팅 연계
    if (tab === 'settings') {
      if (params && params.subPage) {
        sub = params.subPage;
        setSettingsSubPage(params.subPage);
      } else {
        setSettingsSubPage('main');
      }
    }

    setActiveTab(tab);
    try {
      sessionStorage.setItem('wii_active_tab', tab);
    } catch (e) {}
  };

  const handleClearExploreParams = () => {
    setExploreParams(null);
  };

  // 1. Auth 로딩 중 렌더링 (초기 세션 확인 시에만 전체 화면 로딩을 띄움)
  if (authLoading && !user) {
    return (
      <div className="app-wrapper">
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '16px', background: 'var(--bg-app)', height: '100%', width: '100%' }}>
          <div style={{ width: '40px', height: '40px', border: '3px solid var(--toss-blue-light)', borderTopColor: 'var(--toss-blue)', borderRadius: '50%', animation: 'spin 1s linear infinite' }} />
          <span style={{ fontSize: '17px', color: 'var(--text-secondary)', fontWeight: '600' }}>사용자 세션 확인 중...</span>
        </div>
        <style>{`
          @keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
        `}</style>
      </div>
    );
  }

  // 2. Auth 초기 연동 에러 렌더링
  if (authError && !user) {
    const isTimeoutOrNetwork = 
      authError.includes('지연') || 
      authError.includes('초과') || 
      authError.includes('네트워크') || 
      authError.includes('Failed to fetch') ||
      authError.includes('NetworkError');

    return (
      <div className="app-wrapper">
        <div className="scrollable" style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '20px', justifyContent: 'center', minHeight: '100%', paddingBottom: '30px' }}>
          <div style={{ textAlign: 'center', marginBottom: '10px' }}>
            <span style={{ fontSize: '53px' }}>{isTimeoutOrNetwork ? '📡' : '🛠️'}</span>
            <h2 className="h2-title" style={{ marginTop: '16px', fontSize: '22px' }}>
              {isTimeoutOrNetwork ? '네트워크 연결이 지연되고 있어요' : 'Supabase 설정이 필요해요'}
            </h2>
          </div>

          <div style={{ background: '#fff2f2', border: '1px solid #ffd1d1', padding: '16px', borderRadius: '12px', color: 'var(--accent-red)', fontSize: '14px', fontFamily: 'monospace', overflowX: 'auto', whiteSpace: 'pre-wrap' }}>
            <strong>상세 메시지:</strong><br />
            {authError}
          </div>

          <div style={{ background: 'var(--bg-subtle)', padding: '16px', borderRadius: '12px', fontSize: '15px', color: 'var(--text-secondary)', lineHeight: '1.6' }}>
            {isTimeoutOrNetwork ? (
              <>
                <p style={{ fontWeight: 'bold', color: 'var(--text-primary)', marginBottom: '8px' }}>💡 안내:</p>
                <p style={{ margin: 0 }}>일시적인 모바일 통신 지연 또는 서버 응답 지연이 발생했습니다. 아래 <strong>[다시 시도하기]</strong>를 누르시면 저장된 세션으로 즉시 재접속됩니다.</p>
              </>
            ) : (
              <>
                <p style={{ fontWeight: 'bold', color: 'var(--text-primary)', marginBottom: '8px' }}>💡 해결 방법 (익명 로그인 켜기):</p>
                <ol style={{ paddingLeft: '20px' }}>
                  <li>Supabase 대시보드 ➔ <strong>Authentication</strong> ➔ <strong>Providers</strong> ➔ <strong>Anonymous</strong> 메뉴로 이동합니다.</li>
                  <li><strong>Allow Anonymous Sign-ins</strong> 옵션을 활성화(ON)하고 <strong>Save</strong>를 누릅니다.</li>
                </ol>
              </>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '10px' }}>
            <button 
              onClick={() => forceReload()}
              className="btn-primary"
              style={{ minHeight: '52px', height: 'auto' }}
            >
              다시 시도하기
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 3. Database 테이블 누락 에러 렌더링 (SQL Editor 유도)
  if (dbError && user) {
    return (
      <div className="app-wrapper">
        <div className="scrollable" style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '20px', justifyContent: 'center', minHeight: '100%', paddingBottom: '30px' }}>
          <div style={{ textAlign: 'center', marginBottom: '10px' }}>
            <span style={{ fontSize: '53px' }}>🛠️</span>
            <h2 className="h2-title" style={{ marginTop: '16px', fontSize: '22px' }}>테이블 생성 확인이 필요해요</h2>
          </div>

          <div style={{ background: '#fff2f2', border: '1px solid #ffd1d1', padding: '16px', borderRadius: '12px', color: 'var(--accent-red)', fontSize: '14px', fontFamily: 'monospace', overflowX: 'auto', whiteSpace: 'pre-wrap' }}>
            <strong>Error Details:</strong><br />
            {dbError}
          </div>

          <div style={{ background: 'var(--bg-subtle)', padding: '16px', borderRadius: '12px', fontSize: '15px', color: 'var(--text-secondary)', lineHeight: '1.6' }}>
            <p style={{ fontWeight: 'bold', color: 'var(--text-primary)', marginBottom: '8px' }}>💡 해결 방법 (SQL Editor 실행):</p>
            <ol style={{ paddingLeft: '20px' }}>
              <li>루트 폴더의 <strong>[supabase/schema.sql]</strong> 파일 내용을 전체 복사합니다.</li>
              <li>Supabase 대시보드 ➔ <strong>SQL Editor</strong>로 이동하여 새로운 Query 창을 엽니다.</li>
              <li>복사한 내용을 붙여넣고 <strong>Run</strong>을 눌러 실행합니다.</li>
              <li>완료 후 아래의 [다시 불러오기] 버튼을 눌러 연동을 확인합니다.</li>
            </ol>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '10px' }}>
            <button 
              onClick={() => forceReload()}
              className="btn-primary"
              style={{ minHeight: '52px', height: 'auto' }}
            >
              다시 불러오기
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 소유자 호칭 기반 보관소 표시명 계산 (상단 헤더 ↔ 보관소 전환 창 100% 동일 기준)
  const isPrimaryPersonalGroup = (group?: { owner_id: string } | null) =>
    !!(group && user && group.owner_id === user.id);

  const isRestoredOwnedGroup = (group?: { id: string; owner_id: string; my_role?: string } | null) =>
    !!(
      group &&
      user &&
      group.owner_id !== user.id &&
      (group.my_role === 'owner' || (activeGroup?.id === group.id && authIsOwner))
    );

  const ownedGroupCount = myGroups.filter(g => isPrimaryPersonalGroup(g) || isRestoredOwnedGroup(g)).length;

  const getStorageDisplayName = (
    group?: { id: string; owner_id: string; owner_name?: string | null; my_role?: string; code: string } | null
  ) => {
    const ownedByMe = isPrimaryPersonalGroup(group) || isRestoredOwnedGroup(group);
    if (ownedByMe) {
      if (ownedGroupCount <= 1 || isPrimaryPersonalGroup(group)) return '내 보관소';
      const owner = group?.owner_name?.trim();
      if (owner && owner !== '소유자') {
        return owner.endsWith('님') ? `${owner}의 보관소` : `${owner}님의 보관소`;
      }
      return '복구된 내 보관소';
    }
    const owner = group?.owner_name?.trim();
    if (owner && owner !== '소유자') {
      return owner.endsWith('님') ? `${owner}의 보관소` : `${owner}님의 보관소`;
    }
    return '가족 공유 보관소';
  };

  const activeIsOwnedByMe = isPrimaryPersonalGroup(activeGroup) || isRestoredOwnedGroup(activeGroup);
  const workspaceDisplayName = activeIsOwnedByMe ? '내 보관소' : getStorageDisplayName(activeGroup);
  const workspaceIcon = activeIsOwnedByMe ? '👤' : '👨‍👩‍👧‍👦';

  return (
    <div className="app-wrapper">
      
      {/* 1. 최상단 앱 브랜드 헤더 (토스 인앱 및 일반 브라우저 공통) */}
      <header 
        className="app-brand-header"
        style={{
          height: 'var(--header-height, 56px)',
          minHeight: 'var(--header-height, 56px)',
          padding: isTossInApp ? '0 16px' : '0 20px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          background: 'var(--bg-app)',
          borderBottom: isTossInApp ? 'none' : '1px solid var(--border-subtle)',
          zIndex: 10,
          boxSizing: 'border-box'
        }}
      >
        {/* 좌측: 브랜드 아이콘 + 콘솔 등록명과 동일한 앱 타이틀 */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0, flex: 1, marginRight: '8px' }}>
          <img 
            src="/app-icon.png" 
            alt="아 찾았다 · 내 물건 찾기" 
            style={{ 
              width: '26px', 
              height: '26px', 
              borderRadius: '7px', 
              objectFit: 'contain',
              flexShrink: 0,
              boxShadow: '0 1px 3px rgba(0,0,0,0.06)'
            }} 
          />
          <span style={{ 
            fontSize: 'clamp(14px, 3.8vw, 17px)', 
            fontWeight: '800', 
            color: 'var(--text-primary)', 
            letterSpacing: '-0.5px',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis'
          }}>
            아 찾았다 · 내 물건 찾기
          </span>
        </div>
        
        {/* 우측: 내 보관소 / 가족 보관소 전환 버튼 (홈탭의 세련된 화이트 버튼 디자인 적용) */}
        {ENABLE_FAMILY_SYNC && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button 
              type="button"
              onClick={() => {
                triggerHaptic('light');
                setIsWorkspaceSwitchOpen(true);
              }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                background: '#ffffff',
                border: '1.5px solid var(--border-medium)',
                padding: '6px 14px',
                borderRadius: '20px',
                fontSize: '13px',
                fontWeight: '700',
                color: 'var(--text-primary)',
                cursor: 'pointer',
                boxShadow: '0 1px 3px rgba(0, 0, 0, 0.03)',
                transition: 'all var(--transition-fast)',
                maxWidth: '190px'
              }}
              title="보관소 전환 바텀시트 열기"
            >
              <span style={{ fontSize: '14px', lineHeight: 1 }}>{workspaceIcon}</span>
              <span style={{ textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>
                {workspaceDisplayName}
              </span>
              <ChevronDown size={14} color="var(--text-tertiary)" style={{ flexShrink: 0, marginLeft: '1px' }} />
            </button>
          </div>
        )}
      </header>
 
      {/* 2. 스크롤 뷰포트 영역 (물건 등록 탭은 BottomSheet와 동일한 고정 헤더/독립 스크롤/고정 푸터 구조) */}
      <main
        className="scrollable safe-top"
        ref={mainScrollRef}
        onScroll={handleMainScroll}
        style={
          activeTab === 'add'
            ? { overflow: 'hidden', padding: 0, display: 'flex', flexDirection: 'column' }
            : undefined
        }
      >
        {activeTab === 'home' && (
          <HomeTab 
            onNavigateTab={handleNavigateTab} 
            onZoomImage={handleOpenZoom}
            registerBackHandler={registerBackHandler} 
          />
        )}
        <Suspense fallback={<TabLoadingFallback />}>
          {activeTab === 'explore' && (
            <ExploreTab 
              initialParams={exploreParams} 
              onClearParams={handleClearExploreParams} 
              onZoomImage={handleOpenZoom}
              registerBackHandler={registerBackHandler}
            />
          )}
          {activeTab === 'add' && (
            <AddTab 
              onNavigateTab={handleNavigateTab} 
              registerBackHandler={registerBackHandler} 
              registerTabLeaveHandler={registerTabLeaveHandler}
              initialParams={addParams}
              onClearParams={() => setAddParams(null)}
            />
          )}
          {activeTab === 'search' && (
            <SearchTab 
              onNavigateTab={handleNavigateTab} 
              onZoomImage={handleOpenZoom}
              registerBackHandler={registerBackHandler}
            />
          )}
          {activeTab === 'settings' && (
            <SettingsTab 
              subPage={settingsSubPage}
              onChangeSubPage={handleSettingsSubPageChange}
              onNavigateTab={handleNavigateTab}
              registerBackHandler={registerBackHandler}
              onOpenWelcome={() => setIsWelcomeOpen(true)}
            />
          )}
        </Suspense>
      </main>

      {/* 2-1. 스크롤 최상단 이동(Top) 플로팅 버튼 (하단 고정 시트 화면에서는 숨김) */}
      {!(activeTab === 'add' || (activeTab === 'settings' && settingsSubPage === 'add')) && (
        <button
          type="button"
          onClick={() => {
            triggerHaptic('tap');
            if (mainScrollRef.current) {
              mainScrollRef.current.scrollTo({ top: 0, behavior: 'smooth' });
            }
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          aria-label="최상단으로 이동"
          style={{
            position: 'absolute',
            bottom: 'calc(86px + env(safe-area-inset-bottom, 0px))',
            right: '18px',
            width: '44px',
            height: '44px',
            borderRadius: '50%',
            background: 'rgba(255, 255, 255, 0.10)',
            backdropFilter: 'blur(4px)',
            WebkitBackdropFilter: 'blur(4px)',
            border: '1px solid rgba(0, 0, 0, 0.04)',
            boxShadow: '0 4px 16px rgba(0, 0, 0, 0.10)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'var(--text-primary)',
            cursor: 'pointer',
            zIndex: 110,
            opacity: showScrollTop ? 1 : 0,
            transform: showScrollTop ? 'scale(1) translateY(0)' : 'scale(0.8) translateY(8px)',
            pointerEvents: showScrollTop ? 'auto' : 'none',
            transition: 'opacity 0.22s cubic-bezier(0.16, 1, 0.3, 1), transform 0.22s cubic-bezier(0.16, 1, 0.3, 1)',
          }}
        >
          <ChevronUp size={24} strokeWidth={2.8} />
        </button>
      )}

      {/* 3. 하단 네비게이션 탭 바 (물건 등록 / 보관위치 추가 하단 고정 시트 화면에서는 숨김) */}
      {!(activeTab === 'add' || (activeTab === 'settings' && settingsSubPage === 'add')) && (
        <nav 
        style={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          width: '100%',
          minHeight: '72px', height: 'auto',
          background: 'rgba(255, 255, 255, 0.10)',
          backdropFilter: 'blur(4px)',
          WebkitBackdropFilter: 'blur(4px)',
          borderTop: '1px solid rgba(0, 0, 0, 0.04)',
          display: 'flex',
          justifyContent: 'space-around',
          alignItems: 'center',
          paddingTop: '6px',
          paddingBottom: 'calc(6px + env(safe-area-inset-bottom))',
          zIndex: 100
        }}
      >
        {/* 홈 탭 */}
        <button
          onClick={() => handleNavigateTab('home')}
          style={{
            background: 'none',
            border: 'none',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '4px',
            color: activeTab === 'home' ? 'var(--toss-blue)' : 'var(--text-secondary)',
            cursor: 'pointer',
            flex: 1,
            padding: '2px 0',
            transition: 'color var(--transition-fast)'
          }}
        >
          <Home size={23} strokeWidth={activeTab === 'home' ? 2.6 : 2.0} />
          <span style={{ fontSize: '12px', fontWeight: activeTab === 'home' ? '700' : '600', letterSpacing: '-0.2px' }}>홈</span>
        </button>
 
        {/* 탐색 탭 */}
        <button
          onClick={() => handleNavigateTab('explore')}
          style={{
            background: 'none',
            border: 'none',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '4px',
            color: activeTab === 'explore' ? 'var(--toss-blue)' : 'var(--text-secondary)',
            cursor: 'pointer',
            flex: 1,
            padding: '2px 0',
            transition: 'color var(--transition-fast)'
          }}
        >
          <Layers size={23} strokeWidth={activeTab === 'explore' ? 2.6 : 2.0} />
          <span style={{ fontSize: '12px', fontWeight: activeTab === 'explore' ? '700' : '600', letterSpacing: '-0.2px' }}>위치 탐색</span>
        </button>
 
        {/* 등록 탭 */}
        <button
          onClick={() => handleNavigateTab('add')}
          style={{
            background: 'none',
            border: 'none',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '4px',
            color: activeTab === 'add' ? 'var(--toss-blue)' : 'var(--text-secondary)',
            cursor: 'pointer',
            flex: 1,
            padding: '2px 0',
            transition: 'color var(--transition-fast)'
          }}
        >
          <div 
            style={{
              width: '40px',
              minHeight: '40px', height: '40px',
              borderRadius: '50%',
              background: activeTab === 'add' ? 'var(--toss-blue)' : 'var(--bg-input)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: activeTab === 'add' ? '#fff' : 'var(--text-secondary)',
              transition: 'all var(--transition-fast)',
              boxShadow: activeTab === 'add' ? '0 4px 12px rgba(49, 130, 246, 0.35)' : 'none'
            }}
          >
            <Plus size={21} strokeWidth={2.8} />
          </div>
          <span style={{ fontSize: '12px', fontWeight: activeTab === 'add' ? '700' : '600', letterSpacing: '-0.2px', marginTop: '-2px' }}>등록</span>
        </button>
 
        {/* 검색 탭 */}
        <button
          onClick={() => handleNavigateTab('search')}
          style={{
            background: 'none',
            border: 'none',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '4px',
            color: activeTab === 'search' ? 'var(--toss-blue)' : 'var(--text-secondary)',
            cursor: 'pointer',
            flex: 1,
            padding: '2px 0',
            transition: 'color var(--transition-fast)'
          }}
        >
          <Search size={23} strokeWidth={activeTab === 'search' ? 2.6 : 2.0} />
          <span style={{ fontSize: '12px', fontWeight: activeTab === 'search' ? '700' : '600', letterSpacing: '-0.2px' }}>검색</span>
        </button>

        {/* 설정 탭 */}
        <button
          onClick={() => handleNavigateTab('settings')}
          style={{
            background: 'none',
            border: 'none',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '4px',
            color: activeTab === 'settings' ? 'var(--toss-blue)' : 'var(--text-secondary)',
            cursor: 'pointer',
            flex: 1,
            padding: '2px 0',
            transition: 'color var(--transition-fast)'
          }}
        >
          <Settings size={23} strokeWidth={activeTab === 'settings' ? 2.6 : 2.0} />
          <span style={{ fontSize: '12px', fontWeight: activeTab === 'settings' ? '700' : '600', letterSpacing: '-0.2px' }}>설정</span>
        </button>
 
      </nav>
      )}
 
      {/* =========================================================================
          [워크스페이스(보관소) 전환 바텀시트]
         ========================================================================= */}
      <BottomSheet 
        isOpen={isWorkspaceSwitchOpen} 
        onClose={() => setIsWorkspaceSwitchOpen(false)} 
        autoHeight
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', padding: '4px 0 16px 0' }}>
          
          {/* 헤더 */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{
              width: '40px',
              height: '40px',
              borderRadius: '12px',
              background: 'rgba(49, 130, 246, 0.1)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '22px'
            }}>
              🗂️
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '18px', fontWeight: '800', color: 'var(--text-primary)' }}>
                보관소 전환
              </h3>
              <p style={{ margin: '2px 0 0 0', fontSize: '12.5px', color: 'var(--text-secondary)' }}>
                이용하실 보관소를 선택하세요
              </p>
            </div>
          </div>

          {/* 워크스페이스 목록 */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {myGroups.map((g) => {
              const isCurrent = activeGroup?.id === g.id;
              const isPrimaryPersonal = isPrimaryPersonalGroup(g);
              const isRestoredOwned = isRestoredOwnedGroup(g);
              const isOwnedByMe = isPrimaryPersonal || isRestoredOwned;
              const groupTitle = getStorageDisplayName(g);
              const groupSubtitle = isOwnedByMe
                ? (ownedGroupCount <= 1 || isPrimaryPersonal
                    ? '내 보관소 (데이터 안전 보존)'
                    : '복구된 내 보관소 (데이터 안전 보존)')
                : `가족 공유 보관소 · 소유자: ${g.owner_name || '소유자'}`;
              const icon = isOwnedByMe ? '👤' : '👨‍👩‍👧‍👦';

              return (
                <div
                  key={g.id}
                  onClick={async () => {
                    if (isCurrent) {
                      setIsWorkspaceSwitchOpen(false);
                      return;
                    }
                    try {
                      triggerHaptic('success');
                      await switchActiveGroup(g.id, g);
                      setIsWorkspaceSwitchOpen(false);
                    } catch (err: any) {
                      alert('보관소 전환에 실패했습니다: ' + err.message);
                    }
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '14px 16px',
                    borderRadius: '16px',
                    background: isCurrent ? 'rgba(49, 130, 246, 0.05)' : '#ffffff',
                    border: isCurrent ? '1.5px solid var(--toss-blue)' : '1px solid var(--border-medium)',
                    cursor: 'pointer',
                    transition: 'all var(--transition-fast)',
                    boxShadow: isCurrent ? '0 2px 8px rgba(49, 130, 246, 0.08)' : '0 1px 3px rgba(0,0,0,0.02)'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: 1, minWidth: 0 }}>
                    <div style={{
                      width: '42px',
                      height: '42px',
                      borderRadius: '12px',
                      background: isCurrent ? 'rgba(49, 130, 246, 0.12)' : 'var(--bg-subtle)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '22px',
                      flexShrink: 0
                    }}>
                      {icon}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span style={{
                          fontSize: '15.5px',
                          fontWeight: '800',
                          color: isCurrent ? 'var(--toss-blue)' : 'var(--text-primary)',
                          textOverflow: 'ellipsis',
                          overflow: 'hidden',
                          whiteSpace: 'nowrap'
                        }}>
                          {groupTitle}
                        </span>
                        {(isPrimaryPersonal || isRestoredOwned) && (
                          <span style={{
                            fontSize: '10.5px',
                            fontWeight: '700',
                            padding: '1px 6px',
                            borderRadius: '6px',
                            background: isCurrent ? 'rgba(49, 130, 246, 0.15)' : '#f1f3f5',
                            color: isCurrent ? 'var(--toss-blue)' : 'var(--text-secondary)',
                            whiteSpace: 'nowrap',
                            flexShrink: 0
                          }}>
                            {ownedGroupCount <= 1 || isPrimaryPersonal ? '기본' : '복구'}
                          </span>
                        )}
                      </div>
                      <span style={{
                        fontSize: '12px',
                        color: 'var(--text-tertiary)',
                        marginTop: '2px',
                        display: 'block',
                        textOverflow: 'ellipsis',
                        overflow: 'hidden',
                        whiteSpace: 'nowrap'
                      }}>
                        {groupSubtitle}
                      </span>
                    </div>
                  </div>

                  <div style={{ marginLeft: '12px', flexShrink: 0 }}>
                    {isCurrent ? (
                      <span style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        fontSize: '13px',
                        fontWeight: '700',
                        color: 'var(--toss-blue)',
                        background: 'rgba(49, 130, 246, 0.1)',
                        padding: '6px 10px',
                        borderRadius: '10px'
                      }}>
                        <CheckCircle2 size={14} /> 사용 중
                      </span>
                    ) : (
                      <span style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        fontSize: '13px',
                        fontWeight: '600',
                        color: 'var(--text-secondary)',
                        background: '#f2f4f6',
                        padding: '6px 12px',
                        borderRadius: '10px'
                      }}>
                        전환
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* 하단 액션: 새 가족 보관소 연결 / 관리 바로가기 */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '4px' }}>
            <button
              type="button"
              onClick={() => {
                setIsWorkspaceSwitchOpen(false);
                handleNavigateTab('settings', { subPage: 'sync' });
              }}
              className="btn-secondary"
              style={{
                width: '100%',
                minHeight: '46px',
                height: 'auto',
                fontSize: '14px',
                fontWeight: '700',
                borderRadius: '14px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                background: '#f8f9fa',
                border: '1px solid var(--border-medium)',
                color: 'var(--text-primary)',
                margin: 0
              }}
            >
              <span>➕ 새 가족 보관소 참여 / 관리</span>
            </button>
          </div>

          {/* 안심 안내 텍스트 */}
          <div style={{
            background: 'var(--bg-subtle)',
            borderRadius: '12px',
            padding: '10px 14px',
            fontSize: '12px',
            color: 'var(--text-tertiary)',
            lineHeight: '1.45',
            textAlign: 'center'
          }}>
            💡 보관소를 전환해도 다른 보관소의 데이터는 100% 안전하게 유지됩니다.
          </div>
          
        </div>
      </BottomSheet>
 
      {/* 4. 토스 미니앱 전용 종료 확인 모달 */}
      {isExitModalOpen && (
        <div 
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: '100%',
            height: '100%',
            background: 'rgba(0, 0, 0, 0.48)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: '24px'
          }}
          onClick={() => setIsExitModalOpen(false)}
        >
          <div 
            style={{
              width: '100%',
              maxWidth: '320px',
              background: '#ffffff',
              borderRadius: '24px',
              padding: '28px 24px 20px 24px',
              boxShadow: '0 12px 32px rgba(0, 0, 0, 0.15)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              textAlign: 'center',
              animation: 'tossModalPop 0.25s cubic-bezier(0.175, 0.885, 0.32, 1.1) forwards'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <span style={{ fontSize: '20px', fontWeight: '700', color: 'var(--text-primary)', marginBottom: '28px', wordBreak: 'keep-all', lineHeight: '1.4' }}>
              아 찾았다!를 종료할까요?
            </span>
            
            <div style={{ display: 'flex', gap: '12px', width: '100%' }}>
              <button 
                onClick={() => {
                  triggerHaptic('basicMedium');
                  setIsExitModalOpen(false);
                }}
                className="btn-secondary"
                style={{
                  flex: 1,
                  minHeight: '48px', height: 'auto',
                  background: '#f2f4f6',
                  color: 'var(--text-secondary)',
                  borderRadius: '14px',
                  border: 'none',
                  fontSize: '17px',
                  fontWeight: '600',
                  margin: 0,
                  cursor: 'pointer'
                }}
              >
                닫기
              </button>
              <button 
                onClick={handleConfirmExit}
                style={{
                  flex: 1,
                  minHeight: '48px', height: 'auto',
                  background: '#ff4d4f',
                  color: '#ffffff',
                  borderRadius: '14px',
                  border: 'none',
                  fontSize: '17px',
                  fontWeight: '600',
                  margin: 0,
                  cursor: 'pointer'
                }}
              >
                종료하기
              </button>
            </div>
          </div>
        </div>
      )}

      {zoomedImageUrl && (
        <div 
          onClick={handleCloseZoom}
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            width: '100vw',
            height: '100dvh',
            backgroundColor: 'rgba(0, 0, 0, 0.9)',
            zIndex: 99999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
            cursor: 'zoom-out',
            backdropFilter: 'blur(8px)',
            WebkitBackdropFilter: 'blur(8px)'
          }}
        >
          {/* 1. 이미지 로딩 중일 때 표시할 스피너 */}
          {!zoomDimensions && (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px' }}>
              <div 
                style={{ 
                  width: '38px', 
                  height: '38px', 
                  border: '3px solid rgba(255, 255, 255, 0.2)', 
                  borderTopColor: '#ffffff', 
                  borderRadius: '50%', 
                  animation: 'spin 0.8s linear infinite' 
                }} 
              />
              <span style={{ fontSize: '13px', color: 'rgba(255, 255, 255, 0.75)', fontWeight: '500' }}>
                사진 불러오는 중...
              </span>
            </div>
          )}

          {/* 2. 실제 확대 이미지 (치수 계산 완료 시 확실한 픽셀 단위 크기로 렌더링 - WebKit 버그 원천 무력화) */}
          {(() => {
            const displaySize = getZoomedDisplaySize();
            return (
              <img 
                ref={(el) => {
                  if (el && el.complete && el.naturalWidth > 0 && !zoomDimensions) {
                    setZoomDimensions({ width: el.naturalWidth, height: el.naturalHeight });
                  }
                }}
                src={zoomedImageUrl} 
                alt="확대 사진" 
                onLoad={(e) => {
                  const el = e.currentTarget;
                  if (el && el.naturalWidth > 0) {
                    setZoomDimensions({ width: el.naturalWidth, height: el.naturalHeight });
                  }
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  handleCloseZoom();
                }}
                style={{
                  position: displaySize ? 'relative' : 'absolute',
                  visibility: displaySize ? 'visible' : 'hidden',
                  width: displaySize ? `${displaySize.width}px` : '1px',
                  height: displaySize ? `${displaySize.height}px` : '1px',
                  borderRadius: '16px',
                  boxShadow: '0 16px 48px rgba(0, 0, 0, 0.7)',
                  animation: displaySize ? 'tossModalPop var(--transition-bounce) forwards' : 'none',
                  cursor: 'zoom-out',
                  display: 'block'
                }} 
              />
            );
          })()}

          {/* 우측 상단 닫기 버튼 */}
          <button
            onClick={(e) => {
              e.stopPropagation();
              handleCloseZoom();
            }}
            aria-label="닫기"
            style={{
              position: 'absolute',
              top: 'max(20px, env(safe-area-inset-top, 20px))',
              right: '20px',
              background: 'rgba(255, 255, 255, 0.25)',
              border: 'none',
              borderRadius: '50%',
              width: '38px',
              height: '38px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#ffffff',
              fontSize: '20px',
              fontWeight: 'bold',
              cursor: 'pointer',
              zIndex: 100000,
              boxShadow: '0 2px 8px rgba(0, 0, 0, 0.3)'
            }}
          >
            ✕
          </button>
        </div>
      )}
      {/* 5. 가족 공유 딥링크 가입 신청 모달 (가족 동기화 활성화 시에만 동작) */}
      {ENABLE_FAMILY_SYNC && incomingSyncCode && (
        <div 
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: '100%',
            height: '100%',
            background: 'rgba(0, 0, 0, 0.48)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: '24px'
          }}
        >
          <div 
            style={{
              width: '100%',
              maxWidth: '320px',
              background: '#ffffff',
              borderRadius: '24px',
               padding: '28px 24px 20px 24px',
              boxShadow: '0 12px 32px rgba(0, 0, 0, 0.15)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              textAlign: 'center',
              animation: 'tossModalPop 0.25s cubic-bezier(0.175, 0.885, 0.32, 1.1) forwards'
            }}
          >
            <span style={{ fontSize: '24px', marginBottom: '12px' }}>🏡</span>
            <span style={{ fontSize: '18px', fontWeight: '700', color: 'var(--text-primary)', marginBottom: '10px', wordBreak: 'keep-all', lineHeight: '1.4' }}>
              가족 보관소 초대
            </span>
            <span style={{ fontSize: '14px', color: 'var(--text-secondary)', marginBottom: '14px', wordBreak: 'keep-all', lineHeight: '1.5' }}>
              공유 코드 <strong>"{incomingSyncCode}"</strong> 보관소에 공유를 신청하고 함께 물건을 관리할까요?
            </span>

            <input
              type="text"
              value={incomingSyncNickname}
              onChange={(e) => setIncomingSyncNickname(e.target.value)}
              placeholder="가족에게 보일 내 호칭 (예: 엄마, 아빠)"
              maxLength={15}
              style={{
                width: '100%',
                boxSizing: 'border-box',
                padding: '11px 13px',
                borderRadius: '12px',
                border: '1px solid var(--border-medium)',
                fontSize: '14px',
                fontWeight: '600',
                marginBottom: '18px',
                outline: 'none',
              }}
            />
            
            <div style={{ display: 'flex', gap: '12px', width: '100%' }}>
              <button 
                onClick={() => {
                  triggerHaptic('basicMedium');
                  setIncomingSyncCode(null);
                }}
                className="btn-secondary"
                disabled={isSubmittingIncomingSync}
                style={{
                  flex: 1,
                  minHeight: '48px', height: 'auto',
                  background: '#f2f4f6',
                  color: 'var(--text-secondary)',
                  borderRadius: '14px',
                  border: 'none',
                  fontSize: '16px',
                  fontWeight: '600',
                  margin: 0,
                  cursor: 'pointer',
                  opacity: isSubmittingIncomingSync ? 0.6 : 1
                }}
              >
                취소
              </button>
              <button 
                onClick={handleAcceptIncomingSync}
                disabled={isSubmittingIncomingSync}
                style={{
                  flex: 1,
                  minHeight: '48px', height: 'auto',
                  background: 'var(--toss-blue)',
                  color: '#ffffff',
                  borderRadius: '14px',
                  border: 'none',
                  fontSize: '16px',
                  fontWeight: '600',
                  margin: 0,
                  cursor: 'pointer',
                  opacity: isSubmittingIncomingSync ? 0.6 : 1
                }}
              >
                {isSubmittingIncomingSync ? '신청 중...' : '공유 신청'}
              </button>
            </div>
          </div>
        </div>
      )}
      {isWelcomeOpen && (
        <Suspense fallback={null}>
          <WelcomeModal
            isOpen={isWelcomeOpen}
            onStartMultiScan={() => {
              markWelcomeSeen();
              handleNavigateTab('add', { initialMode: 'multi' });
            }}
            onBrowse={() => {
              markWelcomeSeen();
            }}
          />
        </Suspense>
      )}
    </div>
  );
};
 
class AppErrorBoundary extends React.Component<{ children: React.ReactNode }, { hasError: boolean; error: any }> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: any) {
    return { hasError: true, error };
  }

  componentDidCatch(error: any, errorInfo: any) {
    console.error('Uncaught App Error:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="app-wrapper" style={{ padding: '24px', display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', textAlign: 'center', gap: '16px' }}>
          <span style={{ fontSize: '48px' }}>⚠️</span>
          <h3 style={{ fontSize: '20px', fontWeight: 'bold', color: 'var(--text-primary)', margin: 0 }}>화면을 불러오는 중 오류가 발생했습니다</h3>
          <p style={{ fontSize: '14px', color: 'var(--text-secondary)', lineHeight: '1.5', margin: 0, wordBreak: 'break-all', background: '#f8f9fa', padding: '12px', borderRadius: '10px' }}>
            {String(this.state.error?.message || this.state.error || '알 수 없는 오류')}
          </p>
          <button
            onClick={() => {
              try {
                localStorage.removeItem('wii_active_tab');
                localStorage.removeItem('wii_settings_subpage');
                localStorage.removeItem('wii_add_item_draft');
                sessionStorage.removeItem('wii_add_item_draft');
              } catch (e) {}
              window.location.reload();
            }}
            className="btn-primary"
            style={{ minHeight: '44px', width: 'auto', padding: '0 24px', marginTop: '12px' }}
          >
            새로고침 시도하기
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}

function App() {
  React.useEffect(() => {
    const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) || 
                     (window.matchMedia('(max-width: 768px)').matches) ||
                     (navigator.maxTouchPoints > 0 && window.innerWidth <= 1024);
    
    if (!isMobile) {
      document.body.classList.add('desktop-simulator');
    } else {
      document.body.classList.remove('desktop-simulator');
    }
    
    return () => {
      document.body.classList.remove('desktop-simulator');
    };
  }, []);

  return (
    <AppErrorBoundary>
      <AuthProvider>
        <DataProvider>
          <AppContent />
        </DataProvider>
      </AuthProvider>
    </AppErrorBoundary>
  );
}

export default App;



