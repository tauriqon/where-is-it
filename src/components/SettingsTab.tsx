import React, { useState, useEffect, useRef } from 'react';
import { useData } from '../contexts/DataContext';
import { useAuth } from '../contexts/AuthContext';
import { isSupabaseConfigured, supabase } from '../supabase';
import { dbService } from '../services/db';
import { nativeStorage } from '../services/nativeStorage';
import { GroupMember, StorageUnit } from '../types';
import { APP_VERSION, ENABLE_FAMILY_SYNC } from '../version';
import { 
  Settings, MapPin, ChevronRight, ChevronDown, ArrowLeft, Plus, Trash2, Edit2, 
  Link2, CheckCircle2, AlertCircle, Loader2, Camera, X, RotateCcw,
  Cloud, Bell, AlertTriangle, UserX, User, Star,
  KeyRound, Copy, Check, ShieldCheck, Sparkles, ArrowRightLeft, MoreHorizontal, BookOpen, Download
} from 'lucide-react';
import EmojiIcon from './EmojiIcon';
import BottomSheet from './BottomSheet';
import EditLocationPicker from './EditLocationPicker';
import { ImagePickerBottomSheet } from './ImagePickerBottomSheet';
import { compressImage } from '../utils/imageCompressor';
import { recognizeStorageName, isAiVisionConfigured } from '../services/aiVision';
import { spaceCustomIcons, storageCustomIcons } from '../utils/iconLoader';
import { generateHapticFeedback, share } from '@apps-in-toss/web-framework';
import { triggerRewardedAd } from '../services/ads';
import { requestInAppReview, trackEvent } from '../services/analytics';
import { showToast, showCustomAlert, showCustomConfirm } from '../utils/toast';
import { buildBackupCsv, buildBackupJson, exportBackupFile } from '../utils/backupExport';
const triggerHaptic = (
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

const isTossInApp = typeof window !== 'undefined' && (
  window.navigator.userAgent.toLowerCase().includes('toss') ||
  new URLSearchParams(window.location.search).get('platform') === 'toss'
);

// ==========================================
// [공통 데이터] 이모지 옵션 목록 (테마 고도화)
// ==========================================
const SPACE_EMOJI_OPTIONS = [
  '🏠', '🛋️', '🍳', '🛏️', '👗', '🧸', '📚', '💻', '🛁', '🛀🏻', '🚪', '🧺', '🪴', 
  '🌿', '🚗', '🏋️', '🏢', '⛺', '🍽️', '🎨', '🍿', '🍷', '📦', '🏡', '🌻'
];

const STORAGE_EMOJI_OPTIONS = [
  '📦', '🗄️', '👔', '🥾', '📚', '❄️', '🥫', '🧴', '💊', '🛠️', '🧺', '💍', 
  '🍽️', '🍷', '🧸', '💼', '🔑', '🔌', '🌂', '🪜'
];

const SPACE_QUICK_PRESETS = [
  { name: '거실', icon: '🛋️' },
  { name: '안방', icon: '🛏️' },
  { name: '주방', icon: '🍳' },
  { name: '드레스룸', icon: '👔' },
  { name: '서재', icon: '📚' },
  { name: '베란다', icon: '🌿' },
  { name: '현관', icon: '🚪' },
  { name: '욕실', icon: '🚿' },
  { name: '창고', icon: '📦' },
  { name: '자동차', icon: '🚗' },
];

const STORAGE_QUICK_PRESETS = [
  { name: '서랍장', icon: '🗄️' },
  { name: '옷장', icon: '👔' },
  { name: '책꽂이', icon: '📚' },
  { name: '신발장', icon: '🥾' },
  { name: '냉장고', icon: '❄️' },
  { name: '싱크대 상부장', icon: '🍽️' },
  { name: '팬트리 선반', icon: '🥫' },
  { name: '리빙박스', icon: '📦' },
  { name: '화장대', icon: '🧴' },
  { name: '약통', icon: '💊' },
];

const SECTION_QUICK_PRESETS = [
  '1단 (맨 위)', '2단', '3단', '상단', '중단', '하단', '왼쪽 칸', '오른쪽 칸', '위 서랍', '아래 서랍'
];


interface SettingsTabProps {
  subPage: 'main' | 'manage' | 'add' | 'icons' | 'sync' | 'expiration' | 'reset' | 'profile' | 'recovery' | 'trash';
  onChangeSubPage: (subPage: 'main' | 'manage' | 'add' | 'icons' | 'sync' | 'expiration' | 'reset' | 'profile' | 'recovery' | 'trash') => void;
  onNavigateTab: (tab: 'home' | 'explore' | 'add' | 'search' | 'settings', params?: any) => void;
  registerBackHandler?: (handler: () => boolean) => () => void;
  onOpenWelcome?: () => void;
}

export const SettingsTab: React.FC<SettingsTabProps> = ({ 
  subPage, 
  onChangeSubPage, 
  onNavigateTab,
  registerBackHandler,
  onOpenWelcome
}) => {
  const { 
    spaces, storages, sections, items, trashedItems,
    createSpace, createStorage, createSection,
    deleteLocationWithGuard, moveItemsToSection,
    moveStorageToSpace, moveSectionToStorage,
    updateSpace, updateStorage, updateSection,
    restoreItem, permanentlyDeleteItem, emptyTrash,
    uploadImage,
    refreshData
  } = useData();

  // [v1.2.0] 30초 핵심 사용 가이드 바텀시트 상태
  const [isGuideSheetOpen, setIsGuideSheetOpen] = useState(false);
  const [openGuideIdx, setOpenGuideIdx] = useState<number | null>(0);

  // [Phase 3 Step 10] 내 데이터 CSV/JSON 백업 내보내기 바텀시트 상태
  const [isBackupSheetOpen, setIsBackupSheetOpen] = useState(false);
  const [isExportingBackup, setIsExportingBackup] = useState(false);

  useEffect(() => {
    if (!registerBackHandler || !isGuideSheetOpen) return;
    const unregister = registerBackHandler(() => {
      setIsGuideSheetOpen(false);
      return true;
    });
    return unregister;
  }, [registerBackHandler, isGuideSheetOpen]);

  useEffect(() => {
    if (!registerBackHandler || !isBackupSheetOpen) return;
    const unregister = registerBackHandler(() => {
      if (!isExportingBackup) setIsBackupSheetOpen(false);
      return true;
    });
    return unregister;
  }, [registerBackHandler, isBackupSheetOpen, isExportingBackup]);

  const getBackupDataset = () => ({
    groupName: activeGroup?.owner_name ? `${activeGroup.owner_name}님의 보관소` : '내 보관소',
    spaces,
    storages,
    sections,
    items,
    trashedItems,
  });

  const handleExportBackup = async (format: 'csv' | 'json') => {
    if (!canManageStructure) {
      showToast('데이터 백업은 보관소 소유자만 이용할 수 있어요.', 2800, 'info');
      return;
    }
    if (isExportingBackup) return;
    triggerHaptic('tap');
    setIsExportingBackup(true);
    try {
      const dataset = getBackupDataset();
      const { filename, content } = format === 'csv'
        ? buildBackupCsv(dataset)
        : buildBackupJson(dataset);
      const mimeType = format === 'csv' ? 'text/csv;charset=utf-8' : 'application/json;charset=utf-8';
      const result = await exportBackupFile(filename, content, mimeType);
      const isAndroidDevice = typeof navigator !== 'undefined' && /android/i.test(navigator.userAgent);
      triggerHaptic('success');
      if (result === 'shared') {
        showToast(
          `✅ ${filename} 내보내기 완료! 선택한 앱 또는 기기의 [${isAndroidDevice ? '내 파일 > 다운로드' : '파일'}]에서 확인해 주세요.`,
          3800,
          'success'
        );
      } else if (result === 'downloaded') {
        if (isAndroidDevice) {
          showToast(
            `✅ 저장 완료! 기기의 [내 파일 > 다운로드] 폴더에서 ${filename}을(를) 확인해 주세요.`,
            4200,
            'success'
          );
        } else {
          showToast(`✅ ${filename} 파일이 저장되었어요.`, 3000, 'success');
        }
      } else {
        showToast(`📋 ${format.toUpperCase()} 백업 데이터를 클립보드에 복사했어요.`, 2600, 'success');
      }
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        triggerHaptic('warning');
        showToast('파일 내보내기에 실패했어요. 잠시 후 다시 시도해 주세요.', 3000, 'warning');
      }
    } finally {
      setIsExportingBackup(false);
    }
  };

  // [Phase 3 Step 2] 휴지통 복원/영구삭제 진행 상태
  const [trashActionId, setTrashActionId] = useState<string | null>(null);
  const [isEmptyingTrash, setIsEmptyingTrash] = useState(false);

  // [Phase 3 Step 7] 상위 위치 삭제 시 하위 물건 보존 가드 바텀시트 상태
  const [deleteGuardTarget, setDeleteGuardTarget] = useState<{
    type: 'space' | 'storage' | 'section';
    id: string;
    name: string;
    pathLabel: string;
  } | null>(null);
  const [deleteGuardStep, setDeleteGuardStep] = useState<'options' | 'move'>('options');
  const [selectedMoveItemIds, setSelectedMoveItemIds] = useState<string[]>([]);
  const [moveTargetSpaceId, setMoveTargetSpaceId] = useState('');
  const [moveTargetStorageId, setMoveTargetStorageId] = useState('');
  const [moveTargetSectionId, setMoveTargetSectionId] = useState('');
  const [isDeletingLocation, setIsDeletingLocation] = useState(false);

  const closeDeleteGuard = () => {
    if (isDeletingLocation) return;
    setDeleteGuardTarget(null);
    setDeleteGuardStep('options');
    setSelectedMoveItemIds([]);
    setMoveTargetSpaceId('');
    setMoveTargetStorageId('');
    setMoveTargetSectionId('');
  };

  useEffect(() => {
    if (!registerBackHandler || !deleteGuardTarget) return;
    const unregister = registerBackHandler(() => {
      if (isDeletingLocation) return true;
      if (deleteGuardStep === 'move') {
        setDeleteGuardStep('options');
        return true;
      }
      closeDeleteGuard();
      return true;
    });
    return unregister;
  }, [registerBackHandler, deleteGuardTarget, deleteGuardStep, isDeletingLocation]);

  // [Phase 3 Step 8 UX 정리] 공간/수납처/세부위치 통합 관리(⋯) 바텀시트 상태
  const [locationActionTarget, setLocationActionTarget] = useState<{
    type: 'space' | 'storage' | 'section';
    id: string;
    name: string;
    pathLabel: string;
  } | null>(null);

  useEffect(() => {
    if (!registerBackHandler || !locationActionTarget) return;
    const unregister = registerBackHandler(() => {
      setLocationActionTarget(null);
      return true;
    });
    return unregister;
  }, [registerBackHandler, locationActionTarget]);

  // [Phase 3 Step 8] 수납처 / 세부위치 통째 이동 바텀시트 상태 (소유자 전용)
  const [relocateTarget, setRelocateTarget] = useState<{
    type: 'storage' | 'section';
    id: string;
    name: string;
    currentPath: string;
    currentParentId: string;
  } | null>(null);
  const [relocateSpaceId, setRelocateSpaceId] = useState('');
  const [relocateStorageId, setRelocateStorageId] = useState('');
  const [isRelocating, setIsRelocating] = useState(false);

  const openRelocateSheet = (type: 'storage' | 'section', id: string) => {
    if (!canManageStructure) {
      showToast('보관위치 이동은 보관소 소유자만 할 수 있어요.', 2500, 'info');
      return;
    }
    triggerHaptic('tap');
    if (type === 'storage') {
      const targetSt = storages.find((s) => s.id === id);
      if (!targetSt) return;
      const otherSpaces = spaces.filter((sp) => sp.id !== targetSt.space_id);
      if (otherSpaces.length === 0) {
        showToast('이동할 수 있는 다른 공간이 없어요.', 2400, 'info');
        return;
      }
      const curSpace = spaces.find((sp) => sp.id === targetSt.space_id);
      setRelocateSpaceId(targetSt.space_id);
      setRelocateStorageId('');
      setRelocateTarget({
        type: 'storage',
        id,
        name: targetSt.name,
        currentPath: curSpace ? `${curSpace.name} > ${targetSt.name}` : targetSt.name,
        currentParentId: targetSt.space_id,
      });
    } else {
      const targetSec = sections.find((se) => se.id === id);
      if (!targetSec) return;
      const otherStorages = storages.filter((st) => st.id !== targetSec.storage_id);
      if (otherStorages.length === 0) {
        showToast('이동할 수 있는 다른 수납처가 없어요.', 2400, 'info');
        return;
      }
      const curSt = storages.find((st) => st.id === targetSec.storage_id);
      const curSp = spaces.find((sp) => sp.id === curSt?.space_id);
      setRelocateSpaceId(curSt?.space_id || '');
      setRelocateStorageId(targetSec.storage_id);
      setRelocateTarget({
        type: 'section',
        id,
        name: targetSec.name,
        currentPath: [curSp?.name, curSt?.name, targetSec.name].filter(Boolean).join(' > '),
        currentParentId: targetSec.storage_id,
      });
    }
  };

  const handleConfirmRelocate = async () => {
    if (!relocateTarget || isRelocating) return;
    triggerHaptic('tap');
    setIsRelocating(true);
    try {
      if (relocateTarget.type === 'storage') {
        if (!relocateSpaceId) return;
        await moveStorageToSpace(relocateTarget.id, relocateSpaceId);
        const destSpace = spaces.find((sp) => sp.id === relocateSpaceId);
        setExpandedSpaces((prev) => ({ ...prev, [relocateSpaceId]: true }));
        setRelocateTarget(null);
        triggerHaptic('success');
        showToast(`📦 "${relocateTarget.name}"을(를) "${destSpace?.name || '선택한 공간'}"으로 옮겼어요!`, 2800, 'success');
      } else {
        if (!relocateStorageId) return;
        await moveSectionToStorage(relocateTarget.id, relocateStorageId);
        const destSt = storages.find((st) => st.id === relocateStorageId);
        if (destSt) {
          setExpandedSpaces((prev) => ({ ...prev, [destSt.space_id]: true }));
          setExpandedStorages((prev) => ({ ...prev, [destSt.id]: true }));
        }
        setRelocateTarget(null);
        triggerHaptic('success');
        showToast(`📍 "${relocateTarget.name}"을(를) "${destSt?.name || '선택한 수납처'}"로 옮겼어요!`, 2800, 'success');
      }
    } catch (err: any) {
      triggerHaptic('warning');
      showToast(err?.message || '위치 이동에 실패했어요. 잠시 후 다시 시도해 주세요.', 3200, 'warning');
    } finally {
      setIsRelocating(false);
    }
  };

  useEffect(() => {
    if (!registerBackHandler || !relocateTarget) return;
    const unregister = registerBackHandler(() => {
      if (!isRelocating) setRelocateTarget(null);
      return true;
    });
    return unregister;
  }, [registerBackHandler, relocateTarget, isRelocating]);

  // [보관위치 관리] 통합 새 보관위치 추가 바텀시트 상태 (등록/수정과 동일한 EditLocationPicker 사용)
  const [isAddLocationSheetOpen, setIsAddLocationSheetOpen] = useState(false);
  const [addSheetSpaceId, setAddSheetSpaceId] = useState('');
  const [addSheetStorageId, setAddSheetStorageId] = useState('');
  const [addSheetSectionId, setAddSheetSectionId] = useState('');
  const [addSheetInitialAddingType, setAddSheetInitialAddingType] = useState<'space' | 'storage' | 'section' | null>(null);
  const [addSheetSessionKey, setAddSheetSessionKey] = useState(0);

  const openAddLocationSheet = (opts?: {
    spaceId?: string;
    storageId?: string;
    initialAddingType?: 'space' | 'storage' | 'section' | null;
  }) => {
    triggerHaptic('tickWeak');
    setAddSheetSpaceId(opts?.spaceId || '');
    setAddSheetStorageId(opts?.storageId || '');
    setAddSheetSectionId('');
    setAddSheetInitialAddingType(opts?.initialAddingType ?? null);
    setAddSheetSessionKey(prev => prev + 1);
    setIsAddLocationSheetOpen(true);
  };

  useEffect(() => {
    if (!registerBackHandler || !isAddLocationSheetOpen) return;
    return registerBackHandler(() => {
      setIsAddLocationSheetOpen(false);
      return true;
    });
  }, [registerBackHandler, isAddLocationSheetOpen]);

  const { 
    user, activeGroup, myGroups, 
    myRequests, incomingRequests, 
    activeGroupMembers,
    isOwner: authIsOwner,
    canEditItems,
    canManageStructure,
    submitJoinRequest, cancelJoinRequest, 
    approveRequest, rejectRequest, refreshRequests,
    switchActiveGroup, leaveGroup,
    updateMyNickname,
    updateMemberRole,
    removeMember,
    familyShareUnlockedUntil,
    unlockFamilyShare,
    disableFamilyShare,
    restoreByRecoveryCode,
    activeInviteCode,
    generateInviteCode,
    loadActiveInviteCode
  } = useAuth();

  const customSpaceIcons = Object.keys(spaceCustomIcons);
  const customStorageIcons = Object.keys(storageCustomIcons);


  // 파일 입력 Refs
  const storageFileInputRef = useRef<HTMLInputElement>(null);
  const sectionFileInputRef = useRef<HTMLInputElement>(null);

  // 실제로 선택창(BottomSheet)에 노출할 아이콘 목록 (등록된 PNG 아이콘 전용)
  const visibleSpaceIcons = [
    ...customSpaceIcons
  ];

  const visibleStorageIcons = [
    ...customStorageIcons,
    ...STORAGE_EMOJI_OPTIONS
  ];




  // ==========================================
  // 1. [Main Page] 연동 및 공유 관련 상태
  // ==========================================
  const [syncCodeInput, setSyncCodeInput] = useState('');
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [timeLeft, setTimeLeft] = useState<string>('');

  const [isFamilyShareEnabled, setIsFamilyShareEnabled] = useState<boolean>(() => {
    const saved = localStorage.getItem('wii_family_share_enabled');
    if (saved !== null) return saved === 'true';
    return !!(familyShareUnlockedUntil && new Date(familyShareUnlockedUntil) > new Date());
  });

  const handleToggleFamilyShare = (enabled: boolean) => {
    setIsFamilyShareEnabled(enabled);
    localStorage.setItem('wii_family_share_enabled', String(enabled));
  };

  const handleResetUnlockTime = async () => {
    try {
      setIsSyncing(true);
      await disableFamilyShare();
      localStorage.removeItem('wii_family_share_unlocked_until');
      alert('가족 공유 해금 시간이 성공적으로 리셋되었습니다! 이제 다시 테스트 버튼을 눌러보세요.');
    } catch (e: any) {
      alert('리셋 실패: ' + e.message);
    } finally {
      setIsSyncing(false);
    }
  };

  useEffect(() => {
    if (!familyShareUnlockedUntil) {
      setTimeLeft('');
      return;
    }
    const updateTimer = () => {
      const diff = new Date(familyShareUnlockedUntil).getTime() - Date.now();
      if (diff <= 0) {
        setTimeLeft('만료됨');
      } else {
        const hours = Math.floor(diff / (1000 * 60 * 60));
        const mins = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
        const secs = Math.floor((diff % (1000 * 60)) / 1000);
        setTimeLeft(`${hours}시간 ${mins}분 ${secs}초 남음`);
      }
    };
    updateTimer();
    const timer = setInterval(updateTimer, 1000);
    return () => clearInterval(timer);
  }, [familyShareUnlockedUntil]);

  const [myNicknameInput, setMyNicknameInput] = useState('');
  const [joinNicknameInput, setJoinNicknameInput] = useState('');

  // 내 호칭 정보 가져와서 인풋 상태 동기화
  const myMemberInfo = activeGroupMembers.find(m => m.user_id === user?.id);
  const myNickname = myMemberInfo?.user_name || localStorage.getItem('wii_my_nickname') || '';

  useEffect(() => {
    if (myNickname) {
      setMyNicknameInput(myNickname);
      if (myNickname !== '소유자' && myNickname !== '가족') {
        setJoinNicknameInput(prev => prev || myNickname);
      }
    } else {
      setMyNicknameInput('');
    }
  }, [myNickname]);

  // 데이터 보관 모드 안내 토글 상태
  const [showModeInfo, setShowModeInfo] = useState(false);
  const modeInfoRef = useRef<HTMLDivElement>(null);

  // 소유자 권한 안내 토글 상태
  const [showOwnerPermissionHelp, setShowOwnerPermissionHelp] = useState(false);
  const ownerHelpRef = useRef<HTMLDivElement>(null);

  // 가족 동기화 가이드 안내 토글 상태
  const [showSyncGuide, setShowSyncGuide] = useState(false);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (modeInfoRef.current && !modeInfoRef.current.contains(event.target as Node)) {
        setShowModeInfo(false);
      }
      if (ownerHelpRef.current && !ownerHelpRef.current.contains(event.target as Node)) {
        setShowOwnerPermissionHelp(false);
      }
    };
    if (showModeInfo || showOwnerPermissionHelp) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [showModeInfo, showOwnerPermissionHelp]);

  // 유통기한 알림 기준일 상태 및 변경 핸들러
  const [notifyDays, setNotifyDays] = useState<number>(() => {
    const saved = localStorage.getItem('wii_expiration_notify_days');
    return saved ? parseInt(saved, 10) : 7;
  });

  const [tempNotifyDays, setTempNotifyDays] = useState<string>(() => {
    const saved = localStorage.getItem('wii_expiration_notify_days');
    return saved || '7';
  });

  const handleNotifyDaysChange = (days: number) => {
    setNotifyDays(days);
    setTempNotifyDays(days.toString());
    localStorage.setItem('wii_expiration_notify_days', days.toString());
  };

  const groupCode = activeGroup?.code || null;
  const myOwnGroup = (activeGroup && user && (activeGroup.owner_id === user.id || activeGroup.my_role === 'owner'))
    ? activeGroup
    : (myGroups.find(g => user && (g.owner_id === user.id || g.my_role === 'owner')) || activeGroup);
  const ownerGroup = myOwnGroup || activeGroup;
  const isOwnerActive = Boolean(authIsOwner || (activeGroup && user && (activeGroup.owner_id === user.id || activeGroup.my_role === 'owner' || activeGroupMembers.some(m => m.user_id === user.id && m.role === 'owner'))));

  // 보관소 복구 코드 및 기기 변경 복원 상태 (현재 사용 중인 내 소유 보관소의 코드를 최우선 표시)
  const [recoveryInput, setRecoveryInput] = useState('');
  const [recoveryNicknameInput, setRecoveryNicknameInput] = useState('');
  const [isRestoring, setIsRestoring] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const myRecoveryCode = (isOwnerActive && activeGroup?.code)
    ? activeGroup.code
    : (myOwnGroup?.code || activeGroup?.code || '');

  // 앱 평가 및 리뷰 바텀시트 상태
  const [isReviewSheetOpen, setIsReviewSheetOpen] = useState(false);
  const [reviewRating, setReviewRating] = useState<number>(() => {
    const saved = localStorage.getItem('wii_user_rating');
    return saved ? parseInt(saved, 10) : 5;
  });
  const [reviewComment, setReviewComment] = useState<string>(() => {
    return localStorage.getItem('wii_user_review_comment') || '';
  });
  const [selectedReviewTags, setSelectedReviewTags] = useState<string[]>([]);

  // 공장 초기화 위험한 실행 확인 상태 및 핸들러
  const [isResetConfirmSheetOpen, setIsResetConfirmSheetOpen] = useState(false);
  const [resetNicknameInput, setResetNicknameInput] = useState('');

  // 가족 멤버 권한 설정 바텀시트 대상
  const [roleEditTarget, setRoleEditTarget] = useState<GroupMember | null>(null);

  const handleExecuteResetConfirm = () => {
    const targetNickname = (myNickname || '소유자').trim();
    const inputNickname = resetNicknameInput.trim();

    if (inputNickname.toLowerCase() !== targetNickname.toLowerCase()) {
      triggerHaptic('error');
      showToast(`⚠️ 내 호칭이 일치하지 않습니다. "${targetNickname}"을(를) 정확히 입력해 주세요.`, 3000, 'warning');
      return;
    }

    triggerHaptic('basicMedium');
    setIsResetConfirmSheetOpen(false);

    // 바텀시트 닫힘 애니메이션 후 커스텀 confirm 대화상자 노출
    setTimeout(async () => {
      const confirmed = await showCustomConfirm(
        '기기의 모든 저장소 캐시와 연동 세션을 지우고 공장 초기화하시겠습니까?\n(새 보관함이 발급됩니다)',
        {
          title: '공장 초기화 확인',
          confirmText: '초기화 실행',
          cancelText: '취소',
          isDanger: true,
        }
      );

      if (confirmed) {
        try {
          if (isSupabaseConfigured && supabase) {
            const { data: { session } } = await supabase.auth.getSession();
            const currentUserId = session?.user?.id;
            if (currentUserId) {
              // 1. 내가 '멤버'로 참여 중인 보관소가 있다면 멤버십 자동 탈퇴(삭제)
              // (소유자의 화면에 Realtime으로 0.5초만에 자동 반영되어 멤버 목록에서 즉시 사라짐)
              await supabase
                .from('group_members')
                .delete()
                .eq('user_id', currentUserId)
                .eq('role', 'member');

              // 2. 내가 보낸 대기 중인 가입 신청서가 있다면 삭제
              await supabase
                .from('group_join_requests')
                .delete()
                .eq('requester_id', currentUserId);
            }
            await supabase.auth.signOut();
          }
          // [v1.2.2] 공장 초기화 시 토스 네이티브 영구 백업 키도 함께 소거
          await nativeStorage.clearAllBackupKeys();
        } catch (e) {
          console.warn('Sign out & auto-leave during reset error:', e);
        }
        localStorage.clear();
        sessionStorage.clear();
        forceReload(true);
      }
    }, 200);
  };

  const handleRestore = async () => {
    const raw = recoveryInput.trim();
    const wiiMatch = raw.match(/wii-[a-z0-9]+/i);
    const digitMatch = raw.match(/\b\d{6}\b/);
    const code = wiiMatch ? wiiMatch[0].toLowerCase() : (digitMatch ? digitMatch[0] : raw);
    if (!code) {
      showToast('⚠️ 복구 코드를 입력해 주세요.', 2000, 'error');
      return;
    }
    setIsRestoring(true);
    try {
      triggerHaptic('basicMedium');
      const restored = await restoreByRecoveryCode(code, recoveryNicknameInput.trim() || undefined);
      triggerHaptic('success');
      await showCustomAlert(
        `🎉 "${restored.code || code}" 보관소가 성공적으로 복원되었습니다!\n\n확인을 누르면 복원된 보관소로 이동합니다.`,
        { title: '보관소 복원 완료' }
      );
      forceReload(true);
    } catch (err: any) {
      triggerHaptic('error');
      showToast(err.message || '복구 중 오류가 발생했습니다. 코드를 확인해 주세요.', 3000, 'error');
      setIsRestoring(false);
    }
  };

  const handleCopyCode = async () => {
    if (!myRecoveryCode) return;
    try {
      await navigator.clipboard.writeText(myRecoveryCode);
      setCopiedCode(true);
      triggerHaptic('tap');
      showToast('📋 복구 코드가 복사되었습니다! 안전한 곳에 보관해 주세요.', 2000, 'info');
      setTimeout(() => setCopiedCode(false), 3000);
    } catch (e) {
      showToast(`복구 코드: ${myRecoveryCode}`, 3000, 'info');
    }
  };

  const [ownerGroupMembers, setOwnerGroupMembers] = useState<GroupMember[]>([]);

  useEffect(() => {
    if (subPage === 'sync' && myOwnGroup) {
      if (activeGroup?.id === myOwnGroup.id) {
        setOwnerGroupMembers(activeGroupMembers);
      } else {
        dbService.groups.listMembers(myOwnGroup.id).then(members => {
          setOwnerGroupMembers(members);
        }).catch(err => {
          console.warn('Failed to load my own group members:', err);
        });
      }
    } else {
      setOwnerGroupMembers([]);
    }
  }, [subPage, myOwnGroup?.id, activeGroup?.id, activeGroupMembers]);

  const handleConnectGroupCode = async () => {
    const raw = syncCodeInput.trim();
    const wiiMatch = raw.match(/wii-[a-z0-9]+/i);
    const code = (wiiMatch ? wiiMatch[0] : raw).toLowerCase();
    if (!code) {
      showToast('공유 코드를 입력해 주세요.', 2000, 'warning');
      return;
    }

    if (activeGroup?.code.toLowerCase() === code) {
      showToast('현재 이미 사용 중인 보관소입니다.', 2500, 'warning');
      return;
    }

    const isMyOwnGroup = myGroups.some(g => g.code.toLowerCase() === code && user && (g.owner_id === user.id || g.my_role === 'owner'));
    if (isMyOwnGroup) {
      showToast('내가 소유한 보관소입니다. 상단 보관소 목록에서 전환할 수 있습니다.', 2500, 'warning');
      return;
    }

    const isAlreadyMember = myGroups.some(g => g.code.toLowerCase() === code);
    if (isAlreadyMember) {
      showToast('이미 공유되어 있는 보관소입니다. 상단 보관소 목록에서 전환해 보세요!', 3000, 'info');
      return;
    }

    const alreadyPending = myRequests.some(r => r.status === 'pending');
    if (alreadyPending) {
      showToast('이미 승인 대기 중인 신청이 있습니다.', 2500, 'warning');
      return;
    }

    const typedJoinNickname = joinNicknameInput.trim();
    const savedCustomNickname = localStorage.getItem('wii_my_nickname')?.trim();
    const memberName = activeGroupMembers.find(m => m.user_id === user?.id)?.user_name?.trim();
    const realNickname = [typedJoinNickname, savedCustomNickname, memberName, myNickname?.trim()].find(
      (n): n is string => Boolean(n && n !== '소유자' && n !== '가족')
    );
    const safeNickname = realNickname || '가족';

    try {
      setIsSyncing(true);
      setSyncError(null);

      // 실제 사용자 호칭이 입력된 경우 내 호칭에도 즉시 동기화 (승인 후 '가족' 덮어쓰기 원천 차단)
      if (realNickname) {
        try {
          await updateMyNickname(realNickname);
        } catch (nickErr) {
          console.warn('Pre-join nickname update skipped:', nickErr);
        }
      }

      // 소유자 승인 절차를 거치기 위해 참여 신청 전송 (승인 과정 복원)
      await submitJoinRequest(code, safeNickname);
      setSyncCodeInput('');

      showToast(`가족 보관소(코드: ${code})에 공유를 신청했습니다!\n소유자가 승인하면 자동으로 연결됩니다.`, 3800, 'info');
      await refreshRequests();
    } catch (err: any) {
      console.error('Failed to submit join request:', err);
      setSyncError(err.message || '공유 신청에 실패했습니다. 코드를 다시 확인해 주세요.');
      showToast(err.message || '공유 신청에 실패했습니다.', 3000, 'warning');
    } finally {
      setIsSyncing(false);
    }
  };

  const forceReload = (resetTab = false) => {
    if (resetTab) {
      localStorage.setItem('wii_active_tab', 'home');
      localStorage.setItem('wii_settings_subpage', 'main');
    }
    const url = new URL(window.location.href);
    url.searchParams.set('t', Date.now().toString());
    window.location.href = url.toString();
  };

  // ==========================================
  // 2. [Add Location Page] 보관위치 등록 상태
  // ==========================================
  const [locationType, setLocationType] = useState<'space' | 'storage' | 'section'>('space');
  const [isFromAddTabMode, setIsFromAddTabMode] = useState(false);
  const [isSubmittingLocation, setIsSubmittingLocation] = useState(false);
  const [isSpacePresetsOpen, setIsSpacePresetsOpen] = useState(false);
  const [isStoragePresetsOpen, setIsStoragePresetsOpen] = useState(false);
  const [isSectionPresetsOpen, setIsSectionPresetsOpen] = useState(false);

  useEffect(() => {
    setIsSpacePresetsOpen(false);
    setIsStoragePresetsOpen(false);
    setIsSectionPresetsOpen(false);
  }, [subPage, locationType]);

  // 2-1) 공간 추가용
  const [locSpaceName, setLocSpaceName] = useState('');
  const [locSpaceIcon, setLocSpaceIcon] = useState(() => customSpaceIcons[0] || '🏠');

  // 2-2) 수납처 추가용
  const [locSelectedSpaceId, setLocSelectedSpaceId] = useState('');
  const [locStorageName, setLocStorageName] = useState('');
  const locStorageNameRef = useRef(locStorageName);
  useEffect(() => {
    locStorageNameRef.current = locStorageName;
  }, [locStorageName]);
  const [locStorageIcon, setLocStorageIcon] = useState('📦');
  const [locStorageImageFile, setLocStorageImageFile] = useState<File | null>(null);
  const [locStorageImagePreview, setLocStorageImagePreview] = useState<string | null>(null);
  const [isAnalyzingStorageImage, setIsAnalyzingStorageImage] = useState(false);
  const [storageAiElapsedMs, setStorageAiElapsedMs] = useState<number | null>(null);

  // 아이콘 선택용 바텀시트 모달 상태
  const [isSpaceIconSheetOpen, setIsSpaceIconSheetOpen] = useState(false);
  const [isStorageIconSheetOpen, setIsStorageIconSheetOpen] = useState(false);

  // 2-3) 세부위치 추가용
  const [locSelectedStorageSpaceId, setLocSelectedStorageSpaceId] = useState('');
  const [locSelectedStorageId, setLocSelectedStorageId] = useState('');
  const [locSectionName, setLocSectionName] = useState('');
  const [locSectionImageFile, setLocSectionImageFile] = useState<File | null>(null);
  const [locSectionImagePreview, setLocSectionImagePreview] = useState<string | null>(null);
  // 수납처 고화질 사진 크게 보기 팝업 상태
  const [previewStorage, setPreviewStorage] = useState<StorageUnit | null>(null);
  // 세부위치 고화질 사진/상세 정보 바텀시트 팝업 상태
  const [previewSection, setPreviewSection] = useState<Section | null>(null);

  // 노출 아이콘 관리용 현재 선택 탭

  const [imagePickerTarget, setImagePickerTarget] = useState<'storage' | 'section' | 'editStorage' | 'editSection' | null>(null);

  const handleImageSelected = async (file: File) => {
    const currentTarget = imagePickerTarget;
    let optimized = file;
    if (file.size > 250 * 1024) {
      try {
        optimized = await compressImage(file, 1024, 1024, 0.8);
      } catch (e) {
        console.warn('Image compression failed:', e);
      }
    }
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result as string;
      if (currentTarget === 'storage') {
        setLocStorageImageFile(optimized);
        setLocStorageImagePreview(result);
      } else if (currentTarget === 'section') {
        setLocSectionImageFile(optimized);
        setLocSectionImagePreview(result);
      } else if (currentTarget === 'editStorage' || currentTarget === 'editSection') {
        setEditLocImageFile(optimized);
        setEditLocImagePreview(result);
      }
    };
    reader.readAsDataURL(optimized);

    // 2단계 수납처 사진 첨부 시 이름이 비어있으면 AI로 수납처 이름 자동 인식
    if (currentTarget === 'storage' && !locStorageNameRef.current.trim() && isAiVisionConfigured()) {
      setStorageAiElapsedMs(null);
      setIsAnalyzingStorageImage(true);
      try {
        const aiResult = await recognizeStorageName(optimized);
        if (aiResult?.name && !locStorageNameRef.current.trim()) {
          setLocStorageName(aiResult.name);
          if (typeof aiResult.elapsedMs === 'number') {
            setStorageAiElapsedMs(aiResult.elapsedMs);
          }
          triggerHaptic('success');
        }
      } catch (err) {
        console.warn('[SettingsTab] Storage AI recognition failed:', err);
      } finally {
        setIsAnalyzingStorageImage(false);
      }
    }
  };

  // 2-4) 보관위치 관리 아코디언 토글 상태
  const [expandedSpaces, setExpandedSpaces] = useState<Record<string, boolean>>({});
  const [expandedStorages, setExpandedStorages] = useState<Record<string, boolean>>({});

  const toggleSpace = (spaceId: string) => {
    setExpandedSpaces(prev => ({ ...prev, [spaceId]: !prev[spaceId] }));
  };

  const toggleStorage = (storageId: string) => {
    setExpandedStorages(prev => ({ ...prev, [storageId]: !prev[storageId] }));
  };

  // ==========================================
  // 3. [Edit Location] 보관위치 수정 상태 및 핸들러
  // ==========================================
  const [isEditLocationSheetOpen, setIsEditLocationSheetOpen] = useState(false);
  const [editLocType, setEditLocType] = useState<'space' | 'storage' | 'section'>('space');
  const [editLocId, setEditLocId] = useState('');
  const [editLocName, setEditLocName] = useState('');
  const [editLocIcon, setEditLocIcon] = useState('🏠');
  const [editLocImageFile, setEditLocImageFile] = useState<File | null>(null);
  const [editLocImagePreview, setEditLocImagePreview] = useState<string | null>(null);
  const [editLocOriginalImagePreview, setEditLocOriginalImagePreview] = useState<string | null>(null);
  const [isSavingLocEdit, setIsSavingLocEdit] = useState(false);

  const isPhotoChanged = editLocOriginalImagePreview !== null && (editLocImageFile !== null || editLocImagePreview !== editLocOriginalImagePreview);
  const [isEditSpaceIconSheetOpen, setIsEditSpaceIconSheetOpen] = useState(false);
  const [isEditStorageIconSheetOpen, setIsEditStorageIconSheetOpen] = useState(false);
  const editStorageFileInputRef = useRef<HTMLInputElement>(null);
  const editSectionFileInputRef = useRef<HTMLInputElement>(null);

  const handleEditStorageImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setEditLocImageFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setEditLocImagePreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleEditSectionImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setEditLocImageFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setEditLocImagePreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleStartEditLocation = (type: 'space' | 'storage' | 'section', id: string) => {
    setEditLocType(type);
    setEditLocId(id);
    setEditLocImageFile(null);
    setEditLocImagePreview(null);
    setEditLocOriginalImagePreview(null);
    
    if (type === 'space') {
      const space = spaces.find(s => s.id === id);
      if (space) {
        setEditLocName(space.name);
        setEditLocIcon(space.icon);
        setIsEditLocationSheetOpen(true);
      }
    } else if (type === 'storage') {
      const storage = storages.find(st => st.id === id);
      if (storage) {
        setEditLocName(storage.name);
        setEditLocIcon(storage.icon);
        setEditLocImagePreview(storage.image_url || null);
        setEditLocOriginalImagePreview(storage.image_url || null);
        setIsEditLocationSheetOpen(true);
      }
    } else if (type === 'section') {
      const section = sections.find(se => se.id === id);
      if (section) {
        setEditLocName(section.name);
        setEditLocImagePreview(section.image_url || null);
        setEditLocOriginalImagePreview(section.image_url || null);
        setIsEditLocationSheetOpen(true);
      }
    }
  };

  const handleSaveLocationEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editLocName.trim()) return;

    if (editLocImageFile) {
      const confirmed = window.confirm('사진을 변경하시겠습니까?');
      if (!confirmed) {
        return;
      }
    }

    setIsSavingLocEdit(true);

    try {
      if (editLocType === 'space') {
        await updateSpace(editLocId, {
          name: editLocName.trim(),
          icon: editLocIcon
        });
      } else if (editLocType === 'storage') {
        let imageUrl: string | null = null;
        if (editLocImageFile) {
          imageUrl = await uploadImage(editLocImageFile);
        } else if (editLocImagePreview) {
          imageUrl = editLocImagePreview;
        }
        await updateStorage(editLocId, {
          name: editLocName.trim(),
          icon: editLocIcon,
          image_url: imageUrl
        });
      } else if (editLocType === 'section') {
        let imageUrl: string | null = null;
        if (editLocImageFile) {
          imageUrl = await uploadImage(editLocImageFile);
        } else if (editLocImagePreview) {
          imageUrl = editLocImagePreview;
        }

        await updateSection(editLocId, {
          name: editLocName.trim(),
          image_url: imageUrl
        });
      }
      setIsEditLocationSheetOpen(false);
      alert('보관위치 수정이 완료되었습니다.');
    } catch (err: any) {
      console.error(err);
      alert('보관위치 수정에 실패했습니다: ' + err.message);
    } finally {
      setIsSavingLocEdit(false);
    }
  };

  const availableStoragesForSectionLoc = storages.filter(st => st.space_id === locSelectedStorageSpaceId);

  // 외부(AddTab 등)에서 호출 시 전달된 파라미터 수신 처리
  useEffect(() => {
    if (subPage !== 'add') {
      setIsFromAddTabMode(false);
      return;
    }

    const savedParams = sessionStorage.getItem('wii_settings_navigate_params');
    if (savedParams) {
      try {
        const params = JSON.parse(savedParams);
        const fromAdd = Boolean(params.fromAddTab || sessionStorage.getItem('wii_location_add_redirect') === 'add');
        setIsFromAddTabMode(fromAdd);

        if (params.locationType) {
          setLocationType(params.locationType);
        }

        // 전달된 spaceId/storageId 최우선 적용, 없으면 드래프트에서 보정
        let resolvedSpaceId = params.spaceId || '';
        let resolvedStorageId = params.storageId || '';
        if (!resolvedSpaceId || !resolvedStorageId) {
          const draftStr = localStorage.getItem('wii_add_item_draft') || sessionStorage.getItem('wii_add_item_draft');
          if (draftStr) {
            const draft = JSON.parse(draftStr);
            if (!resolvedSpaceId && draft.selectedSpaceId) resolvedSpaceId = draft.selectedSpaceId;
            if (!resolvedStorageId && draft.selectedStorageId) resolvedStorageId = draft.selectedStorageId;
          }
        }
        if (resolvedSpaceId) {
          setLocSelectedSpaceId(resolvedSpaceId);
          setLocSelectedStorageSpaceId(resolvedSpaceId);
        }
        if (resolvedStorageId) {
          setLocSelectedStorageId(resolvedStorageId);
        }

        sessionStorage.removeItem('wii_settings_navigate_params');
      } catch (e) {
        console.error(e);
      }
    } else if (sessionStorage.getItem('wii_location_add_redirect') !== 'add') {
      setIsFromAddTabMode(false);
    }
  }, [subPage]);

  // 보관위치 등록 실행 핸들러
  const handleLocationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmittingLocation(true);

    try {
      let createdId = '';
      let createdName = '';
      let createdTypeName = '';

      if (locationType === 'space') {
        if (!locSpaceName.trim()) return;
        const created = await createSpace(locSpaceName.trim(), locSpaceIcon);
        createdId = created.id;
        createdName = locSpaceName.trim();
        createdTypeName = '공간';
        
        setLocSpaceName('');
        setLocSpaceIcon(customSpaceIcons[0] || '🏠');
        
        // 새로 추가된 공간을 리스트에서 바로 볼 수 있도록 미리 확장 상태로 둡니다.
        setExpandedSpaces(prev => ({ ...prev, [createdId]: true }));
      } 
      else if (locationType === 'storage') {
        if (!locSelectedSpaceId) {
          alert('소속할 상위 공간을 선택해 주세요.');
          setIsSubmittingLocation(false);
          return;
        }
        if (!locStorageName.trim()) return;

        let imageUrl: string | undefined = undefined;
        if (locStorageImageFile) {
          imageUrl = await uploadImage(locStorageImageFile);
        }

        const created = await createStorage(locSelectedSpaceId, locStorageName.trim(), locStorageIcon, imageUrl);
        createdId = created.id;
        createdName = locStorageName.trim();
        createdTypeName = '수납처';
        
        setLocStorageName('');
        setLocStorageIcon('📦');
        setLocStorageImageFile(null);
        setLocStorageImagePreview(null);
        
        // 새로 추가된 수납처와 부모 공간을 목록에서 즉시 확인할 수 있게 확장 상태로 둡니다.
        setExpandedSpaces(prev => ({ ...prev, [locSelectedSpaceId]: true }));
        setExpandedStorages(prev => ({ ...prev, [createdId]: true }));
      } 
      else if (locationType === 'section') {
        if (!locSelectedStorageId) {
          alert('소속할 상위 수납처를 선택해 주세요.');
          setIsSubmittingLocation(false);
          return;
        }
        if (!locSectionName.trim()) return;

        let imageUrl: string | undefined = undefined;
        if (locSectionImageFile) {
          imageUrl = await uploadImage(locSectionImageFile);
        }

        const created = await createSection(locSelectedStorageId, locSectionName.trim(), undefined, imageUrl);
        createdId = created.id;
        createdName = locSectionName.trim();
        createdTypeName = '세부 위치';
        
        setLocSectionName('');
        setLocSectionImageFile(null);
        setLocSectionImagePreview(null);
        
        // 새로 추가된 세부위치의 부모 공간과 수납처를 확장합니다.
        setExpandedSpaces(prev => ({ ...prev, [locSelectedStorageSpaceId]: true }));
        setExpandedStorages(prev => ({ ...prev, [locSelectedStorageId]: true }));
      }

      // 블로킹 알림창 대신 성공 햅틱 + 2초 비차단 토스트로 즉시 전환
      triggerHaptic('success');
      const particle = createdTypeName === '공간' ? '이' : '가';
      showToast(`"${createdName}" ${createdTypeName}${particle} 추가되었어요`, 2000, 'success');

      // 복귀 라우팅 처리 (AddTab에서 강제 이동해온 경우인지 판별)
      const redirectTab = sessionStorage.getItem('wii_location_add_redirect');
      if (redirectTab === 'add') {
        sessionStorage.removeItem('wii_location_add_redirect');
        
        // 새로 생성된 보관 구조 ID를 AddTab의 폼 드래프트에 주입하여
        // 돌아갔을 때 사용자 클릭 없이 자동 선택되도록 지원합니다.
        const draftStr = localStorage.getItem('wii_add_item_draft') || sessionStorage.getItem('wii_add_item_draft');
        if (draftStr) {
          try {
            const draft = JSON.parse(draftStr);
            if (locationType === 'space') {
              draft.selectedSpaceId = createdId;
              draft.selectedStorageId = '';
              draft.selectedSectionId = '';
            } else if (locationType === 'storage') {
              draft.selectedSpaceId = locSelectedSpaceId;
              draft.selectedStorageId = createdId;
              draft.selectedSectionId = '';
            } else if (locationType === 'section') {
              draft.selectedSpaceId = locSelectedStorageSpaceId;
              draft.selectedStorageId = locSelectedStorageId;
              draft.selectedSectionId = createdId;
            }
            localStorage.setItem('wii_add_item_draft', JSON.stringify(draft));
            sessionStorage.setItem('wii_add_item_draft', JSON.stringify(draft));
          } catch (err) {
            console.error('Draft auto-injection failed:', err);
          }
        }
        
        // 새물건 등록 탭으로 복귀
        onNavigateTab('add');
      } else {
        // 새 보관위치 추가 화면(subPage === 'add')으로 복귀
        onChangeSubPage('add');
      }
    } catch (err: any) {
      console.error(err);
      alert('보관위치 생성에 실패했습니다: ' + err.message);
    } finally {
      setIsSubmittingLocation(false);
    }
  };

  // ==========================================
  // [삭제] 공간/수납처/세부위치 삭제 처리 (Phase 3 Step 7 보존 가드 적용)
  // ==========================================
  const getAffectedScope = (type: 'space' | 'storage' | 'section', id: string) => {
    let childStorageIds: string[] = [];
    let childSectionIds: string[] = [];
    if (type === 'space') {
      childStorageIds = storages.filter((st) => st.space_id === id).map((st) => st.id);
      childSectionIds = sections
        .filter((sec) => childStorageIds.includes(sec.storage_id))
        .map((sec) => sec.id);
    } else if (type === 'storage') {
      childSectionIds = sections.filter((sec) => sec.storage_id === id).map((sec) => sec.id);
    } else {
      childSectionIds = [id];
    }
    const childItems = items.filter((it) => childSectionIds.includes(it.section_id));
    return {
      storageCount: childStorageIds.length,
      sectionCount: type === 'section' ? 0 : childSectionIds.length,
      affectedSectionIds: childSectionIds,
      affectedItems: childItems,
    };
  };

  const openMoveStepInDeleteGuard = (affectedSectionIds: string[], affectedItemIds: string[]) => {
    const validSections = sections.filter((sec) => !affectedSectionIds.includes(sec.id));
    if (validSections.length === 0) {
      showToast('옮길 수 있는 다른 보관 위치가 없어요.', 2500, 'info');
      return;
    }
    // 첫 번째 유효한 목표 위치를 기본 선택
    const firstValidSec = validSections[0];
    const firstValidStorage = storages.find((st) => st.id === firstValidSec.storage_id);
    const firstValidSpaceId = firstValidStorage?.space_id || '';
    setMoveTargetSpaceId(firstValidSpaceId);
    setMoveTargetStorageId(firstValidStorage?.id || '');
    setMoveTargetSectionId(firstValidSec.id);
    setSelectedMoveItemIds(affectedItemIds);
    setDeleteGuardStep('move');
  };

  const handleConfirmLocationDelete = async (
    mode: 'move' | 'trash' | 'empty',
    targetSectionId?: string
  ) => {
    if (!deleteGuardTarget || isDeletingLocation) return;
    const { type, id, name } = deleteGuardTarget;
    triggerHaptic('tap');
    setIsDeletingLocation(true);
    try {
      const { movedCount, trashedCount } = await deleteLocationWithGuard(
        type,
        id,
        mode,
        targetSectionId
      );
      setDeleteGuardTarget(null);
      setDeleteGuardStep('options');
      setSelectedMoveItemIds([]);
      triggerHaptic('success');
      if (mode === 'move' && movedCount > 0) {
        showToast(`📦 물건 ${movedCount}개를 옮기고 "${name}" 위치를 삭제했어요.`, 3000, 'success');
      } else if (mode === 'trash' && trashedCount > 0) {
        showToast(`🗑️ 물건 ${trashedCount}개를 30일 휴지통으로 보내고 "${name}" 위치를 삭제했어요.`, 3000, 'info');
      } else {
        showToast(`✅ "${name}" 위치를 삭제했어요.`, 2200, 'success');
      }
    } catch (err: any) {
      triggerHaptic('warning');
      showToast(err?.message || '삭제 처리에 실패했어요. 잠시 후 다시 시도해 주세요.', 3000, 'warning');
    } finally {
      setIsDeletingLocation(false);
    }
  };

  const handlePartialMoveItems = async (remainingAfterMoveIds: string[]) => {
    if (!deleteGuardTarget || isDeletingLocation) return;
    if (selectedMoveItemIds.length === 0 || !moveTargetSectionId) return;
    triggerHaptic('tap');
    setIsDeletingLocation(true);
    try {
      const movedCount = await moveItemsToSection(selectedMoveItemIds, moveTargetSectionId);
      triggerHaptic('success');
      const targetSec = sections.find((s) => s.id === moveTargetSectionId);
      showToast(
        `📦 물건 ${movedCount}개를 "${targetSec?.name || '선택한 위치'}"로 옮겼어요.`,
        2600,
        'success'
      );
      if (remainingAfterMoveIds.length === 0) {
        setSelectedMoveItemIds([]);
        setDeleteGuardStep('options');
      } else {
        setSelectedMoveItemIds(remainingAfterMoveIds);
      }
    } catch (err: any) {
      triggerHaptic('warning');
      showToast(err?.message || '물건 이동에 실패했어요. 잠시 후 다시 시도해 주세요.', 3000, 'warning');
    } finally {
      setIsDeletingLocation(false);
    }
  };

  const handleDeleteSpace = async (id: string, name: string) => {
    if (!canManageStructure) {
      showToast('보관위치 삭제는 보관소 소유자만 할 수 있어요.', 2500, 'info');
      return;
    }
    triggerHaptic('tap');
    setDeleteGuardStep('options');
    setDeleteGuardTarget({
      type: 'space',
      id,
      name,
      pathLabel: name,
    });
  };

  const handleDeleteStorage = async (id: string, name: string) => {
    if (!canManageStructure) {
      showToast('보관위치 삭제는 보관소 소유자만 할 수 있어요.', 2500, 'info');
      return;
    }
    const targetStorage = storages.find((st) => st.id === id);
    const parentSpace = spaces.find((sp) => sp.id === targetStorage?.space_id);
    triggerHaptic('tap');
    setDeleteGuardStep('options');
    setDeleteGuardTarget({
      type: 'storage',
      id,
      name,
      pathLabel: parentSpace ? `${parentSpace.name} > ${name}` : name,
    });
  };

  const handleDeleteSection = async (id: string, name: string) => {
    if (!canManageStructure) {
      showToast('보관위치 삭제는 보관소 소유자만 할 수 있어요.', 2500, 'info');
      return;
    }
    const targetSection = sections.find((sec) => sec.id === id);
    const parentStorage = storages.find((st) => st.id === targetSection?.storage_id);
    const parentSpace = spaces.find((sp) => sp.id === parentStorage?.space_id);
    const pathParts = [parentSpace?.name, parentStorage?.name, name].filter(Boolean);
    triggerHaptic('tap');
    setDeleteGuardStep('options');
    setDeleteGuardTarget({
      type: 'section',
      id,
      name,
      pathLabel: pathParts.join(' > '),
    });
  };

  // 보관위치 입력 폼 전체 초기화
  const resetLocationForm = () => {
    setLocSpaceName('');
    setLocSpaceIcon(customSpaceIcons[0] || '🏠');
    setLocSelectedSpaceId('');
    setLocStorageName('');
    setLocStorageIcon('📦');
    setLocStorageImageFile(null);
    setLocStorageImagePreview(null);
    setLocSelectedStorageSpaceId('');
    setLocSelectedStorageId('');
    setLocSectionName('');
    setLocSectionImageFile(null);
    setLocSectionImagePreview(null);
    setLocationType('space');
  };

  // 뒤로가기 / 취소 버튼 처리
  const handleBackArrow = () => {
    if (subPage === 'add') {
      resetLocationForm();
    }
    const redirectTab = sessionStorage.getItem('wii_location_add_redirect');
    if (subPage === 'add' && redirectTab === 'add') {
      sessionStorage.removeItem('wii_location_add_redirect');
      onNavigateTab('add');
    } else if (subPage === 'add') {
      onChangeSubPage('manage');
    } else if (subPage !== 'main') {
      onChangeSubPage('main');
    }
  };

  // 위치 고정(Sticky) 반투명 블러 서브페이지 헤더 렌더러
  const renderStickyHeader = (title: string, subtitle?: string, onCustomBack?: () => void) => (
    <div style={{
      position: 'sticky',
      top: '-20px',
      margin: '-20px -20px 16px -20px',
      padding: '14px 20px',
      background: 'rgba(255, 255, 255, 0.10)',
      backdropFilter: 'blur(4px)',
      WebkitBackdropFilter: 'blur(4px)',
      borderBottom: '1px solid rgba(0, 0, 0, 0.04)',
      display: 'flex',
      alignItems: 'center',
      gap: '12px',
      zIndex: 30,
    }}>
      <button 
        type="button"
        onClick={() => {
          triggerHaptic('tap');
          if (onCustomBack) {
            onCustomBack();
          } else {
            handleBackArrow();
          }
        }}
        style={{ 
          border: '1px solid rgba(0, 0, 0, 0.08)', 
          background: 'rgba(255, 255, 255, 0.72)', 
          cursor: 'pointer', 
          color: 'var(--text-primary)', 
          display: 'flex', 
          alignItems: 'center', 
          justifyContent: 'center',
          width: '36px', 
          height: '36px', 
          borderRadius: '50%',
          flexShrink: 0,
          boxShadow: '0 2px 6px rgba(0, 0, 0, 0.05)',
          transition: 'transform 0.1s ease, background 0.15s ease',
        }}
        onMouseDown={(e) => e.currentTarget.style.transform = 'scale(0.92)'}
        onMouseUp={(e) => e.currentTarget.style.transform = 'scale(1)'}
        onTouchStart={(e) => e.currentTarget.style.transform = 'scale(0.92)'}
        onTouchEnd={(e) => e.currentTarget.style.transform = 'scale(1)'}
        title="뒤로가기"
      >
        <ArrowLeft size={20} />
      </button>
      <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0, flex: 1 }}>
        <h2 className="h2-title" style={{ margin: 0, fontSize: '19px', fontWeight: '700', lineHeight: 1.25, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', textShadow: '0 1px 3px rgba(255, 255, 255, 0.8)' }}>
          {title}
        </h2>
        {subtitle && (
          <span style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '2px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', textShadow: '0 1px 2px rgba(255, 255, 255, 0.8)' }}>
            {subtitle}
          </span>
        )}
      </div>
    </div>
  );

  return (
    <div className="page-transition">
      {/* =========================================================================
          [1] 설정 메인 홈 페이지 (subPage === 'main')
         ========================================================================= */}
      {subPage === 'main' && (
        <div>
          {/* Header */}
          <div style={{ marginBottom: '16px' }}>
            <h2 className="h2-title" style={{ fontSize: '20px', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '8px', margin: 0, marginBottom: '6px' }}>
              <Settings size={20} color="var(--toss-blue)" />
              <span>설정</span>
            </h2>
            <p className="body-desc" style={{ color: 'var(--text-secondary)' }}>
              보관 환경 구조 및 {ENABLE_FAMILY_SYNC ? '기기 동기화' : '알림 설정'}를 편리하게 관리합니다.
            </p>
          </div>

          {/* Menu List Container */}
          <div style={{ background: '#fff', border: '1px solid var(--border-medium)', borderRadius: '18px', overflow: 'hidden', boxShadow: '0 4px 12px rgba(0,0,0,0.01)', display: 'flex', flexDirection: 'column' }}>
            {/* 0. 30초 핵심 사용 가이드 */}
            <div 
              onClick={() => {
                triggerHaptic('tap');
                setOpenGuideIdx(0);
                setIsGuideSheetOpen(true);
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '14px 18px',
                cursor: 'pointer',
                borderBottom: '1px solid var(--border-light)',
                transition: 'background var(--transition-fast)'
              }}
              onMouseEnter={(e) => e.currentTarget.style.background = 'var(--bg-subtle)'}
              onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                <div style={{ width: '38px', height: '38px', borderRadius: '50%', background: '#eff6ff', color: 'var(--toss-blue)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <BookOpen size={19} />
                </div>
                <div>
                  <span style={{ fontSize: '16px', fontWeight: '700', color: 'var(--text-primary)', display: 'block' }}>사용 가이드</span>
                  <span style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '2px', display: 'block' }}>AI 1컷 다중 등록·꺼냄·공유 등 30초 핵심 정리</span>
                </div>
              </div>
              <ChevronRight size={16} color="var(--text-tertiary)" />
            </div>

            {/* 1. 보관위치 관리 */}
            <div 
              onClick={() => onChangeSubPage('manage')}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '14px 18px',
                cursor: 'pointer',
                borderBottom: '1px solid var(--border-light)',
                transition: 'background var(--transition-fast)'
              }}
              onMouseEnter={(e) => e.currentTarget.style.background = 'var(--bg-subtle)'}
              onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                <div style={{ width: '38px', height: '38px', borderRadius: '50%', background: 'var(--toss-blue-light)', color: 'var(--toss-blue)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <MapPin size={19} />
                </div>
                <div>
                  <span style={{ fontSize: '16px', fontWeight: '700', color: 'var(--text-primary)', display: 'block' }}>보관위치 관리</span>
                  <span style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '2px', display: 'block' }}>공간, 수납처, 칸/서랍 추가 및 일괄 삭제</span>
                </div>
              </div>
              <ChevronRight size={16} color="var(--text-tertiary)" />
            </div>

            {/* 1-1. 30일 스마트 휴지통 */}
            <div 
              onClick={() => {
                triggerHaptic('tap');
                onChangeSubPage('trash');
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '14px 18px',
                cursor: 'pointer',
                borderBottom: '1px solid var(--border-light)',
                transition: 'background var(--transition-fast)'
              }}
              onMouseEnter={(e) => e.currentTarget.style.background = 'var(--bg-subtle)'}
              onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                <div style={{ width: '38px', height: '38px', borderRadius: '50%', background: 'rgba(240, 68, 82, 0.1)', color: 'var(--danger-red)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <Trash2 size={19} />
                </div>
                <div>
                  <span style={{ fontSize: '16px', fontWeight: '700', color: 'var(--text-primary)', display: 'block' }}>휴지통</span>
                  <span style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '2px', display: 'block' }}>
                    삭제한 물건 30일간 보관 및 원클릭 복원
                  </span>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                {trashedItems.length > 0 && (
                  <span style={{
                    fontSize: '12px',
                    fontWeight: '700',
                    color: '#ffffff',
                    background: 'var(--danger-red)',
                    padding: '2px 8px',
                    borderRadius: '999px',
                  }}>
                    {trashedItems.length}
                  </span>
                )}
                <ChevronRight size={16} color="var(--text-tertiary)" />
              </div>
            </div>

            {/* 1-1-2. 내 데이터 백업 내보내기 (CSV / JSON) */}
            <div 
              onClick={() => {
                triggerHaptic('tap');
                setIsBackupSheetOpen(true);
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '14px 18px',
                cursor: 'pointer',
                borderBottom: '1px solid var(--border-light)',
                transition: 'background var(--transition-fast)'
              }}
              onMouseEnter={(e) => e.currentTarget.style.background = 'var(--bg-subtle)'}
              onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                <div style={{ width: '38px', height: '38px', borderRadius: '50%', background: '#f0fdf4', color: '#16a34a', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <Download size={19} />
                </div>
                <div>
                  <span style={{ fontSize: '16px', fontWeight: '700', color: 'var(--text-primary)', display: 'block' }}>데이터 백업 내보내기</span>
                  <span style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '2px', display: 'block' }}>
                    내 물건 목록을 엑셀(CSV)·원본(JSON)으로 저장
                  </span>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                {!canManageStructure && (
                  <span style={{
                    fontSize: '11px',
                    fontWeight: '700',
                    color: 'var(--text-tertiary)',
                    background: '#f1f5f9',
                    padding: '2px 7px',
                    borderRadius: '6px',
                  }}>
                    소유자 전용
                  </span>
                )}
                <ChevronRight size={16} color="var(--text-tertiary)" />
              </div>
            </div>

            {/* 1-2. 내 프로필 / 호칭 관리 */}
            <div 
              onClick={() => onChangeSubPage('profile')}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '14px 18px',
                cursor: 'pointer',
                borderBottom: '1px solid var(--border-light)',
                transition: 'background var(--transition-fast)'
              }}
              onMouseEnter={(e) => e.currentTarget.style.background = 'var(--bg-subtle)'}
              onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                <div style={{ width: '38px', height: '38px', borderRadius: '50%', background: 'rgba(139, 92, 246, 0.1)', color: 'rgb(139, 92, 246)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <User size={19} />
                </div>
                <div>
                  <span style={{ fontSize: '16px', fontWeight: '700', color: 'var(--text-primary)', display: 'block' }}>내 호칭 / 이름 변경</span>
                  <span style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '2px', display: 'block' }}>
                    보관소{ENABLE_FAMILY_SYNC ? ' 및 가족 공유' : ''} 호칭 관리 (현재: <strong style={{ color: 'var(--toss-blue)', fontWeight: '700' }}>{myNickname || '소유자'}</strong>)
                  </span>
                </div>
              </div>
              <ChevronRight size={16} color="var(--text-tertiary)" />
            </div>

            {/* 1-3. 보관소 복구 코드 · 기기 변경 */}
            <div 
              onClick={() => {
                triggerHaptic('tap');
                onChangeSubPage('recovery');
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '14px 18px',
                cursor: 'pointer',
                borderBottom: '1px solid var(--border-light)',
                transition: 'background var(--transition-fast)'
              }}
              onMouseEnter={(e) => e.currentTarget.style.background = 'var(--bg-subtle)'}
              onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                <div style={{ width: '38px', height: '38px', borderRadius: '50%', background: 'rgba(59, 130, 246, 0.1)', color: 'var(--toss-blue)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <KeyRound size={19} />
                </div>
                <div>
                  <span style={{ fontSize: '16px', fontWeight: '700', color: 'var(--text-primary)', display: 'block' }}>보관소 복구 코드 · 기기 변경</span>
                  <span style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '2px', display: 'block' }}>
                    기기 변경 대비 영구 복구 코드 확인 및 이전 데이터 불러오기
                  </span>
                </div>
              </div>
              <ChevronRight size={16} color="var(--text-tertiary)" />
            </div>

            {/* 2. 실시간 다기기 동기화 (가족 동기화 활성화 시에만 노출) */}
            {ENABLE_FAMILY_SYNC && (
              <div 
                onClick={() => onChangeSubPage('sync')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '14px 18px',
                  cursor: 'pointer',
                  borderBottom: '1px solid var(--border-light)',
                  transition: 'background var(--transition-fast)'
                }}
                onMouseEnter={(e) => e.currentTarget.style.background = 'var(--bg-subtle)'}
                onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                  <div style={{ width: '38px', height: '38px', borderRadius: '50%', background: 'rgba(49, 196, 141, 0.1)', color: 'rgb(49, 196, 141)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <Cloud size={19} />
                  </div>
                  <div>
                    <span style={{ fontSize: '16px', fontWeight: '700', color: 'var(--text-primary)', display: 'block' }}>가족 동기화</span>
                    <span style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '2px', display: 'block' }}>기기 동기화 및 가족 공유 연동 설정</span>
                  </div>
                </div>
                <ChevronRight size={16} color="var(--text-tertiary)" />
              </div>
            )}

            {/* 3. 유통기한 알림 설정 */}
            <div 
              onClick={() => onChangeSubPage('expiration')}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '14px 18px',
                cursor: 'pointer',
                borderBottom: '1px solid var(--border-light)',
                transition: 'background var(--transition-fast)'
              }}
              onMouseEnter={(e) => e.currentTarget.style.background = 'var(--bg-subtle)'}
              onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                <div style={{ width: '38px', height: '38px', borderRadius: '50%', background: 'rgba(245, 158, 11, 0.1)', color: 'rgb(245, 158, 11)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <Bell size={19} />
                </div>
                <div>
                  <span style={{ fontSize: '16px', fontWeight: '700', color: 'var(--text-primary)', display: 'block' }}>유통기한 알림 설정</span>
                  <span style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '2px', display: 'block' }}>유통기한 미리알림 기준일 설정</span>
                </div>
              </div>
              <ChevronRight size={16} color="var(--text-tertiary)" />
            </div>

            {/* 3-2. 앱 평가 및 리뷰 작성 */}
            <div 
              onClick={() => {
                triggerHaptic('tap');
                setIsReviewSheetOpen(true);
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '14px 18px',
                cursor: 'pointer',
                borderBottom: '1px solid var(--border-light)',
                transition: 'background var(--transition-fast)'
              }}
              onMouseEnter={(e) => e.currentTarget.style.background = 'var(--bg-subtle)'}
              onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                <div style={{ width: '38px', height: '38px', borderRadius: '50%', background: 'rgba(250, 204, 21, 0.15)', color: '#eab308', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <Star size={19} fill="#eab308" />
                </div>
                <div>
                  <span style={{ fontSize: '16px', fontWeight: '700', color: 'var(--text-primary)', display: 'block' }}>앱 평가 및 리뷰 남기기</span>
                  <span style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '2px', display: 'block' }}>
                    {localStorage.getItem('wii_user_rating') ? `내가 남긴 별점: ⭐ ${localStorage.getItem('wii_user_rating')}점` : '토스 스토어 별점 및 응원 리뷰 남기기'}
                  </span>
                </div>
              </div>
              <ChevronRight size={16} color="var(--text-tertiary)" />
            </div>

            {/* 4. 애플리케이션 초기화 */}
            <div 
              onClick={() => onChangeSubPage('reset')}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '14px 18px',
                cursor: 'pointer',
                transition: 'background var(--transition-fast)'
              }}
              onMouseEnter={(e) => e.currentTarget.style.background = 'var(--bg-subtle)'}
              onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                <div style={{ width: '38px', height: '38px', borderRadius: '50%', background: 'rgba(239, 68, 68, 0.1)', color: 'rgb(239, 68, 68)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <AlertTriangle size={19} />
                </div>
                <div>
                  <span style={{ fontSize: '16px', fontWeight: '700', color: 'var(--text-primary)', display: 'block' }}>애플리케이션 초기화</span>
                  <span style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '2px', display: 'block' }}>공장 초기화 및 앱 버전 정보</span>
                </div>
              </div>
              <ChevronRight size={16} color="var(--text-tertiary)" />
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          [1-0] 내 프로필 / 호칭 설정 페이지 (subPage === 'profile')
         ========================================================================= */}
      {subPage === 'profile' && (
        <div>
          {/* Sticky Header */}
          {renderStickyHeader('내 호칭 / 이름 변경')}


          <p className="body-desc" style={{ color: 'var(--text-secondary)', marginBottom: '20px' }}>
            보관소 및 가족 공유 동기화 기기에서 다른 구성원들에게 표시될 내 호칭(이름)을 설정합니다.
          </p>

          <div style={{ background: '#fff', border: '1px solid var(--border-medium)', borderRadius: '18px', padding: '20px', display: 'flex', flexDirection: 'column', gap: '20px', boxShadow: '0 4px 12px rgba(0,0,0,0.01)' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <span style={{ fontSize: '13px', fontWeight: '700', color: 'var(--text-tertiary)', letterSpacing: '0.5px' }}>현재 사용 중인 호칭</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '2px' }}>
                <strong style={{ fontSize: '22px', fontWeight: '800', color: 'var(--toss-blue)', letterSpacing: '0.5px' }}>
                  {myNickname || '소유자'}
                </strong>
                <span style={{ fontSize: '11px', color: 'var(--toss-blue)', background: 'var(--toss-blue-light)', padding: '3px 8px', borderRadius: '8px', fontWeight: '700' }}>
                  모든 보관소 동기화됨
                </span>
              </div>
            </div>

            <div style={{ borderTop: '1px dashed var(--border-subtle)', paddingTop: '18px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <span style={{ fontSize: '14px', fontWeight: '700', color: 'var(--text-primary)' }}>새 호칭 / 이름 입력</span>
              <div style={{ display: 'flex', gap: '8px' }}>
                <input
                  type="text"
                  value={myNicknameInput}
                  onChange={(e) => setMyNicknameInput(e.target.value)}
                  placeholder="예: 엄마, 아빠, 첫째, 홍길동"
                  className="input-text"
                  style={{ fontSize: '14px', minHeight: '46px', height: 'auto', fontWeight: '600' }}
                  onKeyDown={async (e) => {
                    if (e.key === 'Enter' && myNicknameInput.trim() && !isSyncing) {
                      try {
                        setIsSyncing(true);
                        await updateMyNickname(myNicknameInput);
                        alert('호칭이 저장되었습니다!');
                      } catch (err: any) {
                        alert('저장 실패: ' + err.message);
                      } finally {
                        setIsSyncing(false);
                      }
                    }
                  }}
                />
                <button
                  onClick={async () => {
                    try {
                      setIsSyncing(true);
                      await updateMyNickname(myNicknameInput);
                      alert('호칭이 저장되었습니다!');
                    } catch (err: any) {
                      alert('저장 실패: ' + err.message);
                    } finally {
                      setIsSyncing(false);
                    }
                  }}
                  disabled={isSyncing || !myNicknameInput.trim()}
                  className="btn-primary"
                  style={{ width: '80px', minHeight: '46px', height: 'auto', margin: 0, flexShrink: 0, fontSize: '14px' }}
                >
                  저장
                </button>
              </div>
              <span style={{ fontSize: '12.5px', color: 'var(--text-tertiary)', marginTop: '2px', lineHeight: '1.4' }}>
                * 변경된 호칭은 내 개인 보관소 및 참여 중인 모든 가족 보관소의 멤버 목록에 즉시 일괄 반영됩니다.
              </span>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          [1-0-0] 30일 스마트 휴지통 페이지 (subPage === 'trash')
         ========================================================================= */}
      {subPage === 'trash' && (
        <div className="page-transition">
          {renderStickyHeader('휴지통', '삭제된 물건은 30일간 안전하게 보관돼요')}

          {/* 상단 안내 및 전체 비우기 바 */}
          <div style={{
            background: '#fff',
            border: '1px solid var(--border-medium)',
            borderRadius: '16px',
            padding: '13px 16px',
            marginBottom: '12px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
          }}>
            <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)', lineHeight: '1.45' }}>
              보관 기간(30일)이 지나면 사진과 함께 자동으로 영구 삭제됩니다.
              {!canManageStructure && (
                <div style={{ fontSize: '11.5px', color: 'var(--text-tertiary)', marginTop: '3px' }}>
                  * 영구 삭제 및 전체 비우기는 보관소 소유자만 할 수 있어요.
                </div>
              )}
            </div>
            {canManageStructure && trashedItems.length > 0 && (
              <button
                type="button"
                disabled={isEmptyingTrash || Boolean(trashActionId)}
                onClick={async () => {
                  triggerHaptic('tap');
                  const ok = await showCustomConfirm(
                    `휴지통의 물건 ${trashedItems.length}개를 모두 영구 삭제할까요?\n영구 삭제 후에는 복원할 수 없어요.`,
                    {
                      title: '휴지통 비우기',
                      confirmText: '모두 영구 삭제',
                      cancelText: '취소',
                      isDanger: true,
                    }
                  );
                  if (!ok) return;
                  try {
                    setIsEmptyingTrash(true);
                    await emptyTrash();
                    triggerHaptic('success');
                    showToast('🗑️ 휴지통을 모두 비웠어요.', 2500, 'success');
                  } catch (err: any) {
                    showToast('휴지통 비우기 실패: ' + (err?.message || ''), 2800, 'error');
                  } finally {
                    setIsEmptyingTrash(false);
                  }
                }}
                style={{
                  flexShrink: 0,
                  padding: '6px 11px',
                  borderRadius: '10px',
                  border: '1px solid rgba(240, 68, 82, 0.3)',
                  background: 'rgba(240, 68, 82, 0.08)',
                  color: 'var(--danger-red)',
                  fontSize: '12px',
                  fontWeight: '700',
                  cursor: (isEmptyingTrash || Boolean(trashActionId)) ? 'not-allowed' : 'pointer',
                  opacity: (isEmptyingTrash || Boolean(trashActionId)) ? 0.6 : 1,
                  whiteSpace: 'nowrap',
                }}
              >
                {isEmptyingTrash ? '비우는 중...' : '전체 비우기'}
              </button>
            )}
          </div>

          {trashedItems.length === 0 ? (
            <div style={{
              background: '#fff',
              border: '1px solid var(--border-medium)',
              borderRadius: '18px',
              padding: '44px 20px',
              textAlign: 'center',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '10px',
            }}>
              <div style={{
                width: '48px',
                height: '48px',
                borderRadius: '50%',
                background: 'var(--bg-subtle)',
                color: 'var(--text-tertiary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}>
                <Trash2 size={22} />
              </div>
              <div style={{ fontSize: '15.5px', fontWeight: '700', color: 'var(--text-primary)' }}>
                휴지통이 비어 있어요
              </div>
              <div style={{ fontSize: '13px', color: 'var(--text-tertiary)', lineHeight: '1.5' }}>
                실수로 물건을 삭제하더라도 여기에서<br />30일 이내에 언제든 원클릭으로 복원할 수 있어요.
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {trashedItems.map((item) => {
                const sec = sections.find(se => se.id === item.section_id);
                const st = sec ? storages.find(s => s.id === sec.storage_id) : undefined;
                const sp = st ? spaces.find(p => p.id === st.space_id) : undefined;
                const locationPath = [sp?.name, st?.name, sec?.name].filter(Boolean).join(' > ');
                const deletedMs = item.deleted_at ? new Date(item.deleted_at).getTime() : Date.now();
                const elapsedDays = Math.max(0, Math.floor((Date.now() - deletedMs) / (24 * 60 * 60 * 1000)));
                const remainingDays = Math.max(1, 30 - elapsedDays);
                const isBusy = trashActionId === item.id || isEmptyingTrash;

                return (
                  <div
                    key={item.id}
                    style={{
                      background: '#fff',
                      border: '1px solid var(--border-medium)',
                      borderRadius: '15px',
                      padding: '12px 14px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '10px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: 1 }}>
                      {item.image_url ? (
                        <img
                          src={item.image_url}
                          alt={item.name}
                          style={{
                            width: '44px',
                            height: '44px',
                            borderRadius: '10px',
                            objectFit: 'cover',
                            flexShrink: 0,
                            background: '#f3f4f6',
                          }}
                        />
                      ) : (
                        <div style={{
                          width: '44px',
                          height: '44px',
                          borderRadius: '10px',
                          background: 'var(--bg-subtle)',
                          color: 'var(--text-tertiary)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                          fontSize: '18px',
                        }}>
                          📦
                        </div>
                      )}

                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <span style={{
                            fontSize: '14.5px',
                            fontWeight: '700',
                            color: 'var(--text-primary)',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}>
                            {item.name}
                          </span>
                          <span style={{
                            fontSize: '11px',
                            fontWeight: '700',
                            padding: '1px 6px',
                            borderRadius: '6px',
                            flexShrink: 0,
                            background: remainingDays <= 3 ? 'rgba(240, 68, 82, 0.12)' : '#f3f4f6',
                            color: remainingDays <= 3 ? 'var(--danger-red)' : '#4b5563',
                          }}>
                            D-{remainingDays}
                          </span>
                        </div>
                        <div style={{
                          fontSize: '12px',
                          color: locationPath ? 'var(--text-tertiary)' : '#b45309',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                          marginTop: '2px',
                        }}>
                          {locationPath || '기존 위치 삭제됨 (복원 시 기본 위치로 이동)'}
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                      {canEditItems && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={async () => {
                            triggerHaptic('tap');
                            try {
                              setTrashActionId(item.id);
                              const { relocated } = await restoreItem(item.id);
                              triggerHaptic('success');
                              showToast(
                                relocated
                                  ? `✅ "${item.name}"을(를) 기본 보관 위치로 복원했어요.`
                                  : `✅ "${item.name}"을(를) 원래 위치로 복원했어요!`,
                                2800,
                                'success'
                              );
                            } catch (err: any) {
                              showToast('복원 실패: ' + (err?.message || ''), 2800, 'error');
                            } finally {
                              setTrashActionId(null);
                            }
                          }}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            padding: '7px 10px',
                            borderRadius: '10px',
                            border: 'none',
                            background: 'var(--toss-blue)',
                            color: '#fff',
                            fontSize: '12px',
                            fontWeight: '700',
                            cursor: isBusy ? 'not-allowed' : 'pointer',
                            opacity: isBusy ? 0.6 : 1,
                            whiteSpace: 'nowrap',
                          }}
                        >
                          <RotateCcw size={13} />
                          <span>복원</span>
                        </button>
                      )}

                      {canManageStructure && (
                        <button
                          type="button"
                          disabled={isBusy}
                          title="영구 삭제"
                          onClick={async () => {
                            triggerHaptic('tap');
                            const ok = await showCustomConfirm(
                              `"${item.name}"을(를) 영구 삭제할까요?\n영구 삭제 후에는 복원할 수 없어요.`,
                              {
                                title: '물건 영구 삭제',
                                confirmText: '영구 삭제',
                                cancelText: '취소',
                                isDanger: true,
                              }
                            );
                            if (!ok) return;
                            try {
                              setTrashActionId(item.id);
                              await permanentlyDeleteItem(item.id);
                              triggerHaptic('success');
                              showToast(`🗑️ "${item.name}"을(를) 영구 삭제했어요.`, 2400, 'info');
                            } catch (err: any) {
                              showToast('영구 삭제 실패: ' + (err?.message || ''), 2800, 'error');
                            } finally {
                              setTrashActionId(null);
                            }
                          }}
                          style={{
                            width: '32px',
                            height: '32px',
                            borderRadius: '10px',
                            border: '1px solid var(--border-medium)',
                            background: '#fff',
                            color: 'var(--danger-red)',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: isBusy ? 'not-allowed' : 'pointer',
                            opacity: isBusy ? 0.6 : 1,
                          }}
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* =========================================================================
          [1-0-1] 보관소 복구 코드 및 기기 변경 페이지 (subPage === 'recovery')
         ========================================================================= */}
      {subPage === 'recovery' && (
        <div className="page-transition">
          {/* Sticky Header */}
          {renderStickyHeader('보관소 복구 · 기기 변경', '스마트폰 교체나 앱 재설치 시 데이터 복원')}


          {/* 1. 내 보관소 고유 복구 코드 (마스터 키) */}
          <div style={{ background: '#fff', border: '1px solid var(--border-medium)', borderRadius: '16px', padding: '16px 18px', marginBottom: '12px', boxShadow: '0 2px 8px rgba(0,0,0,0.02)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
              <div style={{ width: '28px', height: '28px', borderRadius: '50%', background: 'rgba(59, 130, 246, 0.1)', color: 'var(--toss-blue)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <KeyRound size={16} />
              </div>
              <h3 style={{ fontSize: '16px', fontWeight: '700', margin: 0, color: 'var(--text-primary)' }}>
                보관소 복구 마스터 키 (비공개 🔒)
              </h3>
            </div>
            <p style={{ fontSize: '13.5px', color: 'var(--text-secondary)', margin: '0 0 10px 0', lineHeight: '1.4' }}>
              새 폰으로 교체하거나 캐시를 정리해도 이 마스터 코드로 보관소를 즉시 복원합니다.
            </p>

            <div style={{
              background: '#fef3c7',
              border: '1px solid #fde68a',
              borderRadius: '8px',
              padding: '9px 12px',
              marginBottom: '12px',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              fontSize: '12px',
              color: '#92400e',
              lineHeight: '1.4'
            }}>
              <span>🔒 <strong>나만 아는 비밀 마스터 키:</strong> 소유자 본인만 안전하게 보관하세요. (가족 초대는 '가족 동기화'에서 1회용 초대 코드를 발급하세요)</span>
            </div>

            <div style={{
              background: 'var(--bg-subtle)',
              border: '1.5px dashed var(--toss-blue)',
              borderRadius: '12px',
              padding: '10px 14px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px'
            }}>
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                <span style={{ fontSize: '11px', fontWeight: '700', color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                  MASTER RECOVERY KEY
                </span>
                <span style={{ fontSize: '19px', fontWeight: '800', color: 'var(--toss-blue)', fontFamily: 'monospace', letterSpacing: '0.8px', marginTop: '2px' }}>
                  {myRecoveryCode ? myRecoveryCode.toUpperCase() : '생성 중...'}
                </span>
              </div>
              <button
                onClick={handleCopyCode}
                disabled={!myRecoveryCode}
                style={{
                  background: copiedCode ? '#10b981' : 'var(--toss-blue)',
                  color: '#fff',
                  border: 'none',
                  borderRadius: '9px',
                  padding: '8px 14px',
                  fontSize: '13.5px',
                  fontWeight: '600',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  transition: 'all 0.2s',
                  flexShrink: 0
                }}
              >
                {copiedCode ? <Check size={15} /> : <Copy size={15} />}
                <span>{copiedCode ? '복사됨' : '코드 복사'}</span>
              </button>
            </div>

            <div style={{
              marginTop: '8px',
              background: 'rgba(59, 130, 246, 0.05)',
              borderRadius: '9px',
              padding: '8px 12px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px'
            }}>
              <span style={{ fontSize: '13px' }}>💡</span>
              <span style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: '1.4' }}>
                이 코드를 메모장 등에 미리 저장해 두시면 분실 걱정 없이 안전합니다.
              </span>
            </div>
          </div>

          {/* 2. 이전 보관소 불러오기 (데이터 복원) */}
          <div style={{ background: '#fff', border: '1px solid var(--border-medium)', borderRadius: '16px', padding: '16px 18px', marginBottom: '12px', boxShadow: '0 2px 8px rgba(0,0,0,0.02)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
              <div style={{ width: '28px', height: '28px', borderRadius: '50%', background: 'rgba(16, 185, 129, 0.1)', color: '#10b981', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <ShieldCheck size={16} />
              </div>
              <h3 style={{ fontSize: '16px', fontWeight: '700', margin: 0, color: 'var(--text-primary)' }}>
                이전 보관소 불러오기 (데이터 복원)
              </h3>
            </div>
            <p style={{ fontSize: '13.5px', color: 'var(--text-secondary)', margin: '0 0 10px 0', lineHeight: '1.4' }}>
              이전에 사용하던 스마트폰의 복구 코드를 입력하여 보관소를 즉시 복원합니다.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <input
                type="text"
                value={recoveryInput}
                onChange={(e) => {
                  const val = e.target.value;
                  const wiiMatch = val.match(/wii-[a-z0-9]+/i);
                  const digitMatch = val.match(/\b\d{6}\b/);
                  if (wiiMatch) {
                    setRecoveryInput(wiiMatch[0].toLowerCase());
                  } else if (digitMatch) {
                    setRecoveryInput(digitMatch[0]);
                  } else {
                    setRecoveryInput(val);
                  }
                }}
                placeholder="예: wii-abc123 또는 abc123"
                disabled={isRestoring}
                className="input-text"
                style={{ fontSize: '14.5px', fontWeight: '600', padding: '10px 14px', minHeight: '44px', height: '44px', borderRadius: '10px' }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && recoveryInput.trim() && !isRestoring) {
                    handleRestore();
                  }
                }}
              />
              <input
                type="text"
                value={recoveryNicknameInput}
                onChange={(e) => setRecoveryNicknameInput(e.target.value)}
                placeholder="복구 후 사용할 내 호칭 (선택 · 예: Ed.Kim)"
                disabled={isRestoring}
                className="input-text"
                style={{ fontSize: '14px', fontWeight: '500', padding: '10px 14px', minHeight: '42px', height: '42px', borderRadius: '10px' }}
              />
              <button
                onClick={handleRestore}
                disabled={!recoveryInput.trim() || isRestoring}
                className="btn-primary"
                style={{
                  minHeight: '44px',
                  height: '44px',
                  margin: 0,
                  fontSize: '14.5px',
                  fontWeight: '700',
                  opacity: (!recoveryInput.trim() || isRestoring) ? 0.6 : 1,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  borderRadius: '10px'
                }}
              >
                {isRestoring ? <Loader2 className="animate-spin" size={16} /> : null}
                <span>{isRestoring ? '보관소 불러오는 중...' : '보관소 데이터 불러오기'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          [1-1] 실시간 다기기 동기화 페이지 (subPage === 'sync')
         ========================================================================= */}
      {ENABLE_FAMILY_SYNC && subPage === 'sync' && (
        <div style={{ paddingBottom: '36px' }}>
          {/* Sticky Header */}
          {renderStickyHeader('가족 동기화')}

          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginTop: '4px' }}>
            {/* 가족 공유 활성화 여부 스위치 섹션 */}
            {/* 3안 적용: 100% 무제한 무료 가족 공유 안내 카드 */}
            <div style={{ background: '#fff', border: '1px solid var(--border-medium)', borderRadius: '18px', padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: '16px', boxShadow: '0 4px 12px rgba(0,0,0,0.01)' }}>
              <div style={{
                background: 'rgba(49, 130, 246, 0.05)',
                border: '1px solid rgba(49, 130, 246, 0.12)',
                padding: '14px 16px',
                borderRadius: '14px',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px'
              }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', width: '100%' }}>
                  <span style={{ fontSize: '20px', flexShrink: 0, marginTop: '2px' }}>👨‍👩‍👧‍👦</span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: '14.5px', fontWeight: '700', color: 'var(--toss-blue)' }}>
                      실시간 가족 공유 (100% 무료 지원)
                    </div>
                    <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)', marginTop: '2px', lineHeight: '1.5' }}>
                      초대 코드를 공유하여 온 가족이 함께 보관소를 실시간으로 관리하세요!{' '}
                      <button
                        onClick={() => setShowSyncGuide(prev => !prev)}
                        style={{
                          border: 'none',
                          background: 'none',
                          color: 'var(--toss-blue)',
                          fontSize: '12.5px',
                          fontWeight: '700',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '2px',
                          padding: 0,
                          marginLeft: '4px',
                          verticalAlign: 'baseline'
                        }}
                      >
                        {showSyncGuide ? '접기' : '자세히 보기'}
                        <ChevronDown 
                          size={13} 
                          style={{ 
                            transform: showSyncGuide ? 'rotate(180deg)' : 'none', 
                            transition: 'transform 0.2s' 
                          }} 
                        />
                      </button>
                    </div>
                  </div>
                </div>

                {showSyncGuide && (
                  <div style={{
                    borderTop: '1px dashed rgba(49, 130, 246, 0.2)',
                    paddingTop: '12px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '12px',
                    fontSize: '12.5px',
                    lineHeight: '1.6'
                  }}>
                    {/* 1. 가족 초대 및 공유 절차 */}
                    <div>
                      <div style={{ fontWeight: '700', color: 'var(--toss-blue)', marginBottom: '4px' }}>
                        1️⃣ 가족 초대 및 공유 절차
                      </div>
                      <ul style={{ margin: 0, paddingLeft: '16px', color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                        <li><strong>보관소 소유자 (초대자)</strong>: 아래 <em>'내 보관소 공유 코드'</em>의 <strong>[복사]</strong> 또는 <strong>[공유]</strong> 버튼을 눌러 가족에게 코드를 보냅니다.</li>
                        <li><strong>초대받은 가족</strong>: <em>'새로운 공유 보관소 참여하기'</em> 입력창에 코드를 입력 후 <strong>[참여 신청하기]</strong>를 누릅니다.</li>
                        <li><strong>승인 완료</strong>: 소유자가 <em>'보관소 공유 신청'</em> 목록에서 <strong>[승인]</strong> 버튼을 누르면 실시간 동기화가 활성화됩니다.</li>
                      </ul>
                    </div>

                    {/* 2. 보관소 전환 및 개인 물건 관리 */}
                    <div>
                      <div style={{ fontWeight: '700', color: 'var(--toss-blue)', marginBottom: '4px' }}>
                        2️⃣ 보관소 전환 및 개인 물건 관리
                      </div>
                      <ul style={{ margin: 0, paddingLeft: '16px', color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                        <li><strong>보관소 전환</strong>: <em>'보관소 목록'</em>에서 언제든 내 보관소와 가족이 공유한 보관소를 자유롭게 선택하여 교체할 수 있습니다.</li>
                        <li><strong>🔒 개인 물건 숨기기</strong>: 내 보관소에 물건 등록 시 <em>'개인 물건 (가족 공유 시 숨기기)'</em> 옵션을 체크하면 나에게만 보이고 가족 멤버에게는 숨겨집니다.</li>
                        <li><strong>멤버 관리</strong>: 소유자는 참여 멤버 목록에서 현재 보관소를 이용 중인 멤버를 확인하고 관리(내보내기)할 수 있습니다.</li>
                      </ul>
                    </div>
                  </div>
                )}
              </div>

              <div style={{ borderTop: '1px dashed var(--border-subtle)', paddingTop: '8px' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
                    {/* 2. 워크스페이스 목록 & 전환기 */}
                    <div>
                      <span style={{ display: 'block', fontSize: '14px', fontWeight: '700', color: 'var(--text-primary)', marginBottom: '10px' }}>
                        보관소 목록 (사용 보관소 전환)
                      </span>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        {myGroups.map((g) => {
                          const isCurrent = activeGroup?.id === g.id;
                          const isOwner = Boolean(user && (g.owner_id === user.id || g.my_role === 'owner'));
                          const storageTitle = isOwner 
                            ? '내 개인 보관소' 
                            : (g.owner_name && g.owner_name !== '소유자' 
                                ? (g.owner_name.endsWith('님') ? `${g.owner_name}의 보관소` : `${g.owner_name}님의 보관소`) 
                                : '가족 공유 보관소');
                          return (
                            <div 
                              key={g.id}
                              style={{ 
                                display: 'flex', 
                                justifyContent: 'space-between', 
                                alignItems: 'center', 
                                background: isCurrent ? 'rgba(49, 130, 246, 0.04)' : '#fff', 
                                border: isCurrent ? '1.5px solid var(--toss-blue)' : '1px solid var(--border-medium)', 
                                padding: '14px 16px', 
                                borderRadius: '14px',
                                transition: 'all var(--transition-fast)'
                              }}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <span style={{ fontSize: '15px', fontWeight: '700', color: 'var(--text-primary)' }}>
                                  {storageTitle}
                                </span>
                              </div>

                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                {isCurrent ? (
                                  <span style={{ 
                                    fontSize: '14px', 
                                    fontWeight: '700', 
                                    color: 'var(--toss-blue)', 
                                    background: 'var(--toss-blue-light)', 
                                    padding: '6px 12px', 
                                    borderRadius: '12px',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '4px'
                                  }}>
                                    <CheckCircle2 size={14} /> 사용 중
                                  </span>
                                ) : (
                                  <button
                                    onClick={async () => {
                                      try {
                                        await switchActiveGroup(g.id, g);
                                        forceReload(true);
                                      } catch (err: any) {
                                        alert(err.message);
                                      }
                                    }}
                                    style={{ border: '1px solid var(--border-medium)', background: '#fff', color: 'var(--text-secondary)', padding: '6px 12px', borderRadius: '12px', fontSize: '14px', fontWeight: '700', cursor: 'pointer', transition: 'background var(--transition-fast)' }}
                                    onMouseEnter={(e) => e.currentTarget.style.background = 'var(--bg-subtle)'}
                                    onMouseLeave={(e) => e.currentTarget.style.background = '#fff'}
                                  >
                                    전환
                                  </button>
                                )}

                                {!isOwner && (
                                  <button
                                    onClick={async () => {
                                      const confirmed = await showCustomConfirm(
                                        `"${storageTitle}"(코드: ${g.code})에서 퇴장하시겠습니까?\n\n※ 퇴장하시면 내 개인 보관소로 복귀하며, 언제든 공유 코드를 통해 다시 참가하실 수 있습니다.`,
                                        {
                                          title: '보관소 퇴장 확인',
                                          confirmText: '퇴장하기',
                                          cancelText: '취소',
                                          isDanger: true,
                                        }
                                      );
                                      if (!confirmed) return;

                                      try {
                                        setIsSyncing(true);
                                        await leaveGroup(g.id);
                                        await showCustomAlert(
                                          '보관소 퇴장이 완료되었습니다.\n내 개인 보관소로 복귀합니다.',
                                          { title: '퇴장 완료' }
                                        );
                                        forceReload(true);
                                      } catch (err: any) {
                                        showToast('퇴장에 실패했습니다: ' + err.message, 3000, 'warning');
                                      } finally {
                                        setIsSyncing(false);
                                      }
                                    }}
                                    style={{ border: 'none', background: 'none', color: 'var(--text-tertiary)', padding: '6px', cursor: 'pointer', display: 'flex', transition: 'color var(--transition-fast)' }}
                                    onMouseEnter={(e) => e.currentTarget.style.color = 'var(--accent-red)'}
                                    onMouseLeave={(e) => e.currentTarget.style.color = 'var(--text-tertiary)'}
                                    title="보관소 나가기"
                                  >
                                    <Trash2 size={16} />
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* 2-1. 내 보관소 참여 멤버 관리 (내 개인 보관소가 다른 멤버로부터 공유된 경우만 표시) */}
                    {(() => {
                      if (!myOwnGroup) return null;

                      const ownerMembers = (ownerGroupMembers || []).filter(m => m.role === 'owner' || m.user_id === myOwnGroup.owner_id);
                      const familyMembers = (ownerGroupMembers || []).filter(m => m.role !== 'owner' && m.user_id !== myOwnGroup.owner_id);
                      
                      // 내 개인보관소가 다른 멤버로 부터 공유가 될 경우만 표시
                      if (familyMembers.length === 0) return null;

                      const activeOwner = ownerMembers.find(m => user && m.user_id === user.id) || ownerMembers[0];
                      const displayedMembers = activeOwner ? [activeOwner, ...familyMembers] : familyMembers;

                      return (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <span style={{ fontSize: '14px', fontWeight: '700', color: 'var(--text-primary)' }}>
                              내 보관소 참여 멤버 ({displayedMembers.length}명)
                            </span>
                            <button
                              onClick={() => setShowOwnerPermissionHelp(prev => !prev)}
                              style={{
                                border: 'none',
                                background: showOwnerPermissionHelp ? 'rgba(49, 130, 246, 0.12)' : '#f1f3f5',
                                color: showOwnerPermissionHelp ? 'var(--toss-blue)' : 'var(--text-tertiary)',
                                width: '18px',
                                height: '18px',
                                borderRadius: '50%',
                                fontSize: '11px',
                                fontWeight: '700',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                cursor: 'pointer',
                                padding: 0,
                                transition: 'all var(--transition-fast)'
                              }}
                              title="소유자 권한 안내"
                            >
                              ?
                            </button>
                          </div>
                          {showOwnerPermissionHelp && (
                            <div 
                              ref={ownerHelpRef}
                              style={{
                                background: 'rgba(49, 130, 246, 0.06)',
                                border: '1px solid rgba(49, 130, 246, 0.15)',
                                padding: '8px 12px',
                                borderRadius: '10px',
                                fontSize: '11.5px',
                                fontWeight: '600',
                                color: 'var(--toss-blue)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: '6px'
                              }}
                            >
                              <span>💡 소유자 권한: 멤버 권한 변경 및 내보내기 가능</span>
                            </div>
                          )}
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                            {displayedMembers.map((member) => {
                              const isMe = user && member.user_id === user.id;
                              const isOwnerRole = member.role === 'owner' || (myOwnGroup && member.user_id === myOwnGroup.owner_id);
                              const isViewerRole = !isOwnerRole && member.role === 'viewer';
                              const canKick = !isMe && !isOwnerRole;

                              return (
                                <div
                                  key={member.id || member.user_id}
                                  style={{
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: canKick ? '8px' : '0px',
                                    background: '#fff',
                                    border: '1px solid var(--border-medium)',
                                    padding: '12px 14px',
                                    borderRadius: '14px'
                                  }}
                                >
                                  {/* 상단: 이름 + 현재 권한 배지 | [권한 설정] [내보내기] */}
                                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', minWidth: 0 }}>
                                      <span style={{ fontSize: '14.5px', fontWeight: '700', color: 'var(--text-primary)' }}>
                                        {member.user_name || '이름 없음'}
                                      </span>
                                      {isMe && (
                                        <span style={{ fontSize: '11px', color: 'var(--toss-blue)', fontWeight: '600', background: 'rgba(49, 130, 246, 0.08)', padding: '1px 6px', borderRadius: '6px' }}>
                                          나
                                        </span>
                                      )}
                                      <span style={{
                                        fontSize: '10.5px',
                                        fontWeight: '700',
                                        padding: '2px 7px',
                                        borderRadius: '6px',
                                        background: isOwnerRole
                                          ? 'rgba(49, 130, 246, 0.1)'
                                          : isViewerRole
                                            ? '#f3f4f6'
                                            : 'rgba(16, 185, 129, 0.12)',
                                        color: isOwnerRole
                                          ? 'var(--toss-blue)'
                                          : isViewerRole
                                            ? '#4b5563'
                                            : '#047857'
                                      }}>
                                        {isOwnerRole ? '👑 소유자' : isViewerRole ? '👀 보기 전용' : '✏️ 공동 편집'}
                                      </span>
                                    </div>

                                    {canKick && (
                                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                                        <button
                                          type="button"
                                          disabled={isSyncing}
                                          onClick={() => {
                                            triggerHaptic('tap');
                                            setRoleEditTarget(member);
                                          }}
                                          style={{
                                            padding: '6px 10px',
                                            borderRadius: '10px',
                                            border: '1px solid rgba(49, 130, 246, 0.22)',
                                            background: 'rgba(49, 130, 246, 0.07)',
                                            color: 'var(--toss-blue)',
                                            fontSize: '12px',
                                            fontWeight: '700',
                                            cursor: isSyncing ? 'not-allowed' : 'pointer',
                                            whiteSpace: 'nowrap',
                                          }}
                                          title="멤버 권한 설정"
                                        >
                                          권한 설정
                                        </button>
                                        <button
                                          type="button"
                                          onClick={async () => {
                                            const memberName = member.user_name || '해당 멤버';
                                            const confirmed = await showCustomConfirm(
                                              `"${memberName}" 님을 내 보관소에서 내보내시겠습니까?\n\n※ 내보낸 멤버는 내 보관소의 실시간 동기화 권한이 즉시 해제되며 개인 보관소로 복귀합니다.`,
                                              {
                                                title: '멤버 내보내기',
                                                confirmText: '내보내기',
                                                cancelText: '취소',
                                                isDanger: true,
                                              }
                                            );
                                            if (!confirmed) return;

                                            try {
                                              setIsSyncing(true);
                                              await removeMember(myOwnGroup.id, member.user_id || member.id);
                                              showToast(`"${memberName}" 님이 내 보관소에서 내보내졌습니다.`, 3000, 'info');
                                              const updated = await dbService.groups.listMembers(myOwnGroup.id);
                                              setOwnerGroupMembers(updated);
                                            } catch (err: any) {
                                              console.error('[Member] Failed to remove member:', err);
                                              showToast('멤버 내보내기에 실패했어요. 잠시 후 다시 시도해 주세요.', 2800, 'warning');
                                            } finally {
                                              setIsSyncing(false);
                                            }
                                          }}
                                          disabled={isSyncing}
                                          style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '4px',
                                            border: '1px solid #ffd1d1',
                                            background: '#fff2f2',
                                            color: 'var(--accent-red)',
                                            padding: '6px 10px',
                                            borderRadius: '10px',
                                            fontSize: '12px',
                                            fontWeight: '700',
                                            cursor: isSyncing ? 'not-allowed' : 'pointer',
                                            transition: 'all var(--transition-fast)',
                                            whiteSpace: 'nowrap',
                                          }}
                                          title="멤버 내보내기"
                                        >
                                          <UserX size={13} /> 내보내기
                                        </button>
                                      </div>
                                    )}
                                  </div>

                                  {/* 하단: 현재 권한 범위 1줄 설명 */}
                                  {canKick && (
                                    <div style={{
                                      fontSize: '11.5px',
                                      color: 'var(--text-tertiary)',
                                      lineHeight: '1.4',
                                      paddingTop: '6px',
                                      borderTop: '1px dashed var(--border-light)',
                                    }}>
                                      {isViewerRole
                                        ? '• 물건 조회·검색만 가능해요 (등록·수정·삭제 불가)'
                                        : '• 물건 등록·수정·삭제 가능 (위치 삭제·영구 비우기는 소유자만)'}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })()}

                    {/* 2-2. 받은 공유 신청 (소유자 승인) */}
                    {incomingRequests.length > 0 && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        <span style={{ display: 'block', fontSize: '14px', fontWeight: '700', color: 'var(--text-primary)' }}>
                          보관소 공유 신청 (승인 대기)
                        </span>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                          {incomingRequests.map((req) => {
                            return (
                              <div
                                key={req.id}
                                style={{
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  alignItems: 'center',
                                  background: '#fff',
                                  border: '1px solid var(--border-medium)',
                                  padding: '14px 16px',
                                  borderRadius: '14px',
                                  boxShadow: '0 2px 8px rgba(0,0,0,0.02)'
                                }}
                              >
                                <div>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                    <span style={{ fontSize: '15px', fontWeight: '700', color: 'var(--text-primary)' }}>
                                      {req.requester_name}
                                    </span>
                                    <span style={{
                                      fontSize: '10px',
                                      fontWeight: '700',
                                      padding: '1px 5px',
                                      borderRadius: '6px',
                                      background: 'rgba(49, 130, 246, 0.08)',
                                      color: 'var(--toss-blue)'
                                    }}>
                                      공유 신청
                                    </span>
                                  </div>
                                </div>
                                <div style={{ display: 'flex', gap: '8px' }}>
                                  <button
                                    onClick={async () => {
                                      try {
                                        setIsSyncing(true);
                                        await approveRequest(req.id);
                                        if (myOwnGroup?.id) {
                                          const freshMembers = await dbService.groups.listMembers(myOwnGroup.id);
                                          setOwnerGroupMembers(freshMembers);
                                        }
                                        showToast(`"${req.requester_name}" 님의 공유 신청을 승인했습니다.`, 3000, 'success');
                                      } catch (err: any) {
                                        alert('승인 실패: ' + err.message);
                                      } finally {
                                        setIsSyncing(false);
                                      }
                                    }}
                                    disabled={isSyncing}
                                    style={{
                                      border: 'none',
                                      background: 'var(--toss-blue)',
                                      color: '#fff',
                                      padding: '8px 14px',
                                      borderRadius: '12px',
                                      fontSize: '14px',
                                      fontWeight: '700',
                                      cursor: 'pointer'
                                    }}
                                  >
                                    승인
                                  </button>
                                  <button
                                    onClick={async () => {
                                      const requesterName = req.requester_name || '신청자';
                                      const confirmed = await showCustomConfirm(
                                        `"${requesterName}" 님의 공유 신청을 거절하시겠습니까?`,
                                        {
                                          title: '공유 신청 거절',
                                          confirmText: '거절',
                                          cancelText: '취소',
                                          isDanger: true,
                                        }
                                      );
                                      if (!confirmed) return;

                                      try {
                                        setIsSyncing(true);
                                        await rejectRequest(req.id);
                                        showToast('공유 신청을 거절했습니다.', 2500, 'info');
                                      } catch (err: any) {
                                        showToast('거절 실패: ' + err.message, 3000, 'warning');
                                      } finally {
                                        setIsSyncing(false);
                                      }
                                    }}
                                    disabled={isSyncing}
                                    style={{
                                      border: '1px solid var(--border-medium)',
                                      background: '#fff',
                                      color: 'var(--text-secondary)',
                                      padding: '8px 14px',
                                      borderRadius: '12px',
                                      fontSize: '14px',
                                      fontWeight: '700',
                                      cursor: 'pointer'
                                    }}
                                  >
                                    거절
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* 2-3. 내가 신청한 보관소 (승인 대기 중) */}
                    {myRequests.filter(r => r.status === 'pending').length > 0 && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        <span style={{ display: 'block', fontSize: '14px', fontWeight: '700', color: 'var(--text-primary)' }}>
                          내가 신청한 보관소 (승인 대기 중)
                        </span>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                          {myRequests.filter(r => r.status === 'pending').map((req) => (
                            <div
                              key={req.id}
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                background: '#f8f9fa',
                                border: '1px solid var(--border-medium)',
                                padding: '14px 16px',
                                borderRadius: '14px'
                              }}
                            >
                              <div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                  <span style={{ fontSize: '15px', fontWeight: '700', color: 'var(--text-primary)' }}>
                                    승인 대기 중
                                  </span>
                                  <span style={{
                                    fontSize: '10px',
                                    fontWeight: '700',
                                    padding: '1px 5px',
                                    borderRadius: '6px',
                                    background: '#fff3cd',
                                    color: '#856404'
                                  }}>
                                    대기중
                                  </span>
                                </div>
                                <span style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '2px', display: 'block' }}>
                                  신청한 호칭: <strong style={{ color: 'var(--text-primary)' }}>{req.requester_name}</strong>
                                </span>
                              </div>
                              <button
                                onClick={async () => {
                                  const confirmed = await showCustomConfirm(
                                    '공유 신청을 취소하시겠습니까?',
                                    {
                                      title: '신청 취소 확인',
                                      confirmText: '신청 취소',
                                      cancelText: '유지',
                                      isDanger: true,
                                    }
                                  );
                                  if (!confirmed) return;

                                  try {
                                    setIsSyncing(true);
                                    await cancelJoinRequest(req.id);
                                    showToast('공유 신청이 취소되었습니다.', 2500, 'info');
                                  } catch (err: any) {
                                    showToast('취소 실패: ' + err.message, 3000, 'warning');
                                  } finally {
                                    setIsSyncing(false);
                                  }
                                }}
                                disabled={isSyncing}
                                style={{
                                  border: 'none',
                                  background: 'none',
                                  color: 'var(--text-tertiary)',
                                  padding: '6px 12px',
                                  fontSize: '14px',
                                  fontWeight: '700',
                                  cursor: 'pointer',
                                  transition: 'color var(--transition-fast)'
                                }}
                                onMouseEnter={(e) => e.currentTarget.style.color = 'var(--accent-red)'}
                                onMouseLeave={(e) => e.currentTarget.style.color = 'var(--text-tertiary)'}
                              >
                                신청 취소
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* 1. 일회용 가족 초대 코드 (One-Time Invite Code) */}
                    {(() => {
                      const isVaultOwner = authIsOwner || (myOwnGroup && myOwnGroup.owner_id === user?.id);
                      const inviteCode = activeInviteCode?.code || '';

                      return (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span style={{ fontSize: '14px', fontWeight: '700', color: 'var(--text-primary)' }}>
                              일회용 가족 초대 코드
                            </span>
                            {inviteCode && (
                              <span style={{ fontSize: '11px', color: '#10b981', fontWeight: '700', background: '#ecfdf5', padding: '3px 8px', borderRadius: '12px' }}>
                                🎫 1회용 (승인 시 만료)
                              </span>
                            )}
                          </div>

                          {inviteCode ? (
                            <div style={{ background: '#f8f9fa', padding: '12px 14px', borderRadius: '14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', border: '1px solid var(--border-medium)' }}>
                              <strong style={{ fontSize: '16.5px', color: 'var(--text-primary)', fontWeight: '700', letterSpacing: '0.5px' }}>
                                {inviteCode}
                              </strong>
                              <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                                <button
                                  onClick={async () => {
                                    triggerHaptic('tap');
                                    try {
                                      await generateInviteCode();
                                      showToast('새 1회용 초대 코드가 발급되었습니다.', 2000, 'success');
                                    } catch (err: any) {
                                      console.error('[Invite] Failed to generate invite code:', err);
                                      showToast('초대 코드 발급에 실패했어요. 잠시 후 다시 시도해 주세요.', 2500, 'error');
                                    }
                                  }}
                                  style={{ border: 'none', background: 'var(--bg-subtle)', color: 'var(--text-secondary)', padding: '8px 10px', borderRadius: '16px', fontSize: '12px', fontWeight: '600', cursor: 'pointer' }}
                                  title="새 초대 코드 재발급"
                                >
                                  새 코드
                                </button>
                                <button
                                  onClick={() => {
                                    triggerHaptic('basicMedium');
                                    navigator.clipboard.writeText(inviteCode);
                                    showToast(`초대 코드 "${inviteCode}" 복사 완료!`, 2000, 'success');
                                  }}
                                  style={{ border: 'none', background: 'var(--toss-blue-light)', color: 'var(--toss-blue)', padding: '8px 12px', borderRadius: '16px', fontSize: '13px', fontWeight: '700', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}
                                >
                                  복사
                                </button>
                                <button
                                  onClick={async () => {
                                    triggerHaptic('tap');
                                    const senderName = (myNickname && myNickname.trim() && myNickname.trim() !== '소유자') 
                                      ? myNickname.trim() 
                                      : (myNickname?.trim() || '우리 집');

                                    const shareText = `[아 찾았다!]  ${senderName} 보관소 가족 초대 코드 입니다.\n설정의 가족 동기화 에서 입력후 참여 신청하기를 눌러주세요.\n초대 코드 : ${inviteCode}\n* 1회용 초대 코드로, 가족 참여 승인 시 자동 만료됩니다.`;

                                    if (isTossInApp) {
                                      try {
                                        await share({ message: shareText });
                                      } catch (shareErr) {
                                        console.warn('Toss share native modal failed:', shareErr);
                                        if (typeof navigator !== 'undefined' && navigator.clipboard) {
                                          await navigator.clipboard.writeText(shareText);
                                          showToast('초대 메시지가 복사되었습니다! 카카오톡에 붙여넣어 공유하세요.', 2500, 'success');
                                        }
                                      }
                                    } else {
                                      if (typeof navigator !== 'undefined' && navigator.share) {
                                        try {
                                          await navigator.share({
                                            title: '아 찾았다! 보관소 가족 초대',
                                            text: shareText,
                                          });
                                        } catch (err) {
                                          if (navigator.clipboard) {
                                            await navigator.clipboard.writeText(shareText);
                                            showToast('초대 메시지가 복사되었습니다! 카카오톡에 붙여넣어 공유하세요.', 2500, 'success');
                                          }
                                        }
                                      } else if (typeof navigator !== 'undefined' && navigator.clipboard) {
                                        await navigator.clipboard.writeText(shareText);
                                        showToast('초대 메시지가 복사되었습니다! 카카오톡에 붙여넣어 공유하세요.', 2500, 'success');
                                      } else {
                                        showCustomAlert(`초대 코드: ${inviteCode}`, { title: '초대 코드 안내' });
                                      }
                                    }
                                  }}
                                  style={{ border: 'none', background: 'var(--toss-blue)', color: '#fff', padding: '8px 12px', borderRadius: '16px', fontSize: '13px', fontWeight: '700', cursor: 'pointer' }}
                                >
                                  공유
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div style={{ background: '#f8f9fa', padding: '16px', borderRadius: '14px', border: '1px solid var(--border-medium)', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
                              <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-secondary)', lineHeight: '1.4' }}>
                                가족 초대를 위한 <strong>1회용 안전 코드</strong>를 발급합니다.<br />
                                <span style={{ fontSize: '12px', color: 'var(--text-tertiary)' }}>(복구 마스터키는 노출되지 않으며, 1명 승인 시 자동 소멸합니다)</span>
                              </p>
                              {isVaultOwner ? (
                                <button
                                  onClick={async () => {
                                    triggerHaptic('tap');
                                    try {
                                      await generateInviteCode();
                                      showToast('새 1회용 초대 코드가 발급되었습니다!', 2000, 'success');
                                    } catch (err: any) {
                                      console.error('[Invite] Failed to generate invite code:', err);
                                      showToast('초대 코드 발급에 실패했어요. 잠시 후 다시 시도해 주세요.', 2500, 'error');
                                    }
                                  }}
                                  style={{
                                    border: 'none',
                                    background: 'var(--toss-blue)',
                                    color: '#fff',
                                    padding: '10px 18px',
                                    borderRadius: '12px',
                                    fontSize: '14px',
                                    fontWeight: '700',
                                    cursor: 'pointer',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '6px'
                                  }}
                                >
                                  🎫 1회용 가족 초대 코드 발급하기
                                </button>
                              ) : (
                                <span style={{ fontSize: '12.5px', color: 'var(--text-tertiary)' }}>
                                  보관소 소유자만 가족 초대 코드를 발급할 수 있습니다.
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    {/* 3. 새로운 보관소 참여 신청하기 */}
                    <div style={{ borderTop: '1px dashed var(--border-subtle)', paddingTop: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                      <span style={{ fontSize: '14px', fontWeight: '700', color: 'var(--text-primary)' }}>새로운 공유 보관소 참여 신청하기</span>
                      
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        <span style={{ fontSize: '13px', fontWeight: '600', color: 'var(--text-secondary)' }}>가족 보관소 공유 코드 *</span>
                        <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                          <input
                            type="text"
                            value={syncCodeInput}
                            onChange={(e) => {
                              const val = e.target.value;
                              const wiiMatch = val.match(/wii-[a-z0-9]+/i);
                              if (wiiMatch) {
                                setSyncCodeInput(wiiMatch[0].toLowerCase());
                              } else {
                                setSyncCodeInput(val);
                              }
                              setSyncError(null);
                            }}
                            placeholder="가족의 공유 코드 입력 (wii-xxxxxx)"
                            className="input-text"
                            style={{ paddingRight: '44px', fontSize: '16px', minHeight: '52px', height: '52px', fontWeight: '600', borderRadius: '14px', boxSizing: 'border-box' }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && syncCodeInput.trim() && !isSyncing) handleConnectGroupCode();
                            }}
                          />
                          <Link2 size={18} style={{ position: 'absolute', right: '14px', color: 'var(--text-tertiary)' }} />
                        </div>
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        <span style={{ fontSize: '13px', fontWeight: '600', color: 'var(--text-secondary)' }}>가족에게 보일 내 호칭</span>
                        <input
                          type="text"
                          value={joinNicknameInput}
                          onChange={(e) => setJoinNicknameInput(e.target.value)}
                          placeholder="예: 엄마, 아빠, 첫째 (미입력 시 '가족')"
                          maxLength={15}
                          className="input-text"
                          style={{ fontSize: '15px', minHeight: '48px', height: '48px', fontWeight: '600', borderRadius: '14px', boxSizing: 'border-box' }}
                        />
                      </div>

                      <span style={{ fontSize: '12.5px', color: 'var(--text-tertiary)', lineHeight: '1.45', display: 'block' }}>
                        💡 신청 시 내 호칭(<strong style={{ color: 'var(--text-primary)' }}>{joinNicknameInput.trim() || (myNickname && myNickname !== '소유자' ? myNickname : '가족')}</strong>)으로 소유자에게 전달되며, 소유자가 승인하면 자동으로 연결되어 온 가족이 실시간으로 함께 볼 수 있습니다.
                      </span>
                      
                      {syncError && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', background: '#fff2f2', border: '1px solid #ffd1d1', padding: '10px', borderRadius: '10px', color: 'var(--accent-red)', fontSize: '12px' }}>
                          <AlertCircle size={14} style={{ flexShrink: 0 }} />
                          <span>{syncError}</span>
                        </div>
                      )}

                      <button
                        onClick={handleConnectGroupCode}
                        disabled={!syncCodeInput.trim() || isSyncing}
                        className="btn-primary"
                        style={{ minHeight: '52px', height: '52px', fontSize: '16px', fontWeight: '600', borderRadius: '14px', marginTop: '6px', opacity: (!syncCodeInput.trim() || isSyncing) ? 0.6 : 1 }}
                      >
                        {isSyncing ? '보관소 참여 신청 중...' : '공유 보관소 참여 신청하기'}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          [1-2] 유통기한 알림 설정 페이지 (subPage === 'expiration')
         ========================================================================= */}
      {subPage === 'expiration' && (
        <div>
          {/* Sticky Header */}
          {renderStickyHeader('유통기한 알림 설정')}


          <p className="body-desc" style={{ color: 'var(--text-secondary)', marginBottom: '20px' }}>
            유통기한 임박 물건을 감지할 기준일을 설정합니다.
          </p>

          <div style={{ background: '#fff', border: '1px solid var(--border-medium)', borderRadius: '18px', padding: '20px', display: 'flex', flexDirection: 'column', gap: '12px', boxShadow: '0 4px 12px rgba(0,0,0,0.01)' }}>
            <div>
              <span style={{ display: 'block', fontSize: '14px', fontWeight: '700', color: 'var(--text-tertiary)', letterSpacing: '0.5px', marginBottom: '8px' }}>
                알림 기간 수정
              </span>
              <span style={{ fontSize: '17px', fontWeight: '700', color: 'var(--text-primary)', display: 'block', marginBottom: '4px' }}>
                유통기한 미리알림 기간
              </span>
              <span style={{ fontSize: '14px', color: 'var(--text-secondary)', display: 'block', marginBottom: '12px', lineHeight: '1.4' }}>
                등록된 물건의 유통기한이 임박했을 때 며칠 전에 알려줄지(목록 D-Day 경고 기준) 설정합니다.
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <input 
                type="number"
                min="1"
                max="365"
                value={tempNotifyDays}
                onChange={(e) => setTempNotifyDays(e.target.value)}
                className="input-text"
                style={{ width: '80px', minHeight: '40px', height: 'auto', padding: '0 10px', textAlign: 'center', fontSize: '15px', margin: 0 }}
              />
              <span style={{ fontSize: '15px', fontWeight: '600', color: 'var(--text-primary)', marginRight: '8px' }}>일 전</span>
              <button
                onClick={() => {
                  const val = parseInt(tempNotifyDays, 10);
                  if (!isNaN(val) && val >= 1 && val <= 365) {
                    handleNotifyDaysChange(val);
                    alert(`유통기한 미리알림 기간이 ${val}일 전으로 수정되었습니다.`);
                    onNavigateTab('home');
                  } else {
                    alert('1일부터 365일까지의 올바른 숫자를 입력해 주세요.');
                  }
                }}
                disabled={tempNotifyDays === notifyDays.toString()}
                className="btn-primary"
                style={{ 
                  minHeight: '40px', height: 'auto', 
                  padding: '0 16px', 
                  fontSize: '14px', 
                  margin: 0, 
                  width: 'auto',
                  opacity: tempNotifyDays === notifyDays.toString() ? 0.5 : 1,
                  cursor: tempNotifyDays === notifyDays.toString() ? 'not-allowed' : 'pointer'
                }}
              >
                수정
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          [1-3] 애플리케이션 초기화 페이지 (subPage === 'reset')
         ========================================================================= */}
      {subPage === 'reset' && (
        <div>
          {/* Sticky Header */}
          {renderStickyHeader('애플리케이션 초기화')}


          <p className="body-desc" style={{ color: 'var(--text-secondary)', marginBottom: '20px' }}>
            애플리케이션의 상태를 초기화하거나 버전 정보를 확인합니다.
          </p>

          <div style={{ background: '#fff', border: '1px solid var(--border-medium)', borderRadius: '18px', padding: '24px 20px', display: 'flex', flexDirection: 'column', gap: '20px', boxShadow: '0 4px 12px rgba(0,0,0,0.01)' }}>
            <div>
              <span style={{ display: 'block', fontSize: '14px', fontWeight: '700', color: 'var(--text-tertiary)', letterSpacing: '0.5px', marginBottom: '8px' }}>
                기기 캐시 및 세션 데이터 초기화
              </span>
              <span style={{ fontSize: '17px', fontWeight: '700', color: 'var(--text-primary)', display: 'block', marginBottom: '8px' }}>
                공장 초기화 진행
              </span>
              <span style={{ fontSize: '14px', color: 'var(--text-secondary)', display: 'block', lineHeight: '1.5' }}>
                기기의 모든 로컬 저장소 캐시와 연동 세션을 초기화하고 처음 상태로 되돌립니다. 초기화 시 새로운 고유 보관함이 발급됩니다.
              </span>
            </div>

            <button
              onClick={() => {
                triggerHaptic('tap');
                setResetNicknameInput('');
                setIsResetConfirmSheetOpen(true);
              }}
              className="btn-primary"
              style={{ minHeight: '46px', height: 'auto', background: 'var(--accent-red)', borderColor: 'var(--accent-red)', color: '#fff', margin: 0 }}
            >
              🔄 공장 초기화 진행
            </button>
          </div>

          <div style={{ marginTop: '24px', textAlign: 'center' }}>
            <span style={{ fontSize: '14px', color: 'var(--text-tertiary)', fontWeight: '600', opacity: 0.8 }}>
              where is it . {APP_VERSION}
            </span>
          </div>
        </div>
      )}

      {/* =========================================================================
          [2] 보관위치 일괄 편집 및 관리 페이지 (subPage === 'manage')
         ========================================================================= */}
      {subPage === 'manage' && (
        <div style={{ paddingBottom: '76px' }}>
          {/* Sticky Header */}
          {renderStickyHeader('보관위치 관리')}


          <p className="body-desc" style={{ color: 'var(--text-secondary)', marginBottom: '20px' }}>
            공간 구조를 계층별로 관리하고 삭제합니다.
          </p>

          {/* Floating/Action Button for location add */}
          <button
            type="button"
            onClick={() => openAddLocationSheet({ initialAddingType: null })}
            className="btn-primary"
            style={{ marginBottom: '24px', minHeight: '48px', height: 'auto', gap: '6px' }}
          >
            <Plus size={16} /> 새 보관위치 추가
          </button>

          {/* Hierarchical Structure List */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {spaces.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '40px 20px', background: '#fff', border: '1px solid var(--border-medium)', borderRadius: '18px', color: 'var(--text-tertiary)' }}>
                등록된 공간이 존재하지 않습니다.
              </div>
            ) : (
              spaces.map(s => {
                const innerStorages = storages.filter(st => st.space_id === s.id);
                return (
                  <div 
                    key={s.id}
                    style={{
                      background: '#fff',
                      border: '1px solid var(--border-medium)',
                      borderRadius: '16px',
                      padding: '16px',
                      boxShadow: '0 4px 16px rgba(0,0,0,0.01)'
                    }}
                  >
                    {/* Space Row (Level 1) */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: (innerStorages.length > 0 && expandedSpaces[s.id]) ? '1px dashed var(--border-subtle)' : 'none', paddingBottom: (innerStorages.length > 0 && expandedSpaces[s.id]) ? '12px' : '0' }}>
                      <div 
                        onClick={() => toggleSpace(s.id)}
                        style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', flex: 1, userSelect: 'none' }}
                      >
                        {innerStorages.length > 0 ? (
                          expandedSpaces[s.id] ? <ChevronDown size={16} color="var(--text-secondary)" /> : <ChevronRight size={16} color="var(--text-secondary)" />
                        ) : (
                          <div style={{ width: '16px' }} />
                        )}
                        <EmojiIcon icon={s.icon} size={20} />
                        <span style={{ fontSize: '17px', fontWeight: '700', color: 'var(--text-primary)' }}>
                          {s.name} 
                          <span style={{ fontSize: '12px', color: 'var(--text-tertiary)', marginLeft: '4px' }}>(공간)</span>
                          {innerStorages.length > 0 && !expandedSpaces[s.id] && (
                            <span style={{ fontSize: '12px', color: 'var(--toss-blue)', marginLeft: '8px', fontWeight: '600', background: 'var(--toss-blue-light)', padding: '2px 6px', borderRadius: '8px' }}>
                              {innerStorages.length}
                            </span>
                          )}
                        </span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation(); // 공간 접기/펼치기 트리거 방지
                            setExpandedSpaces(prev => ({ ...prev, [s.id]: true }));
                            openAddLocationSheet({ spaceId: s.id, initialAddingType: 'storage' });
                          }}
                          style={{
                            border: 'none',
                            background: 'var(--toss-blue-light)',
                            color: 'var(--toss-blue)',
                            fontSize: '12px',
                            fontWeight: '700',
                            padding: '4px 8px',
                            borderRadius: '12px',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '2px',
                            transition: 'opacity var(--transition-fast)'
                          }}
                          onMouseEnter={(e) => e.currentTarget.style.opacity = '0.8'}
                          onMouseLeave={(e) => e.currentTarget.style.opacity = '1'}
                        >
                          <Plus size={12} /> 수납처 추가
                        </button>
                        <button
                          type="button"
                          aria-label={`${s.name} 관리`}
                          title="공간 관리"
                          onClick={(e) => {
                            e.stopPropagation();
                            triggerHaptic('tickWeak');
                            setLocationActionTarget({
                              type: 'space',
                              id: s.id,
                              name: s.name,
                              pathLabel: s.name,
                            });
                          }}
                          style={{
                            border: 'none',
                            background: '#f1f5f9',
                            color: 'var(--text-secondary)',
                            width: '30px',
                            height: '30px',
                            borderRadius: '8px',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                          }}
                        >
                          <MoreHorizontal size={16} />
                        </button>
                      </div>
                    </div>

                    {/* Storages List (Level 2) */}
                    {innerStorages.length > 0 && expandedSpaces[s.id] && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '12px', paddingLeft: '12px' }}>
                        {innerStorages.map(st => {
                          const innerSections = sections.filter(se => se.storage_id === st.id);
                          return (
                            <div 
                              key={st.id} 
                              style={{ 
                                background: 'var(--bg-subtle)', 
                                padding: '12px', 
                                borderRadius: '12px',
                                border: '1px solid var(--border-subtle)'
                              }}
                            >
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: (innerSections.length > 0 && expandedStorages[st.id]) ? '1px solid var(--border-medium)' : 'none', paddingBottom: (innerSections.length > 0 && expandedStorages[st.id]) ? '8px' : '0' }}>
                                <div 
                                  onClick={() => toggleStorage(st.id)}
                                  style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer', flex: 1, userSelect: 'none' }}
                                >
                                  {innerSections.length > 0 ? (
                                    expandedStorages[st.id] ? <ChevronDown size={14} color="var(--text-secondary)" /> : <ChevronRight size={14} color="var(--text-secondary)" />
                                  ) : (
                                    <div style={{ width: '14px' }} />
                                  )}
                                  {st.image_url ? (
                                    <img src={st.image_url} alt={st.name} style={{ width: '32px', height: '32px', borderRadius: '4px', objectFit: 'contain', background: '#f8f9fa', flexShrink: 0 }} />
                                  ) : (
                                    <EmojiIcon icon={st.icon} size={32} />
                                  )}
                                  <span style={{ fontSize: '14px', fontWeight: '700', color: 'var(--text-secondary)' }}>
                                    {st.name} 
                                    <span style={{ fontSize: '11px', color: 'var(--text-tertiary)' }}>(수납처)</span>
                                    {innerSections.length > 0 && !expandedStorages[st.id] && (
                                      <span style={{ fontSize: '11px', color: '#2e7d32', marginLeft: '6px', fontWeight: '600', background: '#e8f5e9', padding: '1px 5px', borderRadius: '6px' }}>
                                        {innerSections.length}
                                      </span>
                                    )}
                                  </span>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation(); // 수납처 접기/펼치기 트리거 방지
                                      setExpandedSpaces(prev => ({ ...prev, [s.id]: true }));
                                      setExpandedStorages(prev => ({ ...prev, [st.id]: true }));
                                      openAddLocationSheet({ spaceId: s.id, storageId: st.id, initialAddingType: 'section' });
                                    }}
                                    style={{
                                      border: 'none',
                                      background: '#e8f5e9',
                                      color: '#2e7d32',
                                      fontSize: '12px',
                                      fontWeight: '700',
                                      padding: '4px 8px',
                                      borderRadius: '12px',
                                      cursor: 'pointer',
                                      display: 'flex',
                                      alignItems: 'center',
                                      gap: '2px',
                                      transition: 'opacity var(--transition-fast)'
                                    }}
                                    onMouseEnter={(e) => e.currentTarget.style.opacity = '0.8'}
                                    onMouseLeave={(e) => e.currentTarget.style.opacity = '1'}
                                  >
                                    <Plus size={12} /> 세부위치 추가
                                  </button>
                                  <button
                                    type="button"
                                    aria-label={`${st.name} 관리`}
                                    title="수납처 관리"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      triggerHaptic('tickWeak');
                                      setLocationActionTarget({
                                        type: 'storage',
                                        id: st.id,
                                        name: st.name,
                                        pathLabel: `${s.name} > ${st.name}`,
                                      });
                                    }}
                                    style={{
                                      border: 'none',
                                      background: '#eef2f6',
                                      color: 'var(--text-secondary)',
                                      width: '28px',
                                      height: '28px',
                                      borderRadius: '8px',
                                      cursor: 'pointer',
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      flexShrink: 0,
                                    }}
                                  >
                                    <MoreHorizontal size={15} />
                                  </button>
                                </div>
                              </div>

                              {/* Sections List (Level 3) */}
                              {innerSections.length > 0 && expandedStorages[st.id] && (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '8px', paddingLeft: '8px' }}>
                                  {innerSections.map(se => (
                                    <div 
                                      key={se.id} 
                                      style={{ 
                                        display: 'flex', 
                                        justifyContent: 'space-between', 
                                        alignItems: 'center', 
                                        background: '#fff', 
                                        padding: '8px 10px', 
                                        borderRadius: '8px',
                                        border: '1px solid var(--border-medium)'
                                      }}
                                    >
                                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0, flex: 1 }}>
                                        {se.image_url ? (
                                          <img src={se.image_url} alt={se.name} style={{ width: '28px', height: '28px', borderRadius: '3px', objectFit: 'contain', background: '#f8f9fa', flexShrink: 0 }} />
                                        ) : (
                                          <EmojiIcon icon={se.icon || '📍'} size={28} style={{ flexShrink: 0 }} />
                                        )}
                                        <span style={{ fontSize: '14px', fontWeight: '500', color: 'var(--text-secondary)', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>
                                          {se.name}
                                        </span>
                                      </div>
                                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                        <button
                                          type="button"
                                          aria-label={`${se.name} 관리`}
                                          title="세부 위치 관리"
                                          onClick={() => {
                                            triggerHaptic('tickWeak');
                                            setLocationActionTarget({
                                              type: 'section',
                                              id: se.id,
                                              name: se.name,
                                              pathLabel: `${s.name} > ${st.name} > ${se.name}`,
                                            });
                                          }}
                                          style={{
                                            border: 'none',
                                            background: '#f1f5f9',
                                            color: 'var(--text-secondary)',
                                            width: '26px',
                                            height: '26px',
                                            borderRadius: '7px',
                                            cursor: 'pointer',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            flexShrink: 0,
                                          }}
                                        >
                                          <MoreHorizontal size={14} />
                                        </button>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                  </div>
                );
              })
            )}
          </div>
          {/* 통합 새 보관위치 추가 바텀시트 (물건 등록/수정과 동일한 EditLocationPicker 사용) */}
          <BottomSheet
            isOpen={isAddLocationSheetOpen}
            onClose={() => setIsAddLocationSheetOpen(false)}
            title={
              addSheetInitialAddingType === 'storage'
                ? '새 수납처 추가'
                : addSheetInitialAddingType === 'section'
                  ? '새 세부위치 추가'
                  : '새 보관위치 추가'
            }
            subtitle="공간 → 수납처 → 세부위치를 단계별로 선택하고 바로 추가할 수 있어요."
            footer={
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('tickWeak');
                  setIsAddLocationSheetOpen(false);
                }}
                className="btn-secondary"
                style={{ width: '100%', minHeight: '46px', height: 'auto', padding: 0, fontSize: '15px', fontWeight: '700' }}
              >
                닫기
              </button>
            }
          >
            <EditLocationPicker
              key={addSheetSessionKey}
              spaceId={addSheetSpaceId}
              storageId={addSheetStorageId}
              sectionId={addSheetSectionId}
              onChangeSpaceId={(id) => {
                setAddSheetSpaceId(id);
                if (id) setExpandedSpaces(prev => ({ ...prev, [id]: true }));
              }}
              onChangeStorageId={(id) => {
                setAddSheetStorageId(id);
                if (id) setExpandedStorages(prev => ({ ...prev, [id]: true }));
              }}
              onChangeSectionId={setAddSheetSectionId}
              isExpanded={true}
              onExpandedChange={() => {}}
              initialAddingType={addSheetInitialAddingType}
              alwaysExpanded={true}
            />
          </BottomSheet>
        </div>
      )}

      {/* =========================================================================
          [3] 새 보관위치 등록 및 추가 폼 페이지 (subPage === 'add')
         ========================================================================= */}
      {subPage === 'add' && (
        <div style={{ paddingBottom: '96px' }}>
          {/* Sticky Header (물건 등록 진입 시 목적에 맞는 직관적 타이틀 표시) */}
          {renderStickyHeader(
            isFromAddTabMode
              ? locationType === 'space'
                ? '새 공간 추가'
                : locationType === 'storage'
                  ? '새 수납처 추가'
                  : '새 세부위치 추가'
              : '새 보관위치 추가'
          )}

          {!isFromAddTabMode && (
            <p className="body-desc" style={{ color: 'var(--text-secondary)', marginBottom: '20px' }}>
              새로운 공간이나 수납장, 칸 구조를 구조화하여 생성합니다.
            </p>
          )}

          <form onSubmit={handleLocationSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '20px', marginTop: isFromAddTabMode ? '8px' : 0 }}>
            
            {/* 위치 종류 지정 셀렉트 버튼 (설정 관리에서 직접 진입했을 때만 표시) */}
            {!isFromAddTabMode && (
              <div>
                <label className="form-label">보관위치 단계 선택</label>
                <div style={{ display: 'flex', gap: '8px' }}>
                  {(['space', 'storage', 'section'] as const).map(type => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setLocationType(type)}
                      style={{
                        flex: 1,
                        padding: '12px 8px',
                        borderRadius: '12px',
                        border: '1px solid',
                        borderColor: locationType === type ? 'var(--toss-blue)' : 'var(--border-medium)',
                        background: locationType === type ? 'var(--toss-blue-light)' : 'var(--bg-app)',
                        color: locationType === type ? 'var(--toss-blue)' : 'var(--text-secondary)',
                        fontSize: '14px',
                        fontWeight: '700',
                        cursor: 'pointer',
                        transition: 'all var(--transition-fast)',
                        textAlign: 'center'
                      }}
                    >
                      {type === 'space' && '🏠 1단계: 공간'}
                      {type === 'storage' && '📦 2단계: 수납처'}
                      {type === 'section' && '📍 3단계: 세부위치'}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Form A: 공간(Space) 추가 */}
            {locationType === 'space' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">공간 이름 *</label>
                  <input 
                    type="text" 
                    className="input-text"
                    placeholder="예: 드레스룸, 베란다, 서재, 대피소"
                    value={locSpaceName}
                    onChange={(e) => setLocSpaceName(e.target.value)}
                    required
                  />
                  {/* 원터치 추천 공간 칩 (기본 접힘 토글) */}
                  <div style={{ marginTop: '10px' }}>
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic('tickWeak');
                        setIsSpacePresetsOpen(prev => !prev);
                      }}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        padding: '4px 10px',
                        borderRadius: '14px',
                        border: '1px solid var(--border-medium)',
                        background: isSpacePresetsOpen ? 'var(--toss-blue-light)' : 'var(--bg-subtle)',
                        color: isSpacePresetsOpen ? 'var(--toss-blue)' : 'var(--text-secondary)',
                        fontSize: '12.5px',
                        fontWeight: '600',
                        cursor: 'pointer'
                      }}
                    >
                      <span>추천 공간</span>
                      <ChevronDown
                        size={14}
                        style={{
                          transform: isSpacePresetsOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                          transition: 'transform 0.2s ease'
                        }}
                      />
                    </button>
                    {isSpacePresetsOpen && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '8px' }}>
                        {SPACE_QUICK_PRESETS.filter(p => !spaces.some(s => s.name === p.name)).map(preset => {
                          const isSelected = locSpaceName === preset.name;
                          return (
                            <button
                              key={preset.name}
                              type="button"
                              onClick={() => {
                                triggerHaptic('tickWeak');
                                setLocSpaceName(preset.name);
                                setLocSpaceIcon(preset.icon);
                              }}
                              style={{
                                padding: '6px 11px',
                                borderRadius: '18px',
                                border: '1px solid',
                                borderColor: isSelected ? 'var(--toss-blue)' : 'var(--border-medium)',
                                background: isSelected ? 'var(--toss-blue-light)' : '#fff',
                                color: isSelected ? 'var(--toss-blue)' : 'var(--text-secondary)',
                                fontSize: '13px',
                                fontWeight: isSelected ? '700' : '600',
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px'
                              }}
                            >
                              <span>{preset.icon}</span>
                              <span>{preset.name}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                <div>
                  <label className="form-label">공간 아이콘 선택</label>
                  <div 
                    onClick={() => setIsSpaceIconSheetOpen(true)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '12px',
                      padding: '12px 16px',
                      background: 'var(--bg-subtle)',
                      borderRadius: '12px',
                      border: '1px solid var(--border-medium)',
                      cursor: 'pointer',
                      transition: 'all var(--transition-fast)'
                    }}
                    onMouseEnter={(e) => e.currentTarget.style.background = 'var(--border-subtle)'}
                    onMouseLeave={(e) => e.currentTarget.style.background = 'var(--bg-subtle)'}
                  >
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      width: '42px',
                      minHeight: '42px', height: 'auto',
                      borderRadius: '10px',
                      background: '#fff',
                      boxShadow: '0 2px 6px rgba(0,0,0,0.04)',
                      border: '1px solid var(--border-medium)'
                    }}>
                      <EmojiIcon icon={locSpaceIcon} size={26} />
                    </div>
                    <div style={{ flex: 1 }}>
                      <span style={{ fontSize: '14px', fontWeight: '700', color: 'var(--text-primary)', display: 'block' }}>아이콘 변경</span>
                      <span style={{ fontSize: '12px', color: 'var(--text-tertiary)' }}>눌러서 이쁜 아이콘이나 이모지를 선택하세요.</span>
                    </div>
                    <ChevronRight size={16} color="var(--text-tertiary)" />
                  </div>
                </div>
                
                {/* 등록된 공간 목록 표시 (설정 직접 진입 시에만 표시) */}
                {!isFromAddTabMode && spaces.length > 0 && (
                  <div style={{ background: 'var(--bg-subtle)', padding: '12px 16px', borderRadius: '12px', border: '1px solid var(--border-medium)', marginTop: '8px' }}>
                    <span style={{ fontSize: '12px', color: 'var(--text-tertiary)', fontWeight: '600', display: 'block', marginBottom: '8px' }}>
                      등록된 공간 ({spaces.length}개)
                    </span>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                      {spaces.map(s => (
                        <span key={s.id} style={{ fontSize: '14px', background: '#fff', border: '1px solid var(--border-medium)', padding: '4px 8px', borderRadius: '8px', color: 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <EmojiIcon icon={s.icon} size={12} />
                          <span style={{ fontWeight: '500' }}>{s.name}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Form B: 수납처(Storage) 추가 */}
            {locationType === 'storage' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  {(() => {
                    const currentSpace = spaces.find(s => s.id === locSelectedSpaceId);
                    if (isFromAddTabMode && currentSpace) {
                      return (
                        <div style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '12px 14px',
                          borderRadius: '12px',
                          background: 'var(--toss-blue-light)',
                          border: '1px solid rgba(49, 130, 246, 0.25)',
                        }}>
                          <span style={{ fontSize: '13px', color: 'var(--text-secondary)', fontWeight: '600' }}>소속 공간</span>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '15px', fontWeight: '700', color: 'var(--toss-blue)' }}>
                            <EmojiIcon icon={currentSpace.icon} size={18} />
                            <span>{currentSpace.name}</span>
                          </span>
                        </div>
                      );
                    }
                    return (
                      <>
                        <label className="form-label">소속할 상위 공간 지정 *</label>
                        {spaces.length === 0 ? (
                          <div style={{ fontSize: '14px', color: 'var(--text-tertiary)', padding: '8px 4px' }}>등록된 공간이 없습니다. 1단계 공간을 먼저 생성하세요.</div>
                        ) : (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '4px' }}>
                            {spaces.map(s => {
                              const isSelected = locSelectedSpaceId === s.id;
                              return (
                                <div
                                  key={s.id}
                                  onClick={() => setLocSelectedSpaceId(s.id)}
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '8px',
                                    padding: '10px 14px',
                                    borderRadius: '10px',
                                    border: '1px solid',
                                    borderColor: isSelected ? 'var(--toss-blue)' : 'var(--border-medium)',
                                    background: isSelected ? 'var(--toss-blue-light)' : '#fff',
                                    cursor: 'pointer',
                                    transition: 'all var(--transition-fast)',
                                    userSelect: 'none'
                                  }}
                                >
                                  <EmojiIcon icon={s.icon} size={18} />
                                  <span style={{ fontSize: '14px', fontWeight: isSelected ? '700' : '500', color: isSelected ? 'var(--toss-blue)' : 'var(--text-primary)' }}>
                                    {s.name}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </>
                    );
                  })()}
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">수납처 이름 *</label>
                  <div style={{ position: 'relative' }}>
                    <input 
                      type="text" 
                      className="input-text"
                      placeholder={isAnalyzingStorageImage ? "🤖 AI가 사진 속 수납처 이름을 분석하고 있어요..." : "예: 옷장 행거, 싱크대 상부장, 정리 리빙박스"}
                      value={locStorageName}
                      onChange={(e) => setLocStorageName(e.target.value)}
                      style={{ paddingRight: isAnalyzingStorageImage ? '40px' : '14px' }}
                      required
                    />
                    {isAnalyzingStorageImage && (
                      <div style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', display: 'flex', alignItems: 'center' }}>
                        <Loader2 size={18} className="animate-spin" color="var(--toss-blue)" />
                      </div>
                    )}
                  </div>
                  {/* 원터치 추천 수납처 칩 (기본 접힘 토글) */}
                  <div style={{ marginTop: '10px' }}>
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic('tickWeak');
                        setIsStoragePresetsOpen(prev => !prev);
                      }}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        padding: '4px 10px',
                        borderRadius: '14px',
                        border: '1px solid var(--border-medium)',
                        background: isStoragePresetsOpen ? 'var(--toss-blue-light)' : 'var(--bg-subtle)',
                        color: isStoragePresetsOpen ? 'var(--toss-blue)' : 'var(--text-secondary)',
                        fontSize: '12.5px',
                        fontWeight: '600',
                        cursor: 'pointer'
                      }}
                    >
                      <span>추천 수납처</span>
                      <ChevronDown
                        size={14}
                        style={{
                          transform: isStoragePresetsOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                          transition: 'transform 0.2s ease'
                        }}
                      />
                    </button>
                    {isStoragePresetsOpen && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '8px' }}>
                        {STORAGE_QUICK_PRESETS.map(preset => {
                          const isSelected = locStorageName === preset.name;
                          return (
                            <button
                              key={preset.name}
                              type="button"
                              onClick={() => {
                                triggerHaptic('tickWeak');
                                setLocStorageName(preset.name);
                                setLocStorageIcon(preset.icon);
                              }}
                              style={{
                                padding: '6px 11px',
                                borderRadius: '18px',
                                border: '1px solid',
                                borderColor: isSelected ? 'var(--toss-blue)' : 'var(--border-medium)',
                                background: isSelected ? 'var(--toss-blue-light)' : '#fff',
                                color: isSelected ? 'var(--toss-blue)' : 'var(--text-secondary)',
                                fontSize: '13px',
                                fontWeight: isSelected ? '700' : '600',
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px'
                              }}
                            >
                              <span>{preset.icon}</span>
                              <span>{preset.name}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                {/* 수납처 사진 등록/변경 */}
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label" style={{ fontSize: '14px' }}>수납처 사진 등록 (선택)</label>
                  <span style={{ fontSize: '12px', color: 'var(--text-tertiary)', display: 'block', marginBottom: '8px' }}>
                    사진을 첨부하면 AI가 수납처 이름을 자동으로 채워주고 썸네일로 활용됩니다.
                  </span>
                  {locStorageImagePreview ? (
                    <div style={{ position: 'relative', width: '100%', minHeight: '120px', height: 'auto', borderRadius: 'var(--radius-sm)', overflow: 'hidden', cursor: 'pointer' }}>
                      <img 
                        src={locStorageImagePreview} 
                        alt="preview" 
                        onClick={() => setImagePickerTarget('storage')}
                        style={{ width: '100%', height: '100%', objectFit: 'contain', background: '#f8f9fa' }} 
                      />
                      <div 
                        onClick={() => setImagePickerTarget('storage')}
                        style={{
                          position: 'absolute',
                          bottom: 0,
                          left: 0,
                          right: 0,
                          background: 'rgba(0,0,0,0.5)',
                          color: '#fff',
                          fontSize: '12px',
                          textAlign: 'center',
                          padding: '4px 0',
                          fontWeight: 'bold',
                          pointerEvents: 'none'
                        }}
                      >
                        사진 터치하여 변경
                      </div>
                      <button 
                        type="button" 
                        onClick={(e) => { e.stopPropagation(); setLocStorageImageFile(null); setLocStorageImagePreview(null); setStorageAiElapsedMs(null); }}
                        style={{ position: 'absolute', top: '8px', right: '8px', background: 'rgba(0,0,0,0.6)', border: 'none', borderRadius: '50%', width: '28px', height: '28px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', zIndex: 2 }}
                      >
                        <X size={14} color="#fff" />
                      </button>
                    </div>
                  ) : (
                    <div 
                      onClick={() => setImagePickerTarget('storage')}
                      style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '80px', height: 'auto', border: '2px dashed var(--border-medium)', borderRadius: 'var(--radius-sm)', cursor: 'pointer', gap: '6px', background: 'var(--bg-subtle)', padding: '12px' }}
                    >
                      <Camera size={20} color="var(--text-tertiary)" />
                      <span style={{ fontSize: '12px', color: 'var(--text-secondary)', fontWeight: '600' }}>수납처 사진 등록 (카메라 촬영 / 앨범 선택)</span>
                      <span style={{ fontSize: '11.5px', color: 'var(--toss-blue)', fontWeight: '500', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <Sparkles size={11} /> 사진 등록 시 수납처 이름이 자동 입력됩니다
                      </span>
                    </div>
                  )}
                  {locStorageImagePreview && storageAiElapsedMs !== null && (
                    <div style={{
                      marginTop: '8px',
                      padding: '6px 10px',
                      borderRadius: '10px',
                      background: 'var(--bg-subtle)',
                      border: '1px solid var(--border-medium)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      fontSize: '12px',
                      color: 'var(--text-secondary)',
                    }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontWeight: 600, color: 'var(--toss-blue)' }}>
                        <Sparkles size={12} /> AI 분석 완료
                      </span>
                      <span style={{ fontFamily: 'monospace', fontSize: '11.5px', color: 'var(--text-tertiary)' }}>
                        {(storageAiElapsedMs / 1000).toFixed(2)}초
                      </span>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Form C: 세부위치(Section) 추가 */}
            {locationType === 'section' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                {(() => {
                  const currentSpace = spaces.find(s => s.id === locSelectedStorageSpaceId);
                  const currentStorage = storages.find(st => st.id === locSelectedStorageId);
                  if (isFromAddTabMode && currentSpace && currentStorage) {
                    return (
                      <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '8px',
                        padding: '12px 14px',
                        borderRadius: '12px',
                        background: 'var(--toss-blue-light)',
                        border: '1px solid rgba(49, 130, 246, 0.25)',
                      }}>
                        <span style={{ fontSize: '13px', color: 'var(--text-secondary)', fontWeight: '600', flexShrink: 0 }}>소속 위치</span>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '14px', fontWeight: '700', color: 'var(--toss-blue)', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                          <EmojiIcon icon={currentSpace.icon} size={16} />
                          <span>{currentSpace.name}</span>
                          <ChevronRight size={14} color="var(--toss-blue)" />
                          <EmojiIcon icon={currentStorage.icon || '📦'} size={16} />
                          <span>{currentStorage.name}</span>
                        </span>
                      </div>
                    );
                  }
                  return (
                    <>
                      <div className="form-group" style={{ marginBottom: 0 }}>
                        <label className="form-label">1단계: 소속할 공간 선택 *</label>
                        {spaces.length === 0 ? (
                          <div style={{ fontSize: '14px', color: 'var(--text-tertiary)', padding: '8px 4px' }}>등록된 공간이 없습니다.</div>
                        ) : (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '4px' }}>
                            {spaces.map(s => {
                              const isSelected = locSelectedStorageSpaceId === s.id;
                              return (
                                <div
                                  key={s.id}
                                  onClick={() => { setLocSelectedStorageSpaceId(s.id); setLocSelectedStorageId(''); }}
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '8px',
                                    padding: '10px 14px',
                                    borderRadius: '10px',
                                    border: '1px solid',
                                    borderColor: isSelected ? 'var(--toss-blue)' : 'var(--border-medium)',
                                    background: isSelected ? 'var(--toss-blue-light)' : '#fff',
                                    cursor: 'pointer',
                                    transition: 'all var(--transition-fast)',
                                    userSelect: 'none'
                                  }}
                                >
                                  <EmojiIcon icon={s.icon} size={18} />
                                  <span style={{ fontSize: '14px', fontWeight: isSelected ? '700' : '500', color: isSelected ? 'var(--toss-blue)' : 'var(--text-primary)' }}>
                                    {s.name}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      <div className="form-group" style={{ marginBottom: 0 }}>
                        <label className="form-label">2단계: 소속할 수납처 선택 *</label>
                        {!locSelectedStorageSpaceId ? (
                          <div style={{ fontSize: '14px', color: 'var(--text-tertiary)', padding: '8px 4px' }}>먼저 공간을 선택해 주세요.</div>
                        ) : availableStoragesForSectionLoc.length === 0 ? (
                          <div style={{ fontSize: '14px', color: 'var(--text-tertiary)', padding: '8px 4px' }}>이 공간에 등록된 수납처가 없습니다.</div>
                        ) : (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '4px' }}>
                            {availableStoragesForSectionLoc.map(st => {
                              const isSelected = locSelectedStorageId === st.id;
                              return (
                                <div
                                  key={st.id}
                                  onClick={() => setLocSelectedStorageId(st.id)}
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '6px',
                                    padding: '6px 12px',
                                    borderRadius: '10px',
                                    border: '1px solid',
                                    borderColor: isSelected ? 'var(--toss-blue)' : 'var(--border-medium)',
                                    background: isSelected ? 'var(--toss-blue-light)' : '#fff',
                                    cursor: 'pointer',
                                    transition: 'all var(--transition-fast)',
                                    userSelect: 'none'
                                  }}
                                >
                                  {/* 수납처 사진, 이름 탭 시 상세정보 바텀시트 표시 */}
                                  <div
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setPreviewStorage(st as StorageUnit);
                                    }}
                                    style={{
                                      display: 'flex',
                                      alignItems: 'center',
                                      gap: '6px',
                                      padding: '4px 6px',
                                      borderRadius: '6px',
                                      background: 'rgba(0,0,0,0.03)',
                                      cursor: 'pointer'
                                    }}
                                    title="수납처 사진/이름 탭 시 상세 정보 바텀시트 표시"
                                  >
                                    {st.image_url ? (
                                      <img src={st.image_url} alt={st.name} style={{ width: '20px', height: '20px', borderRadius: '4px', objectFit: 'contain', background: '#f8f9fa', flexShrink: 0 }} />
                                    ) : (
                                      <EmojiIcon icon={st.icon || '📦'} size={20} />
                                    )}
                                    <span style={{ fontSize: '14px', fontWeight: isSelected ? '700' : '500', color: isSelected ? 'var(--toss-blue)' : 'var(--text-primary)' }}>
                                      {st.name}
                                    </span>
                                    <span style={{ fontSize: '10px', color: 'var(--toss-blue)', fontWeight: '600' }}>ℹ️</span>
                                  </div>

                                  {/* 나머지 영역 탭 시 기존과 같이 다음단계 진행 */}
                                  <span style={{ fontSize: '12px', color: isSelected ? 'var(--toss-blue)' : 'var(--text-tertiary)', fontWeight: '600', paddingLeft: '4px' }}>
                                    {isSelected ? '✓ 선택됨' : '선택'}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </>
                  );
                })()}

                {!isFromAddTabMode && (
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    {/* 등록된 세부 위치 목록 표시 */}
                    {(() => {
                      const existingSections = sections.filter(se => se.storage_id === locSelectedStorageId);
                      if (locSelectedStorageId && existingSections.length > 0) {
                        return (
                          <div style={{ background: 'var(--bg-subtle)', padding: '12px 16px', borderRadius: '12px', border: '1px solid var(--border-medium)', marginTop: '8px' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                              <span style={{ fontSize: '12px', color: 'var(--text-tertiary)', fontWeight: '600' }}>
                                등록된 세부 위치 ({existingSections.length}개)
                              </span>
                              <span style={{ fontSize: '11px', color: 'var(--toss-blue)', fontWeight: '600' }}>
                                💡 탭하면 상세 정보 보기
                              </span>
                            </div>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                              {existingSections.map(se => (
                                <span 
                                  key={se.id} 
                                  onClick={() => setPreviewSection(se as Section)}
                                  style={{ 
                                    fontSize: '14px', 
                                    background: '#fff', 
                                    border: '1px solid var(--border-medium)', 
                                    padding: '5px 9px', 
                                    borderRadius: '8px', 
                                    color: 'var(--text-secondary)', 
                                    display: 'inline-flex', 
                                    alignItems: 'center', 
                                    gap: '5px',
                                    cursor: 'pointer',
                                    transition: 'all var(--transition-fast)',
                                    userSelect: 'none'
                                  }}
                                >
                                  {se.image_url ? (
                                    <img src={se.image_url} alt={se.name} style={{ width: '24px', height: '24px', borderRadius: '2px', objectFit: 'contain', background: '#f8f9fa' }} />
                                  ) : (
                                    <EmojiIcon icon={se.icon || '📍'} size={24} />
                                  )}
                                  <span style={{ fontWeight: '500' }}>{se.name}</span>
                                </span>
                              ))}
                            </div>
                          </div>
                        );
                      }
                      return null;
                    })()}
                  </div>
                )}

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">{isFromAddTabMode ? '새 세부 위치 이름 *' : '3단계: 새 세부 위치 이름 *'}</label>
                  <input 
                    type="text" 
                    className="input-text"
                    placeholder="예: 세 번째 칸, 아래 서랍, 수납 바구니 안쪽"
                    value={locSectionName}
                    onChange={(e) => setLocSectionName(e.target.value)}
                    required
                  />
                  {/* 원터치 추천 세부 위치 칩 (기본 접힘 토글) */}
                  <div style={{ marginTop: '10px' }}>
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic('tickWeak');
                        setIsSectionPresetsOpen(prev => !prev);
                      }}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        padding: '4px 10px',
                        borderRadius: '14px',
                        border: '1px solid var(--border-medium)',
                        background: isSectionPresetsOpen ? 'var(--toss-blue-light)' : 'var(--bg-subtle)',
                        color: isSectionPresetsOpen ? 'var(--toss-blue)' : 'var(--text-secondary)',
                        fontSize: '12.5px',
                        fontWeight: '600',
                        cursor: 'pointer'
                      }}
                    >
                      <span>추천 세부 위치</span>
                      <ChevronDown
                        size={14}
                        style={{
                          transform: isSectionPresetsOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                          transition: 'transform 0.2s ease'
                        }}
                      />
                    </button>
                    {isSectionPresetsOpen && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '8px' }}>
                        {SECTION_QUICK_PRESETS.map(preset => {
                          const isSelected = locSectionName === preset;
                          return (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => {
                                triggerHaptic('tickWeak');
                                setLocSectionName(preset);
                              }}
                              style={{
                                padding: '6px 11px',
                                borderRadius: '18px',
                                border: '1px solid',
                                borderColor: isSelected ? 'var(--toss-blue)' : 'var(--border-medium)',
                                background: isSelected ? 'var(--toss-blue-light)' : '#fff',
                                color: isSelected ? 'var(--toss-blue)' : 'var(--text-secondary)',
                                fontSize: '13px',
                                fontWeight: isSelected ? '700' : '600',
                                cursor: 'pointer'
                              }}
                            >
                              {preset}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                {/* 세부위치 사진 등록/변경 */}
                <div className="form-group" style={{ marginBottom: 0 }}>
                  {locSectionImagePreview ? (
                    <div style={{ position: 'relative', width: '100%', minHeight: '120px', height: 'auto', borderRadius: 'var(--radius-sm)', overflow: 'hidden', cursor: 'pointer' }}>
                      <img 
                        src={locSectionImagePreview} 
                        alt="preview" 
                        onClick={() => setImagePickerTarget('section')}
                        style={{ width: '100%', height: '100%', objectFit: 'contain', background: '#f8f9fa' }} 
                      />
                      <div 
                        onClick={() => setImagePickerTarget('section')}
                        style={{
                          position: 'absolute',
                          bottom: 0,
                          left: 0,
                          right: 0,
                          background: 'rgba(0,0,0,0.5)',
                          color: '#fff',
                          fontSize: '12px',
                          textAlign: 'center',
                          padding: '4px 0',
                          fontWeight: 'bold',
                          pointerEvents: 'none'
                        }}
                      >
                        사진 터치하여 변경
                      </div>
                      <button 
                        type="button" 
                        onClick={(e) => { e.stopPropagation(); setLocSectionImageFile(null); setLocSectionImagePreview(null); }}
                        style={{ position: 'absolute', top: '8px', right: '8px', background: 'rgba(0,0,0,0.6)', border: 'none', borderRadius: '50%', width: '28px', height: '28px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', zIndex: 2 }}
                      >
                        <X size={14} color="#fff" />
                      </button>
                    </div>
                  ) : (
                    <div 
                      onClick={() => setImagePickerTarget('section')}
                      style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '80px', height: 'auto', border: '2px dashed var(--border-medium)', borderRadius: 'var(--radius-sm)', cursor: 'pointer', gap: '6px', background: 'var(--bg-subtle)' }}
                    >
                      <Camera size={20} color="var(--text-tertiary)" />
                      <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>세부위치 사진 등록 (카메라 촬영 / 앨범 선택)</span>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* 하단 고정 액션 버튼 바 ([보관 위치 생성] [취소] - 기존 탭 네비게이션 위에 고정) */}
            <div 
              style={{ 
                position: 'fixed',
                bottom: 0,
                left: 0,
                right: 0,
                background: 'rgba(255, 255, 255, 0.95)',
                backdropFilter: 'blur(12px)',
                WebkitBackdropFilter: 'blur(12px)',
                borderTop: '1px solid var(--border-medium)',
                padding: '12px 16px',
                paddingBottom: 'calc(12px + env(safe-area-inset-bottom))',
                display: 'flex',
                gap: '10px',
                zIndex: 990
              }}
            >
              <button 
                type="submit" 
                className="btn-primary" 
                disabled={isSubmittingLocation}
                style={{ flex: 2, minHeight: '52px', height: 'auto', fontSize: '16px', fontWeight: 'bold' }}
              >
                {isSubmittingLocation ? (
                  <>
                    <Loader2 className="animate-spin" size={18} />
                    보관위치 생성 중...
                  </>
                ) : (
                  '보관 위치 생성'
                )}
              </button>
              <button 
                type="button"
                className="btn-secondary"
                onClick={handleBackArrow}
                disabled={isSubmittingLocation}
                style={{ flex: 1, minHeight: '52px', height: 'auto', fontSize: '16px', fontWeight: '600' }}
              >
                취소
              </button>
            </div>
          </form>
        </div>
      )}



      {/* 5. 공간 아이콘 선택 바텀시트 모달 */}
      <BottomSheet
        isOpen={isSpaceIconSheetOpen}
        onClose={() => setIsSpaceIconSheetOpen(false)}
        title="공간 아이콘 선택"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* 큰 미리보기 */}
          <div style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '8px',
            padding: '16px',
            background: 'var(--bg-subtle)',
            borderRadius: '16px',
            border: '1px solid var(--border-medium)'
          }}>
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '64px',
              minHeight: '64px', height: 'auto',
              borderRadius: '16px',
              background: '#fff',
              boxShadow: 'var(--shadow-md)',
              border: '1px solid var(--border-medium)'
            }}>
              <EmojiIcon icon={locSpaceIcon} size={40} />
            </div>
            <span style={{ fontSize: '14px', color: 'var(--text-secondary)', fontWeight: '700' }}>현재 선택됨</span>
          </div>

          {/* 활성화된 전체 아이콘 영역 */}
          {visibleSpaceIcons.length > 0 ? (
            <div>
              <div style={{ 
                display: 'grid', 
                gridTemplateColumns: 'repeat(5, 1fr)', 
                gap: '8px',
                maxHeight: '320px',
                overflowY: 'auto',
                padding: '4px'
              }}>
                {visibleSpaceIcons.map(path => (
                  <button
                    key={path}
                    type="button"
                    onClick={() => {
                      setLocSpaceIcon(path);
                      setIsSpaceIconSheetOpen(false);
                    }}
                    style={{
                      border: locSpaceIcon === path ? '2px solid var(--toss-blue)' : '1px solid var(--border-medium)',
                      background: locSpaceIcon === path ? 'var(--toss-blue-light)' : '#fff',
                      borderRadius: '12px',
                      minHeight: '56px', height: 'auto',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      transition: 'all var(--transition-fast)'
                    }}
                  >
                    <EmojiIcon icon={path} size={28} />
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div style={{ padding: '24px 16px', background: 'var(--bg-subtle)', borderRadius: '12px', border: '1px solid var(--border-medium)', textAlign: 'center' }}>
              <span style={{ fontSize: '14px', color: 'var(--text-secondary)', display: 'block', lineHeight: '1.5' }}>
                선택 가능한 아이콘이 없습니다.<br/>
                설정 ➔ [노출 아이콘 관리]에서 노출할 아이콘을 활성화해 주세요.
              </span>
            </div>
          )}
        </div>
      </BottomSheet>

      {/* 6. 수납처 아이콘 선택 바텀시트 모달 */}
      <BottomSheet
        isOpen={isStorageIconSheetOpen}
        onClose={() => setIsStorageIconSheetOpen(false)}
        title="수납처 아이콘 선택"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* 큰 미리보기 */}
          <div style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '8px',
            padding: '16px',
            background: 'var(--bg-subtle)',
            borderRadius: '16px',
            border: '1px solid var(--border-medium)'
          }}>
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '64px',
              minHeight: '64px', height: 'auto',
              borderRadius: '16px',
              background: '#fff',
              boxShadow: 'var(--shadow-md)',
              border: '1px solid var(--border-medium)'
            }}>
              <EmojiIcon icon={locStorageIcon} size={40} />
            </div>
            <span style={{ fontSize: '14px', color: 'var(--text-secondary)', fontWeight: '700' }}>현재 선택됨</span>
          </div>

          {/* 활성화된 전체 아이콘 영역 */}
          {visibleStorageIcons.length > 0 ? (
            <div>
              <div style={{ 
                display: 'grid', 
                gridTemplateColumns: 'repeat(5, 1fr)', 
                gap: '8px',
                maxHeight: '320px',
                overflowY: 'auto',
                padding: '4px'
              }}>
                {visibleStorageIcons.map(path => (
                  <button
                    key={path}
                    type="button"
                    onClick={() => {
                      setLocStorageIcon(path);
                      setIsStorageIconSheetOpen(false);
                    }}
                    style={{
                      border: locStorageIcon === path ? '2px solid var(--toss-blue)' : '1px solid var(--border-medium)',
                      background: locStorageIcon === path ? 'var(--toss-blue-light)' : '#fff',
                      borderRadius: '12px',
                      minHeight: '56px', height: 'auto',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      transition: 'all var(--transition-fast)'
                    }}
                  >
                    <EmojiIcon icon={path} size={28} />
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div style={{ padding: '24px 16px', background: 'var(--bg-subtle)', borderRadius: '12px', border: '1px solid var(--border-medium)', textAlign: 'center' }}>
              <span style={{ fontSize: '14px', color: 'var(--text-secondary)', display: 'block', lineHeight: '1.5' }}>
                선택 가능한 아이콘이 없습니다.<br/>
                설정 ➔ [노출 아이콘 관리]에서 노출할 아이콘을 활성화해 주세요.
              </span>
            </div>
          )}
        </div>
      </BottomSheet>

      {/* 4. 보관위치 수정 바텀시트 모달 */}
      <BottomSheet
        isOpen={isEditLocationSheetOpen}
        onClose={() => {
          if (!isSavingLocEdit) {
            setIsEditLocationSheetOpen(false);
          }
        }}
        title={
          editLocType === 'space' ? '공간 수정' :
          editLocType === 'storage' ? '수납처 수정' : '세부위치 수정'
        }
      >
        <form onSubmit={handleSaveLocationEdit} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">이름 *</label>
            <input 
              type="text" 
              className="input-text"
              placeholder={
                editLocType === 'space' ? '예: 드레스룸, 베란다' :
                editLocType === 'storage' ? '예: 옷장 행거, 싱크대 상부장' : '예: 세 번째 칸, 아래 서랍'
              }
              value={editLocName}
              onChange={(e) => setEditLocName(e.target.value)}
              required
            />
          </div>

          {/* 공간일 때만 아이콘 선택 UI */}
          {editLocType === 'space' && (
            <div>
              <label className="form-label">아이콘 선택</label>
              <div 
                onClick={() => {
                  setIsEditSpaceIconSheetOpen(true);
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  padding: '12px 16px',
                  background: 'var(--bg-subtle)',
                  borderRadius: '12px',
                  border: '1px solid var(--border-medium)',
                  cursor: 'pointer',
                  transition: 'all var(--transition-fast)'
                }}
                onMouseEnter={(e) => e.currentTarget.style.background = 'var(--border-subtle)'}
                onMouseLeave={(e) => e.currentTarget.style.background = 'var(--bg-subtle)'}
              >
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: '42px',
                  minHeight: '42px', height: 'auto',
                  borderRadius: '10px',
                  background: '#fff',
                  boxShadow: '0 2px 6px rgba(0,0,0,0.04)',
                  border: '1px solid var(--border-medium)'
                }}>
                  <EmojiIcon icon={editLocIcon} size={26} />
                </div>
                <div style={{ flex: 1 }}>
                  <span style={{ fontSize: '14px', fontWeight: '700', color: 'var(--text-primary)', display: 'block' }}>아이콘 변경</span>
                  <span style={{ fontSize: '12px', color: 'var(--text-tertiary)' }}>눌러서 이쁜 아이콘이나 이모지를 선택하세요.</span>
                </div>
                <ChevronRight size={16} color="var(--text-tertiary)" />
              </div>
            </div>
          )}

          {/* 수납처/세부위치일 때만 사진 업로드 UI */}
          {editLocType === 'storage' && (
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" style={{ fontSize: '14px' }}>수납처 사진 등록/변경</label>
              {editLocImagePreview ? (
                <div 
                  onClick={() => setImagePickerTarget('editStorage')}
                  style={{ position: 'relative', width: '100%', minHeight: '240px', height: 'auto', borderRadius: 'var(--radius-sm)', overflow: 'hidden', cursor: 'pointer' }}
                >
                  <img 
                    src={editLocImagePreview} 
                    alt="preview" 
                    onClick={() => setImagePickerTarget('editStorage')}
                    style={{ width: '100%', height: '100%', objectFit: 'contain', background: '#f8f9fa' }} 
                  />
                  <div 
                    onClick={() => setImagePickerTarget('editStorage')}
                    style={{
                      position: 'absolute',
                      bottom: 0,
                      left: 0,
                      right: 0,
                      background: 'rgba(0,0,0,0.5)',
                      color: '#fff',
                      fontSize: '12px',
                      textAlign: 'center',
                      padding: '4px 0',
                      fontWeight: 'bold',
                      pointerEvents: 'none'
                    }}
                  >
                    사진 터치하여 변경
                  </div>
                  <button 
                    type="button" 
                    onClick={(e) => { e.stopPropagation(); setEditLocImageFile(null); setEditLocImagePreview(null); }}
                    style={{ position: 'absolute', top: '8px', right: '8px', background: 'rgba(0,0,0,0.6)', border: 'none', borderRadius: '50%', width: '28px', height: '28px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', zIndex: 2 }}
                  >
                    <X size={14} color="#fff" />
                  </button>
                  {isPhotoChanged && (
                    <button 
                      type="button" 
                      onClick={(e) => { e.stopPropagation(); setEditLocImageFile(null); setEditLocImagePreview(editLocOriginalImagePreview); }}
                      style={{ position: 'absolute', top: '44px', right: '8px', background: 'rgba(0,0,0,0.6)', border: 'none', borderRadius: '50%', width: '28px', height: '28px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', zIndex: 2 }}
                      title="이전 사진으로 복귀"
                    >
                      <RotateCcw size={14} color="#fff" />
                    </button>
                  )}
                </div>
              ) : (
                <div 
                  onClick={() => setImagePickerTarget('editStorage')}
                  style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '80px', height: 'auto', border: '2px dashed var(--border-medium)', borderRadius: 'var(--radius-sm)', cursor: 'pointer', gap: '6px', background: 'var(--bg-subtle)' }}
                >
                  <Camera size={20} color="var(--text-tertiary)" />
                  <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>수납처 사진 등록 (카메라 촬영 / 앨범 선택)</span>
                </div>
              )}
              {editLocImagePreview === null && editLocOriginalImagePreview !== null && (
                <div style={{ marginTop: '8px', display: 'flex', justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    onClick={() => { setEditLocImageFile(null); setEditLocImagePreview(editLocOriginalImagePreview); }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                      fontSize: '14px',
                      color: 'var(--toss-blue)',
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      padding: '4px 8px',
                      fontWeight: '600'
                    }}
                  >
                    <RotateCcw size={12} />
                    이전 사진으로 복귀
                  </button>
                </div>
              )}
            </div>
          )}

          {editLocType === 'section' && (
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" style={{ fontSize: '14px' }}>세부위치 사진 등록/변경</label>
              {editLocImagePreview ? (
                <div 
                  onClick={() => setImagePickerTarget('editSection')}
                  style={{ position: 'relative', width: '100%', minHeight: '240px', height: 'auto', borderRadius: 'var(--radius-sm)', overflow: 'hidden', cursor: 'pointer' }}
                >
                  <img 
                    src={editLocImagePreview} 
                    alt="preview" 
                    onClick={() => setImagePickerTarget('editSection')}
                    style={{ width: '100%', height: '100%', objectFit: 'contain', background: '#f8f9fa' }} 
                  />
                  <div 
                    onClick={() => setImagePickerTarget('editSection')}
                    style={{
                      position: 'absolute',
                      bottom: 0,
                      left: 0,
                      right: 0,
                      background: 'rgba(0,0,0,0.5)',
                      color: '#fff',
                      fontSize: '12px',
                      textAlign: 'center',
                      padding: '4px 0',
                      fontWeight: 'bold',
                      pointerEvents: 'none'
                    }}
                  >
                    사진 터치하여 변경
                  </div>
                  <button 
                    type="button" 
                    onClick={(e) => { e.stopPropagation(); setEditLocImageFile(null); setEditLocImagePreview(null); }}
                    style={{ position: 'absolute', top: '8px', right: '8px', background: 'rgba(0,0,0,0.6)', border: 'none', borderRadius: '50%', width: '28px', height: '28px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', zIndex: 2 }}
                  >
                    <X size={14} color="#fff" />
                  </button>
                  {isPhotoChanged && (
                    <button 
                      type="button" 
                      onClick={(e) => { e.stopPropagation(); setEditLocImageFile(null); setEditLocImagePreview(editLocOriginalImagePreview); }}
                      style={{ position: 'absolute', top: '44px', right: '8px', background: 'rgba(0,0,0,0.6)', border: 'none', borderRadius: '50%', width: '28px', height: '28px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', zIndex: 2 }}
                      title="이전 사진으로 복귀"
                    >
                      <RotateCcw size={14} color="#fff" />
                    </button>
                  )}
                </div>
              ) : (
                <div 
                  onClick={() => setImagePickerTarget('editSection')}
                  style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '80px', height: 'auto', border: '2px dashed var(--border-medium)', borderRadius: 'var(--radius-sm)', cursor: 'pointer', gap: '6px', background: 'var(--bg-subtle)' }}
                >
                  <Camera size={20} color="var(--text-tertiary)" />
                  <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>세부위치 사진 등록 (카메라 촬영 / 앨범 선택)</span>
                </div>
              )}
              {editLocImagePreview === null && editLocOriginalImagePreview !== null && (
                <div style={{ marginTop: '8px', display: 'flex', justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    onClick={() => { setEditLocImageFile(null); setEditLocImagePreview(editLocOriginalImagePreview); }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                      fontSize: '14px',
                      color: 'var(--toss-blue)',
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      padding: '4px 8px',
                      fontWeight: '600'
                    }}
                  >
                    <RotateCcw size={12} />
                    이전 사진으로 복귀
                  </button>
                </div>
              )}
            </div>
          )}

          <div style={{ display: 'flex', gap: '8px', marginTop: '10px' }}>
            <button 
              type="submit" 
              className="btn-primary" 
              disabled={isSavingLocEdit}
              style={{ flex: 1, minHeight: '56px', height: 'auto' }}
            >
              {isSavingLocEdit ? (
                <>
                  <Loader2 className="animate-spin" size={18} />
                  저장 중...
                </>
              ) : (
                '수정 완료'
              )}
            </button>
            <button 
              type="button"
              className="btn-secondary"
              onClick={() => setIsEditLocationSheetOpen(false)}
              disabled={isSavingLocEdit}
              style={{ flex: 1, minHeight: '56px', height: 'auto' }}
            >
              취소
            </button>
          </div>
        </form>
      </BottomSheet>

      {/* 5-2. 수정용 공간 아이콘 선택 바텀시트 모달 */}
      <BottomSheet
        isOpen={isEditSpaceIconSheetOpen}
        onClose={() => setIsEditSpaceIconSheetOpen(false)}
        title="공간 아이콘 선택"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* 큰 미리보기 */}
          <div style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '8px',
            padding: '16px',
            background: 'var(--bg-subtle)',
            borderRadius: '16px',
            border: '1px solid var(--border-medium)'
          }}>
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '64px',
              minHeight: '64px', height: 'auto',
              borderRadius: '16px',
              background: '#fff',
              boxShadow: 'var(--shadow-md)',
              border: '1px solid var(--border-medium)'
            }}>
              <EmojiIcon icon={editLocIcon} size={40} />
            </div>
            <span style={{ fontSize: '14px', color: 'var(--text-secondary)', fontWeight: '700' }}>현재 선택됨</span>
          </div>

          {/* 활성화된 전체 아이콘 영역 */}
          {visibleSpaceIcons.length > 0 ? (
            <div>
              <div style={{ 
                display: 'grid', 
                gridTemplateColumns: 'repeat(5, 1fr)', 
                gap: '8px',
                maxHeight: '320px',
                overflowY: 'auto',
                padding: '4px'
              }}>
                {visibleSpaceIcons.map(path => (
                  <button
                    key={path}
                    type="button"
                    onClick={() => {
                      setEditLocIcon(path);
                      setIsEditSpaceIconSheetOpen(false);
                    }}
                    style={{
                      border: editLocIcon === path ? '2px solid var(--toss-blue)' : '1px solid var(--border-medium)',
                      background: editLocIcon === path ? 'var(--toss-blue-light)' : '#fff',
                      borderRadius: '12px',
                      minHeight: '56px', height: 'auto',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      transition: 'all var(--transition-fast)'
                    }}
                  >
                    <EmojiIcon icon={path} size={28} />
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div style={{ padding: '24px 16px', background: 'var(--bg-subtle)', borderRadius: '12px', border: '1px solid var(--border-medium)', textAlign: 'center' }}>
              <span style={{ fontSize: '14px', color: 'var(--text-secondary)', display: 'block', lineHeight: '1.5' }}>
                선택 가능한 아이콘이 없습니다.
              </span>
            </div>
          )}
        </div>
      </BottomSheet>

      {/* 6-2. 수정용 수납처 아이콘 선택 바텀시트 모달 */}
      <BottomSheet
        isOpen={isEditStorageIconSheetOpen}
        onClose={() => setIsEditStorageIconSheetOpen(false)}
        title="수납처 아이콘 선택"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* 큰 미리보기 */}
          <div style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '8px',
            padding: '16px',
            background: 'var(--bg-subtle)',
            borderRadius: '16px',
            border: '1px solid var(--border-medium)'
          }}>
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '64px',
              minHeight: '64px', height: 'auto',
              borderRadius: '16px',
              background: '#fff',
              boxShadow: 'var(--shadow-md)',
              border: '1px solid var(--border-medium)'
            }}>
              <EmojiIcon icon={editLocIcon} size={40} />
            </div>
            <span style={{ fontSize: '14px', color: 'var(--text-secondary)', fontWeight: '700' }}>현재 선택됨</span>
          </div>

          {/* 활성화된 전체 아이콘 영역 */}
          {visibleStorageIcons.length > 0 ? (
            <div>
              <div style={{ 
                display: 'grid', 
                gridTemplateColumns: 'repeat(5, 1fr)', 
                gap: '8px',
                maxHeight: '320px',
                overflowY: 'auto',
                padding: '4px'
              }}>
                {visibleStorageIcons.map(path => (
                  <button
                    key={path}
                    type="button"
                    onClick={() => {
                      setEditLocIcon(path);
                      setIsEditStorageIconSheetOpen(false);
                    }}
                    style={{
                      border: editLocIcon === path ? '2px solid var(--toss-blue)' : '1px solid var(--border-medium)',
                      background: editLocIcon === path ? 'var(--toss-blue-light)' : '#fff',
                      borderRadius: '12px',
                      minHeight: '56px', height: 'auto',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      transition: 'all var(--transition-fast)'
                    }}
                  >
                    <EmojiIcon icon={path} size={28} />
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div style={{ padding: '24px 16px', background: 'var(--bg-subtle)', borderRadius: '12px', border: '1px solid var(--border-medium)', textAlign: 'center' }}>
              <span style={{ fontSize: '14px', color: 'var(--text-secondary)', display: 'block', lineHeight: '1.5' }}>
                선택 가능한 아이콘이 없습니다.
              </span>
            </div>
          )}
        </div>
      </BottomSheet>

      {/* =========================================================================
          [7. 수납처 상세 정보 바텀시트] [물건 상세 정보]와 동일한 바텀시트 구조로 통일
         ========================================================================= */}
      <BottomSheet
        isOpen={!!previewStorage}
        onClose={() => setPreviewStorage(null)}
        title="수납처 상세 정보"
      >
        {previewStorage && (() => {
          const parentSpace = spaces.find(s => s.id === previewStorage.space_id);
          const childSections = sections.filter(sec => sec.storage_id === previewStorage.id);
          const childSectionIds = new Set(childSections.map(sec => sec.id));
          const childItemsCount = items.filter(item => childSectionIds.has(item.section_id)).length;

          return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {/* 대표 이미지 영역 (물건 상세 정보 디자인 통일) */}
              {previewStorage.image_url ? (
                <img 
                  src={previewStorage.image_url} 
                  alt={previewStorage.name} 
                  style={{ width: '100%', minHeight: '220px', maxHeight: '340px', height: 'auto', borderRadius: 'var(--radius-md)', objectFit: 'contain', background: '#f8f9fa' }} 
                />
              ) : (
                <div style={{ width: '100%', minHeight: '140px', height: 'auto', borderRadius: 'var(--radius-md)', background: 'var(--toss-blue-light)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '8px', padding: '24px 0' }}>
                  <EmojiIcon icon={previewStorage.icon || '📦'} size={52} />
                  <span style={{ fontSize: '16px', color: 'var(--text-tertiary)' }}>등록된 사진이 없습니다</span>
                </div>
              )}

              {/* 수납처 이름 및 설명 */}
              <div>
                <h2 className="h2-title" style={{ fontSize: '26px', margin: '0 0 4px', fontWeight: '800', color: 'var(--text-primary)', wordBreak: 'break-all' }}>
                  {previewStorage.name}
                </h2>
                <p className="body-desc" style={{ color: 'var(--text-secondary)', margin: 0, fontSize: '14px' }}>
                  2단계 수납처
                </p>
              </div>

              {/* 보관 위치 경로 (Breadcrumb Card) */}
              <div style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border-medium)', borderRadius: 'var(--radius-sm)', padding: '14px' }}>
                <div className="text-small" style={{ marginBottom: '6px', fontWeight: '600' }}>보관 위치</div>
                <div style={{ fontSize: '18px', fontWeight: 'bold', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                  {parentSpace && (
                    <>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <EmojiIcon icon={parentSpace.icon} size={18} /> {parentSpace.name}
                      </span>
                      <span style={{ color: 'var(--text-tertiary)', fontWeight: 'normal' }}>&gt;</span>
                    </>
                  )}
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: 'var(--toss-blue)' }}>
                    {previewStorage.image_url ? (
                      <img src={previewStorage.image_url} alt={previewStorage.name} style={{ width: '20px', height: '20px', borderRadius: '4px', objectFit: 'contain', background: '#f8f9fa', flexShrink: 0 }} />
                    ) : (
                      <EmojiIcon icon={previewStorage.icon || '📦'} size={18} />
                    )}
                    {previewStorage.name}
                  </span>
                </div>
              </div>

              {/* 보관 현황 요약 정보 */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderTop: '1px solid var(--border-subtle)', borderBottom: '1px solid var(--border-subtle)', padding: '14px 0' }}>
                <span style={{ fontSize: '17px', fontWeight: '600', color: 'var(--text-secondary)' }}>보관 현황</span>
                <span style={{ fontSize: '17px', fontWeight: '700', color: 'var(--text-primary)' }}>
                  세부위치 {childSections.length}개 · 물건 {childItemsCount}개
                </span>
              </div>

              {/* 하단 닫기 버튼 */}
              <div style={{ display: 'flex', gap: '10px', marginTop: '4px' }}>
                <button 
                  type="button" 
                  onClick={() => setPreviewStorage(null)} 
                  className="btn-primary"
                  style={{ width: '100%', minHeight: '48px', height: 'auto', padding: 0 }}
                >
                  확인
                </button>
              </div>
            </div>
          );
        })()}
      </BottomSheet>

      {/* =========================================================================
          [8. 세부위치 상세 정보 바텀시트] 수납처 상세 정보와 동일한 구조
         ========================================================================= */}
      <BottomSheet
        isOpen={!!previewSection}
        onClose={() => setPreviewSection(null)}
        title="세부위치 상세 정보"
      >
        {previewSection && (() => {
          const parentStorage = storages.find(st => st.id === previewSection.storage_id);
          const parentSpace = parentStorage ? spaces.find(s => s.id === parentStorage.space_id) : null;
          const childItems = items.filter(item => item.section_id === previewSection.id);

          return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {/* 대표 이미지 영역 */}
              {previewSection.image_url ? (
                <img 
                  src={previewSection.image_url} 
                  alt={previewSection.name} 
                  style={{ width: '100%', minHeight: '220px', maxHeight: '340px', height: 'auto', borderRadius: 'var(--radius-md)', objectFit: 'contain', background: '#f8f9fa' }} 
                />
              ) : (
                <div style={{ width: '100%', minHeight: '140px', height: 'auto', borderRadius: 'var(--radius-md)', background: 'var(--toss-blue-light)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '8px', padding: '24px 0' }}>
                  <EmojiIcon icon={previewSection.icon || '📍'} size={52} />
                  <span style={{ fontSize: '16px', color: 'var(--text-tertiary)' }}>등록된 사진이 없습니다</span>
                </div>
              )}

              {/* 세부위치 이름 및 설명 */}
              <div>
                <h2 className="h2-title" style={{ fontSize: '26px', margin: '0 0 4px', fontWeight: '800', color: 'var(--text-primary)', wordBreak: 'break-all' }}>
                  {previewSection.name}
                </h2>
                <p className="body-desc" style={{ color: 'var(--text-secondary)', margin: 0, fontSize: '14px' }}>
                  3단계 세부 위치
                </p>
              </div>

              {/* 보관 위치 경로 (Breadcrumb Card) */}
              <div style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border-medium)', borderRadius: 'var(--radius-sm)', padding: '14px' }}>
                <div className="text-small" style={{ marginBottom: '6px', fontWeight: '600' }}>보관 위치</div>
                <div style={{ fontSize: '18px', fontWeight: 'bold', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                  {parentSpace && (
                    <>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <EmojiIcon icon={parentSpace.icon} size={18} /> {parentSpace.name}
                      </span>
                      <span style={{ color: 'var(--text-tertiary)', fontWeight: 'normal' }}>&gt;</span>
                    </>
                  )}
                  {parentStorage && (
                    <>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        {parentStorage.image_url ? (
                          <img src={parentStorage.image_url} alt={parentStorage.name} style={{ width: '20px', height: '20px', borderRadius: '4px', objectFit: 'contain', background: '#f8f9fa', flexShrink: 0 }} />
                        ) : (
                          <EmojiIcon icon={parentStorage.icon || '📦'} size={18} />
                        )}
                        {parentStorage.name}
                      </span>
                      <span style={{ color: 'var(--text-tertiary)', fontWeight: 'normal' }}>&gt;</span>
                    </>
                  )}
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: 'var(--toss-blue)' }}>
                    {previewSection.image_url ? (
                      <img src={previewSection.image_url} alt={previewSection.name} style={{ width: '20px', height: '20px', borderRadius: '4px', objectFit: 'contain', background: '#f8f9fa', flexShrink: 0 }} />
                    ) : (
                      <EmojiIcon icon={previewSection.icon || '📍'} size={18} />
                    )}
                    {previewSection.name}
                  </span>
                </div>
              </div>

              {/* 보관 현황 요약 정보 */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderTop: '1px solid var(--border-subtle)', borderBottom: '1px solid var(--border-subtle)', padding: '14px 0' }}>
                <span style={{ fontSize: '17px', fontWeight: '600', color: 'var(--text-secondary)' }}>보관 현황</span>
                <span style={{ fontSize: '17px', fontWeight: '700', color: 'var(--text-primary)' }}>
                  보관된 물건 {childItems.length}개
                </span>
              </div>

              {/* 하단 닫기 버튼 */}
              <div style={{ display: 'flex', gap: '10px', marginTop: '4px' }}>
                <button 
                  type="button" 
                  onClick={() => setPreviewSection(null)} 
                  className="btn-primary"
                  style={{ width: '100%', minHeight: '48px', height: 'auto', padding: 0 }}
                >
                  확인
                </button>
              </div>
            </div>
          );
        })()}
      </BottomSheet>
      <ImagePickerBottomSheet
        isOpen={imagePickerTarget !== null}
        onClose={() => setImagePickerTarget(null)}
        onImageSelected={handleImageSelected}
        title={
          imagePickerTarget === 'storage' || imagePickerTarget === 'editStorage'
            ? '수납처 사진 등록'
            : '세부위치 사진 등록'
        }
        subtitle="카메라로 직접 촬영하거나 사진 앨범에서 선택해 주세요"
      />

      {/* 8. 앱 평가 및 리뷰 작성 바텀시트 */}
      <BottomSheet
        isOpen={isReviewSheetOpen}
        onClose={() => setIsReviewSheetOpen(false)}
        title="앱 평가 및 응원하기"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', paddingBottom: '10px' }}>
          {/* 상단 별점 선택 섹션 */}
          <div style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '10px',
            background: 'var(--bg-subtle)',
            padding: '18px 16px',
            borderRadius: '16px',
            border: '1px solid var(--border-medium)'
          }}>
            <span style={{ fontSize: '13px', fontWeight: '600', color: 'var(--text-secondary)' }}>
              '아 찾았다!' 사용 경험은 어떠셨나요?
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => {
                    triggerHaptic('tickMedium');
                    setReviewRating(star);
                  }}
                  style={{
                    background: 'none',
                    border: 'none',
                    padding: '4px',
                    cursor: 'pointer',
                    transform: star <= reviewRating ? 'scale(1.08)' : 'scale(1)',
                    transition: 'transform 0.15s ease'
                  }}
                >
                  <Star
                    size={34}
                    fill={star <= reviewRating ? '#f59e0b' : '#e5e7eb'}
                    color={star <= reviewRating ? '#d97706' : '#d1d5db'}
                  />
                </button>
              ))}
            </div>
            <div style={{ fontSize: '13.5px', fontWeight: '700', color: reviewRating >= 4 ? 'var(--toss-blue)' : 'var(--text-secondary)', marginTop: '2px', textAlign: 'center' }}>
              {reviewRating === 5 && '⭐⭐⭐⭐⭐ 최고예요! 개발팀에 큰 힘이 됩니다 ❤️'}
              {reviewRating === 4 && '⭐⭐⭐⭐ 좋아요! 더 편리하게 발전하겠습니다 😊'}
              {reviewRating === 3 && '⭐⭐⭐ 보통이에요. 더 나은 앱이 되도록 노력할게요!'}
              {reviewRating === 2 && '⭐⭐ 아쉬워요. 부족한 점을 적극 개선하겠습니다!'}
              {reviewRating === 1 && '⭐ 많이 아쉬워요. 소중한 의견을 들려주세요 💬'}
            </div>
          </div>

          {/* 만족 키워드 칩 (빠른 선택) */}
          <div>
            <span style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: 'var(--text-secondary)', marginBottom: '8px' }}>
              어떤 점이 좋으셨나요? (선택)
            </span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              {[
                '🔍 물건 찾기가 빨라요',
                '📦 직관적인 공간/수납처 정리',
                '⚡ 빠른 1초 복구/기기변경',
                '✨ 깔끔하고 사용하기 편해요',
                '💡 유통기한 알림이 유용해요'
              ].map((tag) => {
                const isSelected = selectedReviewTags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => {
                      triggerHaptic('tap');
                      setSelectedReviewTags(prev => 
                        prev.includes(tag) ? prev.filter(t => t !== tag) : [...prev, tag]
                      );
                    }}
                    style={{
                      background: isSelected ? 'var(--toss-blue-light)' : '#fff',
                      border: isSelected ? '1.5px solid var(--toss-blue)' : '1px solid var(--border-medium)',
                      color: isSelected ? 'var(--toss-blue)' : 'var(--text-secondary)',
                      borderRadius: '20px',
                      padding: '7px 12px',
                      fontSize: '12.5px',
                      fontWeight: isSelected ? '700' : '500',
                      cursor: 'pointer',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 피드백 / 응원의 한마디 텍스트 영역 */}
          <div>
            <span style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: 'var(--text-secondary)', marginBottom: '8px' }}>
              응원의 한마디나 바라는 점 (선택)
            </span>
            <textarea
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              placeholder="예: 집안 물건 찾기가 정말 편해졌어요! 앞으로도 좋은 업데이트 부탁드립니다."
              rows={3}
              className="input-text"
              style={{
                width: '100%',
                boxSizing: 'border-box',
                resize: 'none',
                fontSize: '13.5px',
                padding: '10px 12px',
                borderRadius: '12px',
                lineHeight: '1.45'
              }}
            />
          </div>

          {/* 제출 버튼 */}
          <button
            type="button"
            onClick={async () => {
              triggerHaptic('success');
              try {
                localStorage.setItem('wii_user_rating', reviewRating.toString());
                localStorage.setItem('wii_user_review_comment', reviewComment.trim());
                localStorage.setItem('wii_user_review_submitted_at', new Date().toISOString());

                // 토스 분석 전환 이벤트 전송
                await trackEvent('user_review_submitted', {
                  rating: reviewRating,
                  comment_length: reviewComment.trim().length,
                  tags: selectedReviewTags.join(','),
                });

                // 토스 네이티브 인앱 리뷰도 백그라운드에서 시도 (라이브 환경 지원)
                if (reviewRating >= 4) {
                  requestInAppReview('user_manual_sheet_submit', true).catch(() => {});
                }
              } catch (e) {
                console.warn('[Review] Submit review error:', e);
              }

              setIsReviewSheetOpen(false);
              showToast('⭐ 소중한 평가와 응원 감사합니다! 더 좋은 앱으로 발전하겠습니다.', 2800, 'success');
            }}
            className="btn-primary"
            style={{
              width: '100%',
              minHeight: '46px',
              height: 'auto',
              fontSize: '15px',
              fontWeight: '700',
              marginTop: '4px'
            }}
          >
            평가 및 리뷰 등록하기
          </button>
        </div>
      </BottomSheet>

      {/* 9. 공장 초기화 위험한 실행 경고 확인 바텀시트 */}
      <BottomSheet
        isOpen={isResetConfirmSheetOpen}
        onClose={() => setIsResetConfirmSheetOpen(false)}
        title="위험한 실행 경고 확인"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', paddingBottom: '10px' }}>
          {/* 경고 박스 */}
          <div style={{
            background: 'rgba(239, 68, 68, 0.08)',
            border: '1.5px solid rgba(239, 68, 68, 0.25)',
            borderRadius: '16px',
            padding: '16px',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--accent-red)' }}>
              <AlertTriangle size={20} />
              <span style={{ fontSize: '15px', fontWeight: '800' }}>주의: 데이터 완전 초기화</span>
            </div>
            <p style={{ fontSize: '13.5px', color: 'var(--text-primary)', margin: 0, lineHeight: '1.5' }}>
              공장 초기화를 진행하면 기기의 모든 저장소 캐시와 보관소 연동 세션이 삭제되며 처음 상태로 되돌아갑니다.
            </p>
            <p style={{ fontSize: '12.5px', color: 'var(--text-secondary)', margin: 0, lineHeight: '1.4' }}>
              ※ 기존 보관소의 <strong>[고유 복구 코드]</strong>를 미리 저장해 두지 않은 경우, 기존 물건과 공간 데이터를 다시는 복원할 수 없습니다.
            </p>
          </div>

          {/* 호칭 입력 확인 안내 */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <span style={{ fontSize: '13.5px', color: 'var(--text-primary)', lineHeight: '1.4' }}>
              오작동 및 실수 방지를 위해, 계속 진행하시려면 현재 내 호칭(<strong style={{ color: 'var(--accent-red)', fontWeight: '800' }}>{myNickname || '소유자'}</strong>)을 아래 입력창에 정확히 입력해 주세요.
            </span>
            <input
              type="text"
              value={resetNicknameInput}
              onChange={(e) => setResetNicknameInput(e.target.value)}
              placeholder={`"${myNickname || '소유자'}" 입력`}
              className="input-text"
              style={{
                fontSize: '14.5px',
                fontWeight: '600',
                padding: '10px 14px',
                minHeight: '44px',
                height: '44px',
                borderRadius: '10px',
                border: '1.5px solid var(--border-medium)'
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && resetNicknameInput.trim()) {
                  handleExecuteResetConfirm();
                }
              }}
            />
          </div>

          {/* 하단 버튼 그룹 */}
          <div style={{ display: 'flex', gap: '10px', marginTop: '6px' }}>
            <button
              type="button"
              onClick={() => setIsResetConfirmSheetOpen(false)}
              className="btn-secondary"
              style={{
                flex: 1,
                minHeight: '46px',
                height: 'auto',
                fontSize: '14.5px',
                fontWeight: '600',
                margin: 0
              }}
            >
              취소
            </button>
            <button
              type="button"
              onClick={handleExecuteResetConfirm}
              disabled={!resetNicknameInput.trim()}
              className="btn-primary"
              style={{
                flex: 1.4,
                minHeight: '46px',
                height: 'auto',
                fontSize: '14.5px',
                fontWeight: '700',
                background: 'var(--accent-red)',
                borderColor: 'var(--accent-red)',
                color: '#fff',
                margin: 0,
                opacity: resetNicknameInput.trim() ? 1 : 0.5
              }}
            >
              호칭 확인 및 초기화
            </button>
          </div>
        </div>
      </BottomSheet>

      {/* 가족 멤버 권한 설정 바텀시트 */}
      <BottomSheet
        isOpen={Boolean(roleEditTarget)}
        onClose={() => setRoleEditTarget(null)}
        title={`${roleEditTarget?.user_name || '멤버'} 님 권한 설정`}
        autoHeight
      >
        {roleEditTarget && myOwnGroup && (() => {
          const isCurrentViewer = roleEditTarget.role === 'viewer';
          const handlePickRole = async (nextRole: 'viewer' | 'editor') => {
            if (isSyncing) return;
            const memberName = roleEditTarget.user_name || '해당 멤버';
            const nextLabel = nextRole === 'viewer' ? '보기 전용' : '공동 편집';
            if ((nextRole === 'viewer' && isCurrentViewer) || (nextRole === 'editor' && !isCurrentViewer)) {
              setRoleEditTarget(null);
              return;
            }
            triggerHaptic('tap');
            try {
              setIsSyncing(true);
              await updateMemberRole(myOwnGroup.id, roleEditTarget.user_id || roleEditTarget.id, nextRole);
              const updated = await dbService.groups.listMembers(myOwnGroup.id);
              setOwnerGroupMembers(updated);
              setRoleEditTarget(null);
              triggerHaptic('success');
              showToast(`"${memberName}" 님의 권한을 '${nextLabel}'으로 변경했어요.`, 2600, 'success');
            } catch (err: any) {
              console.error('[Role] Failed to update member role:', err);
              showToast('권한 변경에 실패했어요. 잠시 후 다시 시도해 주세요.', 2800, 'warning');
            } finally {
              setIsSyncing(false);
            }
          };

          return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', padding: '4px 0 12px 0' }}>
              <button
                type="button"
                disabled={isSyncing}
                onClick={() => handlePickRole('viewer')}
                style={{
                  textAlign: 'left',
                  padding: '14px 16px',
                  borderRadius: '14px',
                  border: isCurrentViewer ? '1.5px solid var(--toss-blue)' : '1px solid var(--border-medium)',
                  background: isCurrentViewer ? 'rgba(49, 130, 246, 0.05)' : '#fff',
                  cursor: isSyncing ? 'not-allowed' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '12px',
                }}
              >
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <span style={{ fontSize: '15px', fontWeight: '700', color: 'var(--text-primary)' }}>
                    👀 보기 전용
                  </span>
                  <span style={{ fontSize: '12.5px', color: 'var(--text-secondary)', lineHeight: '1.4' }}>
                    물건 조회·검색만 가능해요 (등록·수정·삭제 불가)
                  </span>
                </div>
                {isCurrentViewer && (
                  <div style={{
                    width: '24px',
                    height: '24px',
                    borderRadius: '50%',
                    background: 'var(--toss-blue)',
                    color: '#fff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}>
                    <Check size={14} strokeWidth={2.8} />
                  </div>
                )}
              </button>

              <button
                type="button"
                disabled={isSyncing}
                onClick={() => handlePickRole('editor')}
                style={{
                  textAlign: 'left',
                  padding: '14px 16px',
                  borderRadius: '14px',
                  border: !isCurrentViewer ? '1.5px solid var(--toss-blue)' : '1px solid var(--border-medium)',
                  background: !isCurrentViewer ? 'rgba(49, 130, 246, 0.05)' : '#fff',
                  cursor: isSyncing ? 'not-allowed' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '12px',
                }}
              >
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <span style={{ fontSize: '15px', fontWeight: '700', color: 'var(--text-primary)' }}>
                    ✏️ 공동 편집
                  </span>
                  <span style={{ fontSize: '12.5px', color: 'var(--text-secondary)', lineHeight: '1.4' }}>
                    물건 등록·수정·삭제 가능 (위치 삭제·영구 비우기는 소유자만)
                  </span>
                </div>
                {!isCurrentViewer && (
                  <div style={{
                    width: '24px',
                    height: '24px',
                    borderRadius: '50%',
                    background: 'var(--toss-blue)',
                    color: '#fff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}>
                    <Check size={14} strokeWidth={2.8} />
                  </div>
                )}
              </button>
            </div>
          );
        })()}
      </BottomSheet>
      {/* [Phase 3 Step 7] 상위 보관위치 삭제 시 하위 물건 보존 가드 바텀시트 (물건 선택·분배 이동 지원) */}
      <BottomSheet
        isOpen={Boolean(deleteGuardTarget)}
        onClose={closeDeleteGuard}
        title={deleteGuardStep === 'move' ? '물건 옮기고 위치 삭제' : '보관위치 삭제 옵션'}
      >
        {deleteGuardTarget && (() => {
          const { type, id, pathLabel } = deleteGuardTarget;
          const typeLabel = type === 'space' ? '공간' : type === 'storage' ? '수납처' : '세부 위치';
          const { storageCount, sectionCount, affectedSectionIds, affectedItems } = getAffectedScope(type, id);
          const itemCount = affectedItems.length;

          // 삭제 대상에 포함되지 않은 유효한 목표 세부위치 존재 여부
          const validTargetSections = sections.filter((sec) => !affectedSectionIds.includes(sec.id));
          const hasOtherDestination = validTargetSections.length > 0;

          if (deleteGuardStep === 'move' && itemCount > 0) {
            const isInvalidTarget = !moveTargetSectionId || affectedSectionIds.includes(moveTargetSectionId);
            const validSelectedIds = selectedMoveItemIds.filter((selId) =>
              affectedItems.some((it) => it.id === selId)
            );
            const isAllSelected = validSelectedIds.length === itemCount && itemCount > 0;
            const remainingAfterMoveIds = affectedItems
              .filter((it) => !validSelectedIds.includes(it.id))
              .map((it) => it.id);

            const toggleItemSelection = (itemId: string) => {
              triggerHaptic('tickWeak');
              setSelectedMoveItemIds((prev) =>
                prev.includes(itemId) ? prev.filter((x) => x !== itemId) : [...prev, itemId]
              );
            };

            const toggleSelectAll = () => {
              triggerHaptic('tickWeak');
              if (isAllSelected) {
                setSelectedMoveItemIds([]);
              } else {
                setSelectedMoveItemIds(affectedItems.map((it) => it.id));
              }
            };

            return (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', paddingBottom: '8px' }}>
                {/* 1. 옮길 물건 체크리스트 */}
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <span style={{ fontSize: '13.5px', fontWeight: '700', color: 'var(--text-primary)' }}>
                      남은 물건 ({validSelectedIds.length}/{itemCount} 선택)
                    </span>
                    <button
                      type="button"
                      onClick={toggleSelectAll}
                      style={{
                        border: 'none',
                        background: '#f1f5f9',
                        color: 'var(--text-secondary)',
                        fontSize: '12px',
                        fontWeight: '700',
                        padding: '4px 10px',
                        borderRadius: '8px',
                        cursor: 'pointer',
                      }}
                    >
                      {isAllSelected ? '전체 해제' : '전체 선택'}
                    </button>
                  </div>

                  <div style={{
                    maxHeight: '190px',
                    overflowY: 'auto',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '6px',
                    padding: '4px 2px',
                  }}>
                    {affectedItems.map((it) => {
                      const checked = validSelectedIds.includes(it.id);
                      return (
                        <button
                          key={`move-item-${it.id}`}
                          type="button"
                          onClick={() => toggleItemSelection(it.id)}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '10px',
                            padding: '8px 10px',
                            borderRadius: '11px',
                            border: checked ? '1.5px solid var(--toss-blue)' : '1px solid var(--border-light)',
                            background: checked ? 'rgba(49, 130, 246, 0.05)' : '#ffffff',
                            textAlign: 'left',
                            cursor: 'pointer',
                          }}
                        >
                          <div style={{
                            width: '20px',
                            height: '20px',
                            borderRadius: '6px',
                            border: checked ? 'none' : '1.5px solid #cbd5e1',
                            background: checked ? 'var(--toss-blue)' : '#ffffff',
                            color: '#ffffff',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                          }}>
                            {checked && <Check size={13} strokeWidth={3} />}
                          </div>
                          {it.image_url ? (
                            <img
                              src={it.image_url}
                              alt={it.name}
                              style={{ width: '30px', height: '30px', borderRadius: '6px', objectFit: 'cover', flexShrink: 0, background: '#f8fafc' }}
                            />
                          ) : (
                            <div style={{ width: '30px', height: '30px', borderRadius: '6px', background: 'var(--toss-blue-light)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '15px', flexShrink: 0 }}>
                              📦
                            </div>
                          )}
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontSize: '13.5px', fontWeight: '700', color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {it.name}
                              {it.quantity > 1 && (
                                <span style={{ fontSize: '11.5px', color: 'var(--text-tertiary)', marginLeft: '5px', fontWeight: '600' }}>
                                  x{it.quantity}
                                </span>
                              )}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  <div style={{ fontSize: '11.5px', color: 'var(--text-tertiary)', marginTop: '4px' }}>
                    💡 일부만 선택해 여러 위치로 나눠 옮길 수도 있어요.
                  </div>
                </div>

                {/* 2. 옮길 목표 위치 선택 (등록·수정과 동일한 EditLocationPicker) */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <EditLocationPicker
                    spaceId={moveTargetSpaceId}
                    storageId={moveTargetStorageId}
                    sectionId={moveTargetSectionId}
                    onChangeSpaceId={setMoveTargetSpaceId}
                    onChangeStorageId={setMoveTargetStorageId}
                    onChangeSectionId={setMoveTargetSectionId}
                    isExpanded={true}
                    onExpandedChange={() => {}}
                    alwaysExpanded={true}
                  />
                  {isInvalidTarget && (
                    <div style={{ fontSize: '12px', color: '#dc2626', textAlign: 'center', fontWeight: '600' }}>
                      삭제하려는 위치로는 옮길 수 없어요. 다른 위치를 선택해 주세요.
                    </div>
                  )}
                </div>

                {/* 3. 하단 액션 버튼 */}
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    disabled={isDeletingLocation}
                    onClick={() => setDeleteGuardStep('options')}
                    style={{
                      flex: 0.9,
                      padding: '13px',
                      borderRadius: '12px',
                      border: 'none',
                      background: '#f1f5f9',
                      color: 'var(--text-secondary)',
                      fontSize: '14px',
                      fontWeight: '700',
                      cursor: isDeletingLocation ? 'not-allowed' : 'pointer',
                    }}
                  >
                    이전으로
                  </button>
                  <button
                    type="button"
                    disabled={isDeletingLocation || validSelectedIds.length === 0 || isInvalidTarget}
                    onClick={() => {
                      if (isAllSelected) {
                        void handleConfirmLocationDelete('move', moveTargetSectionId);
                      } else {
                        void handlePartialMoveItems(remainingAfterMoveIds);
                      }
                    }}
                    style={{
                      flex: 1.8,
                      padding: '13px',
                      borderRadius: '12px',
                      border: 'none',
                      background: 'var(--toss-blue)',
                      color: '#ffffff',
                      fontSize: '14px',
                      fontWeight: '700',
                      cursor: isDeletingLocation || validSelectedIds.length === 0 || isInvalidTarget
                        ? 'not-allowed'
                        : 'pointer',
                      opacity: isDeletingLocation || validSelectedIds.length === 0 || isInvalidTarget
                        ? 0.5
                        : 1,
                    }}
                  >
                    {isDeletingLocation
                      ? '이동 중...'
                      : isAllSelected
                        ? `${validSelectedIds.length}개 옮기고 위치 삭제`
                        : `선택한 ${validSelectedIds.length}개 먼저 옮기기`}
                  </button>
                </div>
              </div>
            );
          }

          return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', paddingBottom: '8px' }}>
              {/* 영향 범위 요약 박스 */}
              <div style={{
                padding: '13px 14px',
                borderRadius: '14px',
                background: '#f8fafc',
                border: '1px solid var(--border-light)',
              }}>
                <div style={{ fontSize: '14.5px', fontWeight: '700', color: 'var(--text-primary)', marginBottom: '6px' }}>
                  "{pathLabel}" {typeLabel}
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '6px' }}>
                  {storageCount > 0 && (
                    <span style={{ fontSize: '12px', fontWeight: '700', color: '#475569', background: '#e2e8f0', padding: '2px 8px', borderRadius: '6px' }}>
                      수납처 {storageCount}개
                    </span>
                  )}
                  {sectionCount > 0 && (
                    <span style={{ fontSize: '12px', fontWeight: '700', color: '#475569', background: '#e2e8f0', padding: '2px 8px', borderRadius: '6px' }}>
                      세부위치 {sectionCount}개
                    </span>
                  )}
                  {itemCount > 0 && (
                    <span style={{ fontSize: '12px', fontWeight: '700', color: 'var(--toss-blue)', background: 'var(--toss-blue-light)', padding: '2px 8px', borderRadius: '6px' }}>
                      등록된 물건 {itemCount}개
                    </span>
                  )}
                </div>
                <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                  {itemCount > 0
                    ? '하위 물건을 다른 위치로 옮기거나 휴지통으로 보낸 뒤 안전하게 삭제할 수 있어요.'
                    : storageCount > 0 || sectionCount > 0
                      ? '등록된 물건은 없고 빈 하위 위치만 남아 있어요. 삭제된 위치는 복구되지 않아요.'
                      : '등록된 물건이 없는 빈 위치예요. 삭제된 위치는 복구되지 않아요.'}
                </div>
              </div>

              {itemCount > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {/* 옵션 1: 다른 위치로 선택·분배 이동 후 위치 삭제 (추천) */}
                  <button
                    type="button"
                    disabled={isDeletingLocation || !hasOtherDestination}
                    onClick={() => openMoveStepInDeleteGuard(affectedSectionIds, affectedItems.map((it) => it.id))}
                    style={{
                      textAlign: 'left',
                      padding: '14px 16px',
                      borderRadius: '14px',
                      border: !hasOtherDestination
                        ? '1px solid var(--border-light)'
                        : '1.5px solid var(--toss-blue)',
                      background: !hasOtherDestination
                        ? '#f8fafc'
                        : 'rgba(49, 130, 246, 0.05)',
                      opacity: !hasOtherDestination ? 0.55 : isDeletingLocation ? 0.65 : 1,
                      cursor: isDeletingLocation || !hasOtherDestination ? 'not-allowed' : 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '5px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span style={{ fontSize: '15px', fontWeight: '700', color: 'var(--text-primary)' }}>
                        📦 다른 위치로 옮기고 삭제
                      </span>
                      {hasOtherDestination && (
                        <span style={{
                          fontSize: '11px',
                          fontWeight: '700',
                          color: 'var(--toss-blue)',
                          background: 'var(--toss-blue-light)',
                          padding: '1px 6px',
                          borderRadius: '5px',
                        }}>
                          추천
                        </span>
                      )}
                    </div>
                    <span style={{ fontSize: '12.5px', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                      {!hasOtherDestination
                        ? '옮길 수 있는 다른 보관 위치가 없어요. 다른 위치를 먼저 만들거나 아래 휴지통 옵션을 이용해 주세요.'
                        : `물건 ${itemCount}개를 한 번에 옮기거나, 여러 위치로 나눠 옮긴 뒤 이 ${typeLabel}만 삭제해요.`}
                    </span>
                  </button>

                  {/* 옵션 2: 물건도 30일 휴지통으로 보내고 삭제 */}
                  <button
                    type="button"
                    disabled={isDeletingLocation}
                    onClick={() => handleConfirmLocationDelete('trash')}
                    style={{
                      textAlign: 'left',
                      padding: '14px 16px',
                      borderRadius: '14px',
                      border: '1px solid rgba(239, 68, 68, 0.3)',
                      background: 'rgba(239, 68, 68, 0.04)',
                      opacity: isDeletingLocation ? 0.65 : 1,
                      cursor: isDeletingLocation ? 'not-allowed' : 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '5px',
                    }}
                  >
                    <span style={{ fontSize: '15px', fontWeight: '700', color: '#dc2626' }}>
                      🗑️ 물건도 함께 30일 휴지통으로 보내고 삭제
                    </span>
                    <span style={{ fontSize: '12.5px', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                      {hasOtherDestination
                        ? `물건 ${itemCount}개를 30일 휴지통으로 보낸 뒤 위치를 삭제해요. 30일 내에 언제든 복원할 수 있어요.`
                        : `다른 보관 위치가 없어 마지막 위치 삭제 시 물건 ${itemCount}개도 함께 영구 삭제돼요.`}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={isDeletingLocation}
                    onClick={closeDeleteGuard}
                    style={{
                      width: '100%',
                      padding: '12px',
                      borderRadius: '12px',
                      border: 'none',
                      background: '#f1f5f9',
                      color: 'var(--text-secondary)',
                      fontSize: '14.5px',
                      fontWeight: '700',
                      cursor: isDeletingLocation ? 'not-allowed' : 'pointer',
                      marginTop: '2px',
                    }}
                  >
                    {isDeletingLocation ? '정리 중...' : '취소'}
                  </button>
                </div>
              ) : (
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    disabled={isDeletingLocation}
                    onClick={closeDeleteGuard}
                    style={{
                      flex: 1,
                      padding: '13px',
                      borderRadius: '12px',
                      border: 'none',
                      background: '#f1f5f9',
                      color: 'var(--text-secondary)',
                      fontSize: '14.5px',
                      fontWeight: '700',
                      cursor: isDeletingLocation ? 'not-allowed' : 'pointer',
                    }}
                  >
                    취소
                  </button>
                  <button
                    type="button"
                    disabled={isDeletingLocation}
                    onClick={() => handleConfirmLocationDelete('empty')}
                    style={{
                      flex: 1.4,
                      padding: '13px',
                      borderRadius: '12px',
                      border: 'none',
                      background: '#ef4444',
                      color: '#ffffff',
                      fontSize: '14.5px',
                      fontWeight: '700',
                      cursor: isDeletingLocation ? 'not-allowed' : 'pointer',
                      opacity: isDeletingLocation ? 0.65 : 1,
                    }}
                  >
                    {isDeletingLocation ? '삭제 중...' : storageCount > 0 || sectionCount > 0 ? '하위 빈 위치와 함께 삭제' : `${typeLabel} 삭제`}
                  </button>
                </div>
              )}
            </div>
          );
        })()}
      </BottomSheet>
      {/* [Phase 3 Step 10] 내 데이터 백업 내보내기(CSV/JSON) 바텀시트 */}
      <BottomSheet
        isOpen={isBackupSheetOpen}
        onClose={() => {
          if (!isExportingBackup) setIsBackupSheetOpen(false);
        }}
        title="데이터 백업 내보내기"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', paddingBottom: '8px' }}>
          {/* 현재 백업 대상 요약 */}
          <div style={{
            padding: '12px 14px',
            borderRadius: '14px',
            background: '#f8fafc',
            border: '1px solid var(--border-light)',
          }}>
            <div style={{ fontSize: '14px', fontWeight: '700', color: 'var(--text-primary)', marginBottom: '6px' }}>
              {activeGroup?.owner_name ? `${activeGroup.owner_name}님의 보관소` : '내 보관소'}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
              <span style={{ fontSize: '12px', fontWeight: '700', color: '#475569', background: '#e2e8f0', padding: '2px 8px', borderRadius: '6px' }}>
                공간 {spaces.length}곳
              </span>
              <span style={{ fontSize: '12px', fontWeight: '700', color: '#475569', background: '#e2e8f0', padding: '2px 8px', borderRadius: '6px' }}>
                수납처 {storages.length}개
              </span>
              <span style={{ fontSize: '12px', fontWeight: '700', color: '#475569', background: '#e2e8f0', padding: '2px 8px', borderRadius: '6px' }}>
                세부위치 {sections.length}개
              </span>
              <span style={{ fontSize: '12px', fontWeight: '700', color: 'var(--toss-blue)', background: 'var(--toss-blue-light)', padding: '2px 8px', borderRadius: '6px' }}>
                물건 {items.length}개
              </span>
            </div>
          </div>

          {!canManageStructure ? (
            <div style={{
              padding: '18px 16px',
              borderRadius: '14px',
              background: '#f8fafc',
              border: '1px solid var(--border-light)',
              textAlign: 'center',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '8px',
            }}>
              <span style={{ fontSize: '26px' }}>🔒</span>
              <div style={{ fontSize: '14.5px', fontWeight: '700', color: 'var(--text-primary)' }}>
                보관소 소유자 전용 기능이에요
              </div>
              <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)', lineHeight: 1.5, wordBreak: 'keep-all' }}>
                가족 공유 보관소의 전체 데이터 백업은 소유자만 내보낼 수 있어요.
                <br />
                화면 상단에서 <strong>내 보관소</strong>로 전환한 뒤 이용해 주세요.
              </div>
            </div>
          ) : (
            <>
              {/* 1. 엑셀/구글시트용 CSV 카드 */}
              <div style={{
                padding: '14px',
                borderRadius: '14px',
                border: '1px solid var(--border-medium)',
                background: '#ffffff',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
              }}>
                <div>
                  <div style={{ fontSize: '14.5px', fontWeight: '700', color: 'var(--text-primary)' }}>
                    📊 엑셀 · 스프레드시트용 (CSV)
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '3px', lineHeight: 1.4 }}>
                    한글 깨짐 방지(UTF-8 BOM) 포함 · 엑셀·구글시트에서 바로 열기
                  </div>
                </div>
                <button
                  type="button"
                  disabled={isExportingBackup}
                  onClick={() => void handleExportBackup('csv')}
                  style={{
                    width: '100%',
                    padding: '11px 12px',
                    borderRadius: '10px',
                    border: 'none',
                    background: 'var(--toss-blue-light)',
                    color: 'var(--toss-blue)',
                    fontSize: '13.5px',
                    fontWeight: '700',
                    cursor: isExportingBackup ? 'not-allowed' : 'pointer',
                    opacity: isExportingBackup ? 0.6 : 1,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                  }}
                >
                  <Download size={15} />
                  <span>{isExportingBackup ? '내보내는 중...' : 'CSV 파일 내보내기'}</span>
                </button>
              </div>

              {/* 2. 전체 구조 원본 JSON 카드 */}
              <div style={{
                padding: '14px',
                borderRadius: '14px',
                border: '1px solid var(--border-medium)',
                background: '#ffffff',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
              }}>
                <div>
                  <div style={{ fontSize: '14.5px', fontWeight: '700', color: 'var(--text-primary)' }}>
                    🗂️ 전체 구조 원본 (JSON)
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '3px', lineHeight: 1.4 }}>
                    공간·수납처·세부위치·물건·휴지통 전체 원본 데이터
                  </div>
                </div>
                <button
                  type="button"
                  disabled={isExportingBackup}
                  onClick={() => void handleExportBackup('json')}
                  style={{
                    width: '100%',
                    padding: '11px 12px',
                    borderRadius: '10px',
                    border: 'none',
                    background: 'var(--toss-blue-light)',
                    color: 'var(--toss-blue)',
                    fontSize: '13.5px',
                    fontWeight: '700',
                    cursor: isExportingBackup ? 'not-allowed' : 'pointer',
                    opacity: isExportingBackup ? 0.6 : 1,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                  }}
                >
                  <Download size={15} />
                  <span>{isExportingBackup ? '내보내는 중...' : 'JSON 파일 내보내기'}</span>
                </button>
              </div>

              <div style={{ fontSize: '11.5px', color: 'var(--text-tertiary)', lineHeight: 1.45, padding: '2px 2px 0' }}>
                💡 {/android/i.test(typeof navigator !== 'undefined' ? navigator.userAgent : '')
                  ? '안드로이드에서는 기기의 [내 파일 > 다운로드] 폴더에 저장되거나 공유 시트로 전송돼요.'
                  : '기기 환경에 따라 파일 저장·공유(카카오톡·파일 앱) 또는 다운로드로 내보내져요.'}
              </div>
            </>
          )}
        </div>
      </BottomSheet>

      {/* [v1.2.0] 30초 핵심 사용 가이드 바텀시트 */}
      <BottomSheet
        isOpen={isGuideSheetOpen}
        onClose={() => setIsGuideSheetOpen(false)}
        title="30초 핵심 사용 가이드"
        footer={
          <div style={{ display: 'flex', gap: '8px' }}>
            {onOpenWelcome && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('tap');
                  setIsGuideSheetOpen(false);
                  onOpenWelcome();
                }}
                style={{
                  flex: 1,
                  padding: '12px',
                  borderRadius: '12px',
                  border: 'none',
                  background: 'var(--toss-blue-light)',
                  color: 'var(--toss-blue)',
                  fontSize: '13.5px',
                  fontWeight: '700',
                  cursor: 'pointer',
                }}
              >
                ✨ 첫 소개 화면 보기
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsGuideSheetOpen(false)}
              style={{
                flex: 1,
                padding: '12px',
                borderRadius: '12px',
                border: 'none',
                background: 'var(--toss-blue)',
                color: '#ffffff',
                fontSize: '14px',
                fontWeight: '700',
                cursor: 'pointer',
              }}
            >
              확인
            </button>
          </div>
        }
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', paddingBottom: '4px' }}>
          {[
            {
              emoji: '📸',
              title: '1. 서랍 사진 1장으로 여러 물건 한 번에 등록',
              desc: '하단 [+ 등록] 탭에서 [✨ 1컷 다중]을 선택해 서랍이나 선반을 한 번만 찍으세요. AI가 최대 12개 물건과 개별 사진·동의어 태그를 자동으로 뽑아 한 번에 저장해 드려요.',
            },
            {
              emoji: '🔍',
              title: '2. 정확한 이름이 기억 안 나도 검색',
              desc: 'AI가 붙여준 동의어·상황 태그 덕분에 "상처 약", "충전 선"처럼 생각나는 말만 검색해도 바로 찾을 수 있어요.',
            },
            {
              emoji: '⏰',
              title: '3. 소비기한 D-Day 관리 & 임박 알림',
              desc: '상비약·식품·화장품 등에 소비기한을 등록해 두면 만료가 다가올 때 홈 상단에 D-Day 배지로 자동 알려드려요. 설정 > 소비기한 알림에서 사전 안내 기간(기본 7일 전)을 바꿀 수 있어요.',
            },
            {
              emoji: '📤',
              title: '4. 꺼냄 표시 & 자주 찾는 물건 📌 고정',
              desc: '물건을 꺼내 쓸 때 상세 화면에서 [꺼내기]를 누르면 홈 상단에 표시되어 분실을 막아줘요. 여권·상비약 같은 핵심 물건은 [고정]을 눌러 내 홈 상단에 고정해 두세요.',
            },
            {
              emoji: '📦',
              title: '5. 물건 이동 · 선택 정리 & 위치 통째 이동',
              desc: '물건 상세의 [이동]으로 1개씩 바로 옮기거나, 위치 탐색의 [선택 정리]로 여러 물건을 한 번에 이동·삭제할 수 있어요. 설정 > 보관위치 관리(⋯)에서는 수납처나 칸을 통째로 옮길 수도 있어요.',
            },
            {
              emoji: '👨‍👩‍👧‍👦',
              title: '6. 가족 실시간 공유 & 30일 휴지통',
              desc: '설정 > 가족 동기화에서 일회용 초대 코드로 가족을 초대하고 [보기 전용 / 공동 편집] 권한을 설정할 수 있어요. 실수로 지운 물건은 설정 > 휴지통에서 30일 내 원클릭 복원돼요.',
            },
          ].map((guide, idx) => {
            const isOpen = openGuideIdx === idx;
            return (
              <div
                key={guide.title}
                style={{
                  borderRadius: '14px',
                  border: isOpen ? '1.5px solid rgba(49, 130, 246, 0.35)' : '1px solid var(--border-light)',
                  background: isOpen ? 'rgba(49, 130, 246, 0.03)' : '#ffffff',
                  overflow: 'hidden',
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('tickWeak');
                    setOpenGuideIdx(isOpen ? null : idx);
                  }}
                  style={{
                    width: '100%',
                    padding: '13px 14px',
                    border: 'none',
                    background: 'transparent',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                    cursor: 'pointer',
                    textAlign: 'left',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                    <span style={{ fontSize: '17px', flexShrink: 0 }}>{guide.emoji}</span>
                    <span style={{ fontSize: '14px', fontWeight: '700', color: 'var(--text-primary)' }}>
                      {guide.title}
                    </span>
                  </div>
                  {isOpen ? (
                    <ChevronDown size={16} color="var(--toss-blue)" style={{ flexShrink: 0 }} />
                  ) : (
                    <ChevronRight size={16} color="var(--text-tertiary)" style={{ flexShrink: 0 }} />
                  )}
                </button>
                {isOpen && (
                  <div style={{ padding: '0 14px 13px 39px', fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                    {guide.desc}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </BottomSheet>

      {/* [Phase 3 Step 8 UX 정리] 공간/수납처/세부위치 통합 관리(⋯) 바텀시트 */}
      <BottomSheet
        isOpen={Boolean(locationActionTarget)}
        onClose={() => setLocationActionTarget(null)}
        title="보관위치 관리"
      >
        {locationActionTarget && (() => {
          const { type, id, name, pathLabel } = locationActionTarget;
          const typeLabel = type === 'space' ? '공간' : type === 'storage' ? '수납처' : '세부 위치';
          const canRelocate =
            canManageStructure &&
            ((type === 'storage' && spaces.length > 1) || (type === 'section' && storages.length > 1));

          return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', paddingBottom: '8px' }}>
              <div style={{
                padding: '11px 14px',
                borderRadius: '12px',
                background: '#f8fafc',
                border: '1px solid var(--border-light)',
                fontSize: '14px',
                fontWeight: '700',
                color: 'var(--text-primary)',
              }}>
                "{pathLabel}" <span style={{ fontSize: '12px', fontWeight: '600', color: 'var(--text-tertiary)' }}>({typeLabel})</span>
              </div>

              {/* 1. 이름 · 사진 수정 */}
              <button
                type="button"
                onClick={() => {
                  setLocationActionTarget(null);
                  handleStartEditLocation(type, id);
                }}
                style={{
                  textAlign: 'left',
                  padding: '13px 15px',
                  borderRadius: '14px',
                  border: '1px solid var(--border-light)',
                  background: '#ffffff',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                }}
              >
                <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: '#f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-primary)', flexShrink: 0 }}>
                  <Edit2 size={17} />
                </div>
                <div>
                  <div style={{ fontSize: '14.5px', fontWeight: '700', color: 'var(--text-primary)' }}>
                    이름 · 사진 수정
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--text-tertiary)', marginTop: '2px' }}>
                    {typeLabel} 이름이나 아이콘·사진을 변경해요
                  </div>
                </div>
              </button>

              {/* 2. 통째 이동 (수납처/세부위치 + 소유자) */}
              {type !== 'space' && (
                <button
                  type="button"
                  disabled={!canRelocate}
                  onClick={() => {
                    setLocationActionTarget(null);
                    openRelocateSheet(type, id);
                  }}
                  style={{
                    textAlign: 'left',
                    padding: '13px 15px',
                    borderRadius: '14px',
                    border: canRelocate ? '1px solid rgba(49, 130, 246, 0.25)' : '1px solid var(--border-light)',
                    background: canRelocate ? 'rgba(49, 130, 246, 0.04)' : '#f8fafc',
                    opacity: canRelocate ? 1 : 0.55,
                    cursor: canRelocate ? 'pointer' : 'not-allowed',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '12px',
                  }}
                >
                  <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: 'var(--toss-blue-light)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--toss-blue)', flexShrink: 0 }}>
                    <ArrowRightLeft size={17} />
                  </div>
                  <div>
                    <div style={{ fontSize: '14.5px', fontWeight: '700', color: 'var(--text-primary)' }}>
                      {type === 'storage' ? '다른 공간으로 통째 이동' : '다른 수납처로 통째 이동'}
                    </div>
                    <div style={{ fontSize: '12px', color: 'var(--text-tertiary)', marginTop: '2px' }}>
                      {!canManageStructure
                        ? '보관소 소유자만 위치를 이동할 수 있어요'
                        : !canRelocate
                          ? `이동할 다른 ${type === 'storage' ? '공간' : '수납처'}가 아직 없어요`
                          : '안에 들어 있는 모든 물건과 함께 통째로 옮겨요'}
                    </div>
                  </div>
                </button>
              )}

              {/* 3. 삭제 */}
              <button
                type="button"
                disabled={!canManageStructure}
                onClick={() => {
                  setLocationActionTarget(null);
                  if (type === 'space') void handleDeleteSpace(id, name);
                  else if (type === 'storage') void handleDeleteStorage(id, name);
                  else void handleDeleteSection(id, name);
                }}
                style={{
                  textAlign: 'left',
                  padding: '13px 15px',
                  borderRadius: '14px',
                  border: canManageStructure ? '1px solid rgba(239, 68, 68, 0.25)' : '1px solid var(--border-light)',
                  background: canManageStructure ? 'rgba(239, 68, 68, 0.04)' : '#f8fafc',
                  opacity: canManageStructure ? 1 : 0.55,
                  cursor: canManageStructure ? 'pointer' : 'not-allowed',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                }}
              >
                <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: 'var(--accent-red-light)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#dc2626', flexShrink: 0 }}>
                  <Trash2 size={17} />
                </div>
                <div>
                  <div style={{ fontSize: '14.5px', fontWeight: '700', color: '#dc2626' }}>
                    이 {typeLabel} 삭제하기
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--text-tertiary)', marginTop: '2px' }}>
                    {!canManageStructure
                      ? '보관소 소유자만 위치를 삭제할 수 있어요'
                      : '하위 물건은 옮기거나 30일 휴지통으로 안전하게 정리해요'}
                  </div>
                </div>
              </button>
            </div>
          );
        })()}
      </BottomSheet>

      {/* [Phase 3 Step 8] 수납처 / 세부위치 통째 이동 바텀시트 */}
      <BottomSheet
        isOpen={Boolean(relocateTarget)}
        onClose={() => {
          if (!isRelocating) setRelocateTarget(null);
        }}
        title={relocateTarget?.type === 'storage' ? '수납처 통째 이동' : '세부 위치 통째 이동'}
      >
        {relocateTarget && (() => {
          const isStorageMove = relocateTarget.type === 'storage';
          const childSecs = isStorageMove
            ? sections.filter((se) => se.storage_id === relocateTarget.id)
            : [];
          const childSecIds = isStorageMove ? childSecs.map((se) => se.id) : [relocateTarget.id];
          const childItemCount = items.filter((it) => childSecIds.includes(it.section_id)).length;

          const isSameAsCurrent = isStorageMove
            ? relocateSpaceId === relocateTarget.currentParentId
            : relocateStorageId === relocateTarget.currentParentId;
          const canSubmit = isStorageMove
            ? Boolean(relocateSpaceId) && !isSameAsCurrent
            : Boolean(relocateStorageId) && !isSameAsCurrent;

          return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', paddingBottom: '8px' }}>
              {/* 이동 대상 요약 */}
              <div style={{
                padding: '13px 14px',
                borderRadius: '14px',
                background: '#f8fafc',
                border: '1px solid var(--border-light)',
              }}>
                <div style={{ fontSize: '14.5px', fontWeight: '700', color: 'var(--text-primary)', marginBottom: '5px' }}>
                  "{relocateTarget.currentPath}"
                </div>
                <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                  {isStorageMove
                    ? `하위 세부위치 ${childSecs.length}개와 물건 ${childItemCount}개가 손실 없이 통째로 함께 이동해요.`
                    : `안에 들어 있는 물건 ${childItemCount}개가 손실 없이 통째로 함께 이동해요.`}
                </div>
              </div>

              {/* 목표 위치 선택 (등록·수정·이동 전 화면과 100% 동일한 EditLocationPicker) */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <EditLocationPicker
                  spaceId={relocateSpaceId}
                  storageId={relocateStorageId}
                  sectionId=""
                  onChangeSpaceId={setRelocateSpaceId}
                  onChangeStorageId={setRelocateStorageId}
                  onChangeSectionId={() => {}}
                  isExpanded={true}
                  onExpandedChange={() => {}}
                  alwaysExpanded={true}
                  maxLevel={isStorageMove ? 'space' : 'storage'}
                />
                {isSameAsCurrent && (
                  <div style={{ fontSize: '12px', color: 'var(--text-tertiary)', textAlign: 'center' }}>
                    현재와 다른 {isStorageMove ? '공간' : '수납처'}을(를) 선택해 주세요.
                  </div>
                )}
              </div>

              {/* 하단 액션 */}
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  disabled={isRelocating}
                  onClick={() => setRelocateTarget(null)}
                  style={{
                    flex: 1,
                    padding: '13px',
                    borderRadius: '12px',
                    border: 'none',
                    background: '#f1f5f9',
                    color: 'var(--text-secondary)',
                    fontSize: '14px',
                    fontWeight: '700',
                    cursor: isRelocating ? 'not-allowed' : 'pointer',
                  }}
                >
                  취소
                </button>
                <button
                  type="button"
                  disabled={isRelocating || !canSubmit}
                  onClick={handleConfirmRelocate}
                  style={{
                    flex: 1.6,
                    padding: '13px',
                    borderRadius: '12px',
                    border: 'none',
                    background: 'var(--toss-blue)',
                    color: '#ffffff',
                    fontSize: '14px',
                    fontWeight: '700',
                    cursor: isRelocating || !canSubmit ? 'not-allowed' : 'pointer',
                    opacity: isRelocating || !canSubmit ? 0.5 : 1,
                  }}
                >
                  {isRelocating ? '이동 중...' : '통째로 이동하기'}
                </button>
              </div>
            </div>
          );
        })()}
      </BottomSheet>
    </div>
  );
};

export default SettingsTab;
