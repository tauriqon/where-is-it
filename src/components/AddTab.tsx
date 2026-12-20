import React, { useState, useRef, useEffect, useMemo } from 'react';
import { useData } from '../contexts/DataContext';
import { useAuth } from '../contexts/AuthContext';
import { Camera, Plus, X, Tag, Loader2, Check, ChevronDown, ChevronUp, ChevronRight, Sparkles, AlertCircle, SlidersHorizontal } from 'lucide-react';
import EmojiIcon from './EmojiIcon';
import { ImagePickerBottomSheet } from './ImagePickerBottomSheet';
import BottomSheet from './BottomSheet';
import EditLocationPicker from './EditLocationPicker';
import ExpirationDateField from './ExpirationDateField';
import TagEditorField from './TagEditorField';
import { ENABLE_FAMILY_SYNC } from '../version';
import { generateHapticFeedback } from '@apps-in-toss/web-framework';
import { showToast, showCustomConfirm, showUndoToast } from '../utils/toast';
import { recognizeItemAndTags, recognizeMultipleItems, cropImageByBox2d, isAiVisionConfigured } from '../services/aiVision';
import { compressImage, fileToPreviewDataUrl } from '../utils/imageCompressor';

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

const DRAFT_IMAGE_STORAGE_KEY = 'wii_add_item_draft_image';

// 탭 언마운트(새 공간/수납처 추가 화면 왕복) 시에도 사진 File과 미리보기를 0ms 무손실 보존하는 모듈 메모리 캐시
let pendingDraftImageCache: {
  file: File | null;
  preview: string | null;
  aiMeta: { model: string | null; elapsedMs: number } | null;
} | null = null;

const clearDraftImageStore = () => {
  pendingDraftImageCache = null;
  try {
    sessionStorage.removeItem(DRAFT_IMAGE_STORAGE_KEY);
  } catch {
    // ignore
  }
};

const dataUrlToRestoredFile = (dataUrl: string): File | null => {
  try {
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx === -1) return null;
    const header = dataUrl.slice(0, commaIdx);
    const mimeMatch = header.match(/data:([^;]+);/i);
    const mime = mimeMatch?.[1] || 'image/jpeg';
    const bstr = atob(dataUrl.slice(commaIdx + 1));
    const u8arr = new Uint8Array(bstr.length);
    for (let i = 0; i < bstr.length; i++) {
      u8arr[i] = bstr.charCodeAt(i);
    }
    return new File([u8arr], `draft_${Date.now()}.jpg`, { type: mime });
  } catch {
    return null;
  }
};

interface AddTabProps {
  onNavigateTab: (tab: 'home' | 'explore' | 'add' | 'search' | 'settings', params?: any) => void;
  registerBackHandler?: (handler: () => boolean) => () => void;
  registerTabLeaveHandler?: (handler: (targetTab: string, params?: any) => boolean) => () => void;
  initialParams?: {
    initialMode?: 'single' | 'multi';
    presetName?: string;
    presetLocation?: {
      spaceName: string;
      spaceIcon?: string;
      storageName: string;
      storageIcon?: string;
      sectionName: string;
    };
  } | null;
  onClearParams?: () => void;
}

export const AddTab: React.FC<AddTabProps> = ({ 
  onNavigateTab, 
  registerBackHandler,
  registerTabLeaveHandler,
  initialParams,
  onClearParams
}) => {
  const { 
    spaces, storages, sections, items,
    createSpace, createStorage, createSection,
    createItem, updateItem, uploadImage, allTags 
  } = useData();
  const { user, activeGroup, isOwner: authIsOwner, canEditItems, activeGroupMembers } = useAuth();
  const isOwner = Boolean(authIsOwner || (activeGroup && user && (activeGroup.owner_id === user.id || activeGroupMembers?.some(m => m.user_id === user.id && m.role === 'owner'))));

  // 파일 입력 Ref 선언 ( label 터치 오류 차단용 )
  const fileInputRef = useRef<HTMLInputElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const bodyScrollRef = useRef<HTMLDivElement>(null);
  const tagInputRef = useRef<HTMLInputElement>(null);

  // ==========================================
  // [1] 새 물건 등록 관련 상태
  // ==========================================
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [isTagsExpanded, setIsTagsExpanded] = useState(false);
  const [isAnalyzingImage, setIsAnalyzingImage] = useState(false);
  const [aiAnalysisMeta, setAiAnalysisMeta] = useState<{ model: string | null; elapsedMs: number } | null>(null);
  const [aiAutoFilled, setAiAutoFilled] = useState(false);
  const [isDuplicateListExpanded, setIsDuplicateListExpanded] = useState(false);
  const [mergingItemId, setMergingItemId] = useState<string | null>(null);

  // [Phase 3 Step 4] 서랍 1컷 다중 인식 & 일괄 등록 상태
  type MultiDraftItem = {
    id: string;
    name: string;
    quantity: number;
    tags: string[];
    selected: boolean;
    croppedFile?: File | null;
    croppedPreview?: string | null;
    useSharedOverride?: boolean;
    description?: string;
    hasExpiration?: boolean;
    expirationDate?: string;
    isPrivate?: boolean;
  };
  const [addMode, setAddMode] = useState<'single' | 'multi'>('single');

  // [v1.2.0 / v1.2.1] 웰컴 화면/빈 홈 퀵 스타트에서 전달된 초기 모드·추천 물건명·추천 위치 적용
  useEffect(() => {
    if (!initialParams) return;
    if (initialParams.initialMode === 'multi') {
      setAddMode('multi');
    } else if (initialParams.initialMode === 'single') {
      setAddMode('single');
    }
    if (initialParams.presetName) {
      setAddMode('single');
      setName(initialParams.presetName);
    }

    const presetLoc = initialParams.presetLocation;
    if (presetLoc) {
      (async () => {
        try {
          // 1. 공간 조회 또는 자동 생성
          let targetSpace = spaces.find((s) => s.name.trim() === presetLoc.spaceName.trim());
          if (!targetSpace) {
            targetSpace = await createSpace(presetLoc.spaceName, presetLoc.spaceIcon || '🏠');
          }
          // 2. 수납처 조회 또는 자동 생성
          let targetStorage = storages.find(
            (st) => st.space_id === targetSpace!.id && st.name.trim() === presetLoc.storageName.trim()
          );
          if (!targetStorage) {
            targetStorage = await createStorage(
              targetSpace.id,
              presetLoc.storageName,
              presetLoc.storageIcon || '🗄️'
            );
          }
          // 3. 세부위치 조회 또는 자동 생성
          let targetSection = sections.find(
            (se) => se.storage_id === targetStorage!.id && se.name.trim() === presetLoc.sectionName.trim()
          );
          if (!targetSection) {
            targetSection = await createSection(targetStorage.id, presetLoc.sectionName);
          }
          setSelectedSpaceId(targetSpace.id);
          setSelectedStorageId(targetStorage.id);
          setSelectedSectionId(targetSection.id);
        } catch (err) {
          console.warn('[AddTab] Failed to apply preset location:', err);
        }
      })();
    }

    onClearParams?.();
  }, [initialParams]);
  const [multiImageFile, setMultiImageFile] = useState<File | null>(null);
  const [multiImagePreview, setMultiImagePreview] = useState<string | null>(null);
  const [isAnalyzingMulti, setIsAnalyzingMulti] = useState(false);
  const [multiCandidates, setMultiCandidates] = useState<MultiDraftItem[]>([]);
  const [multiPhotoMode, setMultiPhotoMode] = useState<'crop' | 'shared' | 'none'>('crop');
  const [isSavingMulti, setIsSavingMulti] = useState(false);
  const [previewMultiCandidateId, setPreviewMultiCandidateId] = useState<string | null>(null);
  const [editingMultiCandidateId, setEditingMultiCandidateId] = useState<string | null>(null);
  const [editingMultiTagInput, setEditingMultiTagInput] = useState('');

  // 마지막 사용 위치 로컬스토리지 헬퍼
  const getLastUsedLocation = () => {
    try {
      const saved = localStorage.getItem('wii_last_used_location');
      if (saved) return JSON.parse(saved);
    } catch {}
    return null;
  };

  const [selectedSpaceId, setSelectedSpaceId] = useState<string>(() => {
    try {
      const savedDraft = localStorage.getItem('wii_add_item_draft') || sessionStorage.getItem('wii_add_item_draft');
      if (savedDraft) {
        const d = JSON.parse(savedDraft);
        if (d.selectedSpaceId) return d.selectedSpaceId;
      }
      const lastLoc = getLastUsedLocation();
      if (lastLoc?.spaceId) return lastLoc.spaceId;
    } catch {}
    return '';
  });

  const [selectedStorageId, setSelectedStorageId] = useState<string>(() => {
    try {
      const savedDraft = localStorage.getItem('wii_add_item_draft') || sessionStorage.getItem('wii_add_item_draft');
      if (savedDraft) {
        const d = JSON.parse(savedDraft);
        if (d.selectedStorageId) return d.selectedStorageId;
      }
      const lastLoc = getLastUsedLocation();
      if (lastLoc?.storageId) return lastLoc.storageId;
    } catch {}
    return '';
  });

  const [selectedSectionId, setSelectedSectionId] = useState<string>(() => {
    try {
      const savedDraft = localStorage.getItem('wii_add_item_draft') || sessionStorage.getItem('wii_add_item_draft');
      if (savedDraft) {
        const d = JSON.parse(savedDraft);
        if (d.selectedSectionId) return d.selectedSectionId;
      }
      const lastLoc = getLastUsedLocation();
      if (lastLoc?.sectionId) return lastLoc.sectionId;
    } catch {}
    return '';
  });
  const [isPrivate, setIsPrivate] = useState(false);

  // 비동기 AI 분석 중 사용자가 이름을 타이핑했는지 즉시 감지하기 위한 Ref
  const nameRef = useRef(name);
  useEffect(() => {
    nameRef.current = name;
  }, [name]);

  // 비동기 AI 분석 중 사용자가 등록한 태그가 있는지 감지하기 위한 Ref
  const tagsRef = useRef(tags);
  useEffect(() => {
    tagsRef.current = tags;
  }, [tags]);

  // 현재 이름이 AI 자동 입력 값인지 여부 (사진 변경 시 재인식 판단용)
  const aiAutoFilledRef = useRef(aiAutoFilled);
  useEffect(() => {
    aiAutoFilledRef.current = aiAutoFilled;
  }, [aiAutoFilled]);
  
  // 이미지 업로드 상태
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, _setImagePreview] = useState<string | null>(null);
  const previewUrlRef = useRef<string | null>(null);

  const setImagePreview = (newUrl: string | null) => {
    if (!newUrl) {
      setAiAnalysisMeta(null);
    }
    if (previewUrlRef.current && previewUrlRef.current.startsWith('blob:')) {
      try {
        URL.revokeObjectURL(previewUrlRef.current);
      } catch (e) {}
    }
    previewUrlRef.current = newUrl;
    _setImagePreview(newUrl);
  };

  useEffect(() => {
    return () => {
      if (previewUrlRef.current && previewUrlRef.current.startsWith('blob:')) {
        try {
          URL.revokeObjectURL(previewUrlRef.current);
        } catch (e) {}
      }
    };
  }, []);

  const [isUploading, setIsUploading] = useState(false);
  const [isImagePickerOpen, setIsImagePickerOpen] = useState(false);
  // 스크롤 최소화용 접힘/펼침 상태 (선택 정보 & 3단계 위치 선택)
  const [isExtraInfoOpen, setIsExtraInfoOpen] = useState(false);
  const [isLocationPickerExpanded, setIsLocationPickerExpanded] = useState(false);

  const handleImageSelected = async (file: File) => {
    // 1) 모바일 WebKit 메모리 초과 방지: 고용량 이미지(카메라 원본 등) 선제적 압축
    let optimizedFile = file;
    if (file.size > 250 * 1024) {
      try {
        optimizedFile = await compressImage(file, 1024, 1024, 0.8);
      } catch (e) {
        console.warn('Image pre-compression failed:', e);
      }
    }
    setImageFile(optimizedFile);
    try {
      const previewDataUrl = await fileToPreviewDataUrl(optimizedFile);
      setImagePreview(previewDataUrl);
    } catch {
      const objectUrl = URL.createObjectURL(optimizedFile);
      setImagePreview(objectUrl);
    }

    // [AI 물건 이름 & 태그 자동 인식] 비어 있거나, 이전에 AI가 채운 상태에서 사진을 바꾼 경우 재분석
    const isReplacingAiFilled = aiAutoFilledRef.current;
    const shouldDetectName = !nameRef.current.trim() || isReplacingAiFilled;
    const shouldDetectTags = tagsRef.current.length === 0 || isReplacingAiFilled;

    if ((shouldDetectName || shouldDetectTags) && isAiVisionConfigured()) {
      setAiAnalysisMeta(null);
      setIsAnalyzingImage(true);
      try {
        const result = await recognizeItemAndTags(optimizedFile, allTags);
        if (result) {
          if (typeof result.elapsedMs === 'number') {
            setAiAnalysisMeta({
              model: result.model ?? null,
              elapsedMs: result.elapsedMs,
            });
          }

          let appliedName = false;
          let addedTagsCount = 0;

          // 1) 물건 이름 자동 반영 (비어 있거나, AI가 채웠던 이름을 새 사진으로 교체할 때)
          if (result.name && (!nameRef.current.trim() || aiAutoFilledRef.current)) {
            setName(result.name);
            appliedName = true;
          }

          // 2) 스마트 추천 태그 자동 반영 (새 사진 교체 시 기존 AI 태그도 새 사진 기준으로 교체)
          if (result.tags && result.tags.length > 0) {
            if (isReplacingAiFilled) {
              addedTagsCount = result.tags.length;
              setTags(result.tags);
            } else {
              const currentTagsSet = new Set(tagsRef.current);
              const newTagsToAdd = result.tags.filter(t => !currentTagsSet.has(t));
              if (newTagsToAdd.length > 0) {
                addedTagsCount = newTagsToAdd.length;
                setTags(prev => Array.from(new Set([...prev, ...newTagsToAdd])));
              }
            }
          }

          // 3) 햅틱 및 상태 피드백
          if (appliedName || addedTagsCount > 0) {
            setAiAutoFilled(appliedName);
            triggerHaptic('success');
          } else if (shouldDetectName) {
            setAiAutoFilled(false);
            showToast('사진에서 물건 이름을 찾지 못했어요. 직접 입력해 주세요.', 2500, 'info');
          }
        } else if (shouldDetectName) {
          setAiAutoFilled(false);
          showToast('사진 분석이 지연되어 이름을 직접 입력해 주세요.', 2500, 'info');
        }
      } catch (err) {
        console.warn('AI recognition failed:', err);
        if (shouldDetectName) {
          setAiAutoFilled(false);
          showToast('사진에서 물건 이름을 읽지 못했어요. 직접 입력해 주세요.', 2500, 'info');
        }
      } finally {
        setIsAnalyzingImage(false);
      }
    }
  };

  // 유통기한 관련 상태
  const [hasExpiration, setHasExpiration] = useState(false);
  const [expirationDate, setExpirationDate] = useState('');

  // 취소 및 제출 중 탭 가드 중복 확인 방지 플래그
  const isNavigatingAwayRef = useRef(false);

  // 작성 중인 내용이 있는지 판별 (위치 정보 제외, 사용자가 직접 입력한 물건 데이터 기준)
  const checkHasContent = () => {
    return Boolean(
      name.trim() || 
      description.trim() || 
      imagePreview || 
      imageFile ||
      tags.length > 0 || 
      expirationDate
    );
  };

  // 첫 등록 사용자(직전 위치 기록 없음)도 일일이 선택하지 않도록 기본 첫 위치 자동 지정
  useEffect(() => {
    if (selectedSpaceId) return;
    if (spaces.length === 0) return;
    const validSec = sections.find(se => {
      const st = storages.find(s => s.id === se.storage_id);
      return st && spaces.some(sp => sp.id === st.space_id);
    });
    if (validSec) {
      const st = storages.find(s => s.id === validSec.storage_id)!;
      setSelectedSpaceId(st.space_id);
      setSelectedStorageId(st.id);
      setSelectedSectionId(validSec.id);
      return;
    }
    const firstSpace = spaces[0];
    if (firstSpace) {
      setSelectedSpaceId(firstSpace.id);
      const firstStorage = storages.find(st => st.space_id === firstSpace.id);
      if (firstStorage) {
        setSelectedStorageId(firstStorage.id);
        const firstSection = sections.find(se => se.storage_id === firstStorage.id);
        if (firstSection) setSelectedSectionId(firstSection.id);
      }
    }
  }, [spaces, storages, sections, selectedSpaceId]);

  // 동일 이름 공간 중복 방어 렌더링
  const displaySpaces = useMemo(() => {
    const seenNames = new Set<string>();
    return spaces.filter(sp => {
      const key = (sp.name || '').trim().toLowerCase();
      if (!key) return true;
      if (seenNames.has(key)) return false;
      seenNames.add(key);
      return true;
    });
  }, [spaces]);

  // [Phase 3 Step 1] 실시간 중복·유사 물건 감지 (공백·대소문자 무시, 2글자 이상부터 매칭)
  const duplicateMatches = useMemo(() => {
    const normalize = (val: string) => (val || '').replace(/\s+/g, '').toLowerCase();
    const query = normalize(name);
    if (query.length < 2) return [];

    const sectionMap = new Map(sections.map(se => [se.id, se]));
    const storageMap = new Map(storages.map(st => [st.id, st]));
    const spaceMap = new Map(spaces.map(sp => [sp.id, sp]));

    const matches = items
      .map(item => {
        const itemNorm = normalize(item.name);
        if (itemNorm.length < 2) return null;
        const isExactName = itemNorm === query;
        const isSimilarName = !isExactName && (itemNorm.includes(query) || query.includes(itemNorm));
        if (!isExactName && !isSimilarName) return null;

        const isSameSection = Boolean(selectedSectionId && item.section_id === selectedSectionId);
        const sec = sectionMap.get(item.section_id);
        const st = sec ? storageMap.get(sec.storage_id) : undefined;
        const sp = st ? spaceMap.get(st.space_id) : undefined;
        const locationPath = [sp?.name, st?.name, sec?.name].filter(Boolean).join(' > ') || '위치 미지정';

        const priority =
          (isExactName && isSameSection) ? 0 :
          isExactName ? 1 :
          isSameSection ? 2 : 3;

        return {
          item,
          isExactName,
          isSameSection,
          locationPath,
          priority,
        };
      })
      .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

    matches.sort((a, b) => a.priority - b.priority || a.item.name.localeCompare(b.item.name));
    return matches;
  }, [name, items, sections, storages, spaces, selectedSectionId]);

  const exactSameLocationMatch = useMemo(
    () => duplicateMatches.find(m => m.isExactName && m.isSameSection) || null,
    [duplicateMatches]
  );

  // 이름이 바뀌면 중복 목록 펼침 상태 초기화
  useEffect(() => {
    setIsDuplicateListExpanded(false);
  }, [name]);

  // 기존 등록된 태그 목록 (검색 필터링 및 선택된 항목 우선 정렬)
  const displayExistingTags = useMemo(() => {
    const query = tagInput.trim().toLowerCase();
    let list = allTags;
    if (query) {
      list = list.filter(t => t.toLowerCase().includes(query));
    }
    // 선택된 태그가 맨 앞에 오도록 정렬 (쉽게 확인 및 토글 가능)
    return [...list].sort((a, b) => {
      const aSel = tags.includes(a);
      const bSel = tags.includes(b);
      if (aSel && !bSel) return -1;
      if (!aSel && bSel) return 1;
      return 0;
    });
  }, [allTags, tagInput, tags]);

  const [hasRestoredDraft, setHasRestoredDraft] = useState(false);

  // ==========================================
  // [드래프트 보존 메커니즘] 로컬 스토리지 영구 연동 (앱 강제 종료/새로고침 대비)
  // ==========================================
  // 1) 마운트 시 드래프트 불러오기 (텍스트 + 사진 2중 복원)
  useEffect(() => {
    const saved = localStorage.getItem('wii_add_item_draft') || sessionStorage.getItem('wii_add_item_draft');
    let restored = false;
    if (saved) {
      try {
        const draft = JSON.parse(saved);
        if (draft.name) { setName(draft.name); restored = true; }
        if (draft.description) { setDescription(draft.description); restored = true; }
        if (draft.quantity) setQuantity(draft.quantity);
        if (draft.tags && draft.tags.length > 0) { setTags(draft.tags); restored = true; }
        if (draft.selectedSpaceId) { setSelectedSpaceId(draft.selectedSpaceId); restored = true; }
        if (draft.selectedStorageId) { setSelectedStorageId(draft.selectedStorageId); restored = true; }
        if (draft.selectedSectionId) { setSelectedSectionId(draft.selectedSectionId); restored = true; }
        if (draft.hasExpiration !== undefined) setHasExpiration(draft.hasExpiration);
        if (draft.expirationDate) { setExpirationDate(draft.expirationDate); restored = true; }
        if (draft.isPrivate !== undefined) setIsPrivate(draft.isPrivate);
      } catch (e) {
        console.error('Failed to parse item draft:', e);
      }
    }

    // 사진 드래프트 복원 (1순위: 모듈 메모리 캐시, 2순위: sessionStorage Data URL)
    if (pendingDraftImageCache && (pendingDraftImageCache.preview || pendingDraftImageCache.file)) {
      if (pendingDraftImageCache.file) setImageFile(pendingDraftImageCache.file);
      if (pendingDraftImageCache.preview) setImagePreview(pendingDraftImageCache.preview);
      if (pendingDraftImageCache.aiMeta) setAiAnalysisMeta(pendingDraftImageCache.aiMeta);
      restored = true;
    } else {
      try {
        const savedImage = sessionStorage.getItem(DRAFT_IMAGE_STORAGE_KEY);
        if (savedImage && savedImage.startsWith('data:image/')) {
          setImagePreview(savedImage);
          const restoredFile = dataUrlToRestoredFile(savedImage);
          if (restoredFile) setImageFile(restoredFile);
          restored = true;
        }
      } catch {
        // ignore
      }
    }

    if (restored) {
      setHasRestoredDraft(true);
    }

    // 새 공간/수납처 추가 후 복귀 시 직전 스크롤 위치(3단계 위치 지정 영역)로 정확히 복원
    const savedScrollRaw = sessionStorage.getItem('wii_add_restore_scroll_top');
    if (savedScrollRaw !== null) {
      sessionStorage.removeItem('wii_add_restore_scroll_top');
      const targetScrollTop = parseInt(savedScrollRaw, 10);
      if (Number.isFinite(targetScrollTop) && targetScrollTop > 0) {
        const applyScroll = () => {
          const scrollContainer =
            document.querySelector('main.scrollable') ||
            document.querySelector('main') ||
            document.querySelector('.scrollable');
          if (scrollContainer) {
            scrollContainer.scrollTop = targetScrollTop;
          }
        };
        requestAnimationFrame(applyScroll);
        setTimeout(applyScroll, 60);
        setTimeout(applyScroll, 180);
      }
    }
  }, []);

  // 2) 값이 변경될 때마다 자동 저장 수행 (물건 세부 내용이 있을 때만 드래프트 저장)
  useEffect(() => {
    if (isNavigatingAwayRef.current) return;
    const hasDraftContent = Boolean(
      name.trim() || 
      description.trim() || 
      tags.length > 0 || 
      expirationDate || 
      imagePreview
    );
    if (!hasDraftContent) {
      localStorage.removeItem('wii_add_item_draft');
      sessionStorage.removeItem('wii_add_item_draft');
      clearDraftImageStore();
      return;
    }

    // 사진 메모리 캐시 및 sessionStorage 백업 갱신
    if (imagePreview || imageFile) {
      pendingDraftImageCache = {
        file: imageFile,
        preview: imagePreview,
        aiMeta: aiAnalysisMeta,
      };
      if (imagePreview && imagePreview.startsWith('data:image/')) {
        try {
          sessionStorage.setItem(DRAFT_IMAGE_STORAGE_KEY, imagePreview);
        } catch {
          // 용량 초과 시 메모리 캐시만 유지
        }
      }
    } else {
      clearDraftImageStore();
    }

    const draft = {
      name,
      description,
      quantity,
      tags,
      selectedSpaceId,
      selectedStorageId,
      selectedSectionId,
      hasExpiration,
      expirationDate,
      isPrivate
    };
    try {
      localStorage.setItem('wii_add_item_draft', JSON.stringify(draft));
      sessionStorage.setItem('wii_add_item_draft', JSON.stringify(draft));
    } catch (e) {
      console.error('Failed to save item draft:', e);
    }
  }, [name, description, quantity, tags, selectedSpaceId, selectedStorageId, selectedSectionId, hasExpiration, expirationDate, isPrivate, imagePreview, imageFile, aiAnalysisMeta]);

  // 3) 3단계 위치가 선택될 때마다 마지막 사용 위치로 즉시 자동 기억
  useEffect(() => {
    if (selectedSpaceId && selectedStorageId && selectedSectionId) {
      try {
        localStorage.setItem('wii_last_used_location', JSON.stringify({
          spaceId: selectedSpaceId,
          storageId: selectedStorageId,
          sectionId: selectedSectionId
        }));
      } catch (e) {
        console.error('Failed to save last used location:', e);
      }
    }
  }, [selectedSpaceId, selectedStorageId, selectedSectionId]);

  // 4) 데이터 로드 완료 후 기억된 위치의 유효성 검증 (삭제된 위치인 경우 자동 리셋)
  useEffect(() => {
    if (spaces.length > 0 && selectedSpaceId) {
      const exists = spaces.some(s => s.id === selectedSpaceId);
      if (!exists) {
        setSelectedSpaceId('');
        setSelectedStorageId('');
        setSelectedSectionId('');
        localStorage.removeItem('wii_last_used_location');
      }
    }
  }, [spaces, selectedSpaceId]);

  useEffect(() => {
    if (storages.length > 0 && selectedStorageId) {
      const exists = storages.some(st => st.id === selectedStorageId);
      if (!exists) {
        setSelectedStorageId('');
        setSelectedSectionId('');
      }
    }
  }, [storages, selectedStorageId]);

  useEffect(() => {
    if (sections.length > 0 && selectedSectionId) {
      const exists = sections.some(se => se.id === selectedSectionId);
      if (!exists) {
        setSelectedSectionId('');
      }
    }
  }, [sections, selectedSectionId]);

  // ==========================================
  // [핸들러] 이미지 선택 및 프리뷰 처리
  // ==========================================
  const handleImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      let optimizedFile = file;
      if (file.size > 250 * 1024) {
        try {
          optimizedFile = await compressImage(file, 1024, 1024, 0.8);
        } catch (err) {
          console.warn('Image pre-compression failed:', err);
        }
      }
      setImageFile(optimizedFile);
      try {
        const previewDataUrl = await fileToPreviewDataUrl(optimizedFile);
        setImagePreview(previewDataUrl);
      } catch {
        const objectUrl = URL.createObjectURL(optimizedFile);
        setImagePreview(objectUrl);
      }
    }
  };

  // 태그 추가
  const commitTagInput = () => {
    const trimmed = tagInput.trim();
    if (trimmed && !tags.includes(trimmed)) {
      setTags(prev => [...prev, trimmed]);
      setTagInput('');
    }
  };

  const handleAddTag = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      commitTagInput();
    }
  };

  const handleRemoveTag = (tagToRemove: string) => {
    setTags(prev => prev.filter(t => t !== tagToRemove));
  };

  // 화면 최상단(Top) 부드러운 스크롤 이동 헬퍼
  const scrollToTop = () => {
    // 1) 포커스 해제 (모바일 브라우저가 버튼/인풋 포커스로 스크롤을 유지하는 현상 방지)
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }

    const performScroll = () => {
      if (bodyScrollRef.current) {
        bodyScrollRef.current.scrollTo({ top: 0, behavior: 'smooth' });
      }
      const scrollContainer = document.querySelector('main.scrollable') 
                           || document.querySelector('main') 
                           || document.querySelector('.scrollable');
      if (scrollContainer) {
        scrollContainer.scrollTo({ top: 0, behavior: 'smooth' });
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
    };

    // React 렌더링 완료 전/후 다단계 호출로 모바일/웹 전체에서 확실하게 최상단 이동
    performScroll();
    requestAnimationFrame(performScroll);
    setTimeout(performScroll, 80);
    setTimeout(performScroll, 200);
  };

  // 등록/수량 합치기 완료 후 입력 필드만 초기화 (선택된 위치 3단계는 연속 등록을 위해 유지)
  const resetItemFormAfterSave = () => {
    localStorage.removeItem('wii_add_item_draft');
    sessionStorage.removeItem('wii_add_item_draft');
    clearDraftImageStore();
    setHasRestoredDraft(false);

    setName('');
    setAiAutoFilled(false);
    setDescription('');
    setQuantity(1);
    setTags([]);
    setTagInput('');
    setImageFile(null);
    setImagePreview(null);
    setHasExpiration(false);
    setExpirationDate('');
    setIsPrivate(false);
    setIsExtraInfoOpen(false);
    setIsLocationPickerExpanded(false);
    setIsDuplicateListExpanded(false);
  };

  // [Phase 3 Step 1] 기존 동일/유사 물건에 수량 합치기
  const handleMergeQuantity = async (targetItem: typeof items[number]) => {
    if (isUploading || mergingItemId) return;
    const prevQty = Math.max(1, targetItem.quantity || 1);
    const addQty = Math.max(1, quantity || 1);
    const nextQty = prevQty + addQty;

    try {
      setMergingItemId(targetItem.id);
      await updateItem(targetItem.id, { quantity: nextQty });
      triggerHaptic('success');
      showToast(`✅ "${targetItem.name}" 수량을 ${prevQty}개 → ${nextQty}개로 합쳤어요!`, 3200, 'success');
      resetItemFormAfterSave();
      scrollToTop();
    } catch (err: any) {
      console.error(err);
      showToast('수량 합치기 중 오류가 발생했어요: ' + (err?.message || ''), 2800, 'error');
    } finally {
      setMergingItemId(null);
      setTimeout(scrollToTop, 100);
    }
  };

  // [Phase 3 Step 4] 1컷 다중 인식용 사진 선택 및 AI 분해 핸들러
  const handleMultiImageSelected = async (file: File) => {
    setIsImagePickerOpen(false);
    let optimizedFile = file;
    try {
      optimizedFile = await compressImage(file);
    } catch (e) {
      console.warn('[Multi] compressImage fallback:', e);
    }

    setMultiImageFile(optimizedFile);
    try {
      const previewDataUrl = await fileToPreviewDataUrl(optimizedFile);
      setMultiImagePreview(previewDataUrl);
    } catch {
      setMultiImagePreview(URL.createObjectURL(optimizedFile));
    }

    if (!isAiVisionConfigured()) {
      showToast('AI 인식이 설정되지 않아 항목을 직접 추가해 주세요.', 2600, 'info');
      return;
    }

    setIsAnalyzingMulti(true);
    try {
      const result = await recognizeMultipleItems(optimizedFile, allTags);
      if (result && result.items.length > 0) {
        const now = Date.now();
        // 각 물건의 box_2d 좌표로 개별 이미지 자동 크롭 (병렬 처리)
        const enriched = await Promise.all(
          result.items.map(async (entry, idx) => {
            let croppedFile: File | null = null;
            let croppedPreview: string | null = null;
            if (entry.box_2d) {
              const cropped = await cropImageByBox2d(optimizedFile, entry.box_2d);
              if (cropped) {
                croppedFile = cropped.file;
                croppedPreview = cropped.previewUrl;
              }
            }
            return {
              id: `multi-${now}-${idx}`,
              name: entry.name,
              quantity: entry.quantity,
              tags: entry.tags,
              selected: true,
              croppedFile,
              croppedPreview,
            };
          })
        );
        setMultiCandidates(enriched);
        triggerHaptic('success');
        const croppedCount = enriched.filter(e => Boolean(e.croppedPreview)).length;
        showToast(
          croppedCount > 0
            ? `✨ AI가 ${enriched.length}개 물건과 개별 사진을 추출했어요!`
            : `✨ AI가 ${enriched.length}개 물건을 찾았어요! 확인 후 한 번에 저장해 보세요.`,
          3000,
          'success'
        );
      } else if (result === null) {
        setMultiCandidates([]);
        showToast('AI 분석 응답이 지연되었어요. 잠시 후 다시 시도해 주세요.', 3000, 'warning');
      } else {
        setMultiCandidates([]);
        showToast('사진에서 개별 물건을 찾지 못했어요. 더 가까이 찍거나 직접 추가해 주세요.', 3000, 'info');
      }
    } catch (err) {
      console.warn('[Multi] AI recognition failed:', err);
      showToast('사진 다중 분석에 실패했어요. 잠시 후 다시 시도해 주세요.', 2800, 'warning');
    } finally {
      setIsAnalyzingMulti(false);
    }
  };

  // [Phase 3 Step 4] 1컷 다중 인식 선택 항목 일괄 저장
  const handleSaveMultiItems = async () => {
    if (isSavingMulti || isAnalyzingMulti) return;
    if (!selectedSectionId) {
      showToast('세부 보관 위치까지 먼저 선택해 주세요.', 2600, 'warning');
      return;
    }

    const targets = multiCandidates.filter(c => c.selected && c.name.trim().length > 0);
    if (targets.length === 0) {
      showToast('저장할 물건을 1개 이상 선택해 주세요.', 2400, 'info');
      return;
    }

    try {
      setIsSavingMulti(true);
      let sharedImageUrl: string | undefined;

      // 전체 사진 공유 모드이거나, 크롭 모드에서 일부 항목에 크롭 이미지가 없거나 전체 사진 오버라이드일 때 1회만 업로드
      const needsSharedUpload =
        Boolean(multiImageFile) &&
        (multiPhotoMode === 'shared' ||
          (multiPhotoMode === 'crop' && targets.some(t => !t.croppedFile || t.useSharedOverride)));

      if (needsSharedUpload && multiImageFile) {
        sharedImageUrl = await uploadImage(multiImageFile);
      }

      // 물건별 크롭 이미지는 병렬 업로드로 저장 시간 단축
      const resolvedImageUrls = await Promise.all(
        targets.map(async (candidate) => {
          if (multiPhotoMode === 'none') return undefined;
          if (multiPhotoMode === 'crop' && candidate.croppedFile && !candidate.useSharedOverride) {
            try {
              return await uploadImage(candidate.croppedFile);
            } catch (cropUploadErr) {
              console.warn('[Multi] Cropped image upload failed, falling back to shared:', cropUploadErr);
              return sharedImageUrl;
            }
          }
          return sharedImageUrl;
        })
      );

      for (let i = 0; i < targets.length; i++) {
        const candidate = targets[i];
        await createItem(
          selectedSectionId,
          candidate.name.trim(),
          candidate.description?.trim() || undefined,
          resolvedImageUrls[i],
          Math.max(1, candidate.quantity || 1),
          candidate.tags,
          candidate.hasExpiration ? (candidate.expirationDate || null) : null,
          isOwner ? Boolean(candidate.isPrivate) : false
        );
      }

      localStorage.setItem('wii_last_used_location', JSON.stringify({
        spaceId: selectedSpaceId,
        storageId: selectedStorageId,
        sectionId: selectedSectionId
      }));
      // 홈 '최근 정리한 물건' 노출 개수를 방금 다중 등록한 개수만큼 유동 확장 (최소 6개)
      try {
        localStorage.setItem('wii_home_recent_limit', String(Math.max(6, targets.length)));
      } catch {}

      triggerHaptic('success');
      showToast(`🎉 ${targets.length}개 물건을 한 번에 등록했어요!`, 3400, 'success');

      setMultiImageFile(null);
      setMultiImagePreview(null);
      setMultiCandidates([]);
      setIsLocationPickerExpanded(false);
      scrollToTop();
    } catch (err: any) {
      console.error('[Multi] Batch save failed:', err);
      showToast('일괄 등록 중 오류가 발생했어요: ' + (err?.message || ''), 3000, 'error');
    } finally {
      setIsSavingMulti(false);
      setTimeout(scrollToTop, 100);
    }
  };

  const selectedMultiCount = useMemo(
    () => multiCandidates.filter(c => c.selected && c.name.trim().length > 0).length,
    [multiCandidates]
  );

  const hasMultiDraft = Boolean(multiImagePreview || multiCandidates.length > 0);

  // [Phase 3 Step 4] 다중 등록 카드 제거 (즉시 제거 + 4초 실행 취소 토스트)
  const handleRemoveMultiCandidate = (targetId: string) => {
    const idx = multiCandidates.findIndex(c => c.id === targetId);
    if (idx === -1) return;
    const removed = multiCandidates[idx];

    triggerHaptic('tickWeak');
    setMultiCandidates(prev => prev.filter(c => c.id !== targetId));

    const label = removed.name.trim() ? `"${removed.name.trim()}"` : '항목';
    showUndoToast({
      message: `${label}을(를) 목록에서 뺐어요.`,
      duration: 4000,
      onUndo: () => {
        setMultiCandidates(prev => {
          if (prev.some(c => c.id === removed.id)) return prev;
          const next = [...prev];
          const insertAt = Math.min(idx, next.length);
          next.splice(insertAt, 0, removed);
          return next;
        });
      },
    });
  };

  // [Phase 3 Step 4] 1컷 다중 모드 나가기(취소/닫기) 핸들러
  const handleMultiCancelOrClose = async () => {
    triggerHaptic('tap');
    if (hasMultiDraft) {
      const ok = await showCustomConfirm(
        '다중 등록을 취소하고 나갈까요?\n인식된 목록과 사진이 초기화돼요.',
        {
          title: '다중 등록 취소',
          confirmText: '나가기',
          cancelText: '계속 작성',
          isDanger: true,
        }
      );
      if (!ok) return;
    }
    setMultiImageFile(null);
    setMultiImagePreview(null);
    setMultiCandidates([]);
    setIsLocationPickerExpanded(false);
    onNavigateTab('home');
  };

  // ==========================================
  // [제출] 물건 등록 완료
  // ==========================================
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      alert('물건 이름을 입력해 주세요.');
      return;
    }
    if (!selectedSectionId) {
      alert('세부 보관 위치까지 모두 선택해 주세요.');
      return;
    }

    // [Phase 3 Step 1] 같은 위치에 같은 이름의 물건이 이미 있으면 수량 합치기 우선 제안
    if (exactSameLocationMatch) {
      const existing = exactSameLocationMatch.item;
      const prevQty = Math.max(1, existing.quantity || 1);
      const addQty = Math.max(1, quantity || 1);
      const shouldMerge = await showCustomConfirm(
        `"${existing.name}"(현재 ${prevQty}개)이(가) 이미 이 위치에 등록되어 있어요.\n기존 물건에 수량을 합칠까요? (${prevQty}개 → ${prevQty + addQty}개)`,
        {
          title: '이미 같은 위치에 있는 물건이에요',
          confirmText: `수량 합치기 (${prevQty + addQty}개)`,
          cancelText: '별도로 새로 등록',
        }
      );
      if (shouldMerge) {
        await handleMergeQuantity(existing);
        return;
      }
    }

    try {
      setIsUploading(true);
      let uploadedUrl = '';
      
      if (imageFile) {
        uploadedUrl = await uploadImage(imageFile);
      }

      const uncommittedTag = tagInput.trim();
      const finalTags = (uncommittedTag && !tags.includes(uncommittedTag))
        ? [...tags, uncommittedTag]
        : tags;

      await createItem(
        selectedSectionId,
        name.trim(),
        description.trim() || undefined,
        uploadedUrl || undefined,
        quantity,
        finalTags,
        hasExpiration ? (expirationDate || null) : null,
        isOwner ? isPrivate : false
      );

      // 1) 마지막 사용 위치 영구 기억 및 홈 최근 노출 개수 기본값(6개) 복귀
      localStorage.setItem('wii_last_used_location', JSON.stringify({
        spaceId: selectedSpaceId,
        storageId: selectedStorageId,
        sectionId: selectedSectionId
      }));
      try {
        localStorage.removeItem('wii_home_recent_limit');
      } catch {}

      const registeredItemName = name.trim();
      triggerHaptic('success');
      showToast(`🎉 "${registeredItemName}" 등록 완료! 같은 위치에 다음 물건을 바로 등록할 수 있어요.`, 3500, 'success');

      // 2) 드래프트 소거 및 물건 세부 정보만 초기화 (선택된 위치 3단계는 그대로 유지!)
      resetItemFormAfterSave();

      // 3) 최상단(Top)으로 부드럽게 스크롤하여 다음 물건 등록 준비
      scrollToTop();
    } catch (err: any) {
      console.error(err);
      alert('등록 중 에러가 발생했습니다: ' + err.message);
    } finally {
      setIsUploading(false);
      setTimeout(scrollToTop, 100);
    }
  };

  // 취소 처리 (작성 중 내용 있으면 confirm 확인, 폼 초기화 후 home 이동)
  const handleCancel = () => {
    triggerHaptic('tap');
    const hasContent = checkHasContent();

    if (hasContent) {
      if (!window.confirm('물건 등록을 취소하시겠습니까?\n작성 중인 내용이 초기화됩니다.')) {
        return;
      }
    }

    // 드래프트 삭제 및 상태 초기화
    isNavigatingAwayRef.current = true;
    localStorage.removeItem('wii_add_item_draft');
    sessionStorage.removeItem('wii_add_item_draft');
    clearDraftImageStore();
    setHasRestoredDraft(false);
    setName('');
    setDescription('');
    setQuantity(1);
    setTags([]);
    setTagInput('');
    setImageFile(null);
    setImagePreview(null);
    setHasExpiration(false);
    setExpirationDate('');
    setIsPrivate(false);
    setSelectedSpaceId('');
    setSelectedStorageId('');
    setSelectedSectionId('');
    onNavigateTab('home');
  };

  // 다른 탭 전환 시 미저장 내용 확인 가드 연동
  useEffect(() => {
    if (!registerTabLeaveHandler) return;

    const unregister = registerTabLeaveHandler((targetTab, params) => {
      // 1) 제출 완료 후 이동이거나 취소 확정 후 이동인 경우 무조건 통과
      if (isNavigatingAwayRef.current) {
        return true;
      }

      // 2) 설정 탭의 '새 보관위치(공간/수납처/세부위치) 추가'로 리다이렉트하는 경우 통과 (드래프트 유지)
      if (params?.subPage === 'add' || sessionStorage.getItem('wii_location_add_redirect') === 'add') {
        return true;
      }

      // 3) 작성 중인 내용이 있는 경우 확인 모달 표시
      if (checkHasContent()) {
        triggerHaptic('tap');
        const confirmed = window.confirm('물건 등록을 취소하시겠습니까?\n작성 중인 내용이 초기화됩니다.');
        if (!confirmed) {
          return false; // 화면 유지 (탭 전환 중단)
        }

        // 확인 시 내용 초기화 및 드래프트 삭제 후 이동 허용
        isNavigatingAwayRef.current = true;
        localStorage.removeItem('wii_add_item_draft');
        sessionStorage.removeItem('wii_add_item_draft');
        clearDraftImageStore();
        setHasRestoredDraft(false);
        setName('');
        setDescription('');
        setQuantity(1);
        setTags([]);
        setTagInput('');
        setImageFile(null);
        setImagePreview(null);
        setHasExpiration(false);
        setExpirationDate('');
        setIsPrivate(false);
        setSelectedSpaceId('');
        setSelectedStorageId('');
        setSelectedSectionId('');
        return true;
      }

      // 내용이 없으면 경고 없이 바로 이동 허용
      localStorage.removeItem('wii_add_item_draft');
      sessionStorage.removeItem('wii_add_item_draft');
      setHasRestoredDraft(false);
      return true;
    });

    return unregister;
  }, [
    registerTabLeaveHandler,
    name,
    description,
    imagePreview,
    imageFile,
    tags,
    expirationDate,
    selectedSpaceId,
    selectedStorageId,
    selectedSectionId
  ]);

  // 안드로이드/토스 뒤로가기 시 취소 핸들러 연동
  useEffect(() => {
    if (!registerBackHandler) return;
    const unregister = registerBackHandler(() => {
      handleCancel();
      return true;
    });
    return unregister;
  }, [registerBackHandler, name, description, imagePreview, tags, expirationDate, selectedSpaceId, selectedStorageId, selectedSectionId]);

  // 브라우저 닫기/새로고침 시 미저장 데이터 이탈 방지 경고
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (checkHasContent() && !isNavigatingAwayRef.current) {
        e.preventDefault();
        e.returnValue = '';
        return '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [
    name,
    description,
    imagePreview,
    imageFile,
    tags,
    expirationDate,
    selectedSpaceId,
    selectedStorageId,
    selectedSectionId
  ]);

  if (!canEditItems) {
    return (
      <div
        className="page-transition"
        style={{
          flex: 1,
          minHeight: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '28px 24px',
          textAlign: 'center',
          gap: '12px',
        }}
      >
        <div
          style={{
            width: '56px',
            height: '56px',
            borderRadius: '50%',
            background: '#f3f4f6',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '26px',
          }}
        >
          👀
        </div>
        <h3 style={{ margin: 0, fontSize: '17px', fontWeight: '700', color: 'var(--text-primary)' }}>
          보기 전용 권한으로 참여 중이에요
        </h3>
        <p style={{ margin: 0, fontSize: '13.5px', color: 'var(--text-secondary)', lineHeight: '1.55' }}>
          이 가족 보관소에서는 물건 찾기만 가능해요.<br />
          물건을 등록·수정하려면 보관소 소유자에게<br />
          <strong>&apos;공동 편집&apos;</strong> 권한을 요청해 주세요.
        </p>
        <button
          type="button"
          className="btn-primary"
          onClick={() => {
            triggerHaptic('tap');
            onNavigateTab('home');
          }}
          style={{ marginTop: '8px', padding: '11px 22px', width: 'auto', minHeight: '42px', height: 'auto', fontSize: '14px' }}
        >
          홈으로 돌아가기
        </button>
      </div>
    );
  }

  return (
    <div
      className="page-transition"
      style={{
        flex: 1,
        minHeight: 0,
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden'
      }}
    >
      {/* 1. 고정 상단 헤더 (물건 정보 수정 바텀시트와 동일 구조 + 단건/1컷 다중 전환) */}
      <div
        style={{
          flexShrink: 0,
          padding: '12px 20px 10px 20px',
          background: 'var(--bg-app)',
          borderBottom: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '10px'
        }}
      >
        <h2 className="h2-title" style={{ fontSize: '19px', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '7px', margin: 0, whiteSpace: 'nowrap' }}>
          <Plus size={19} color="var(--toss-blue)" />
          <span>물건 등록</span>
        </h2>

        {/* 단건 등록 ↔ ✨ 1컷 다중 등록 모드 토글 */}
        <div
          style={{
            display: 'inline-flex',
            background: '#eef1f5',
            padding: '3px',
            borderRadius: '10px',
            gap: '2px',
            flexShrink: 0,
          }}
        >
          <button
            type="button"
            onClick={() => {
              triggerHaptic('tickWeak');
              setAddMode('single');
            }}
            style={{
              padding: '5px 10px',
              borderRadius: '8px',
              border: 'none',
              background: addMode === 'single' ? '#ffffff' : 'transparent',
              color: addMode === 'single' ? 'var(--text-primary)' : 'var(--text-tertiary)',
              boxShadow: addMode === 'single' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
              fontSize: '12px',
              fontWeight: '700',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            단건
          </button>
          <button
            type="button"
            onClick={() => {
              triggerHaptic('tickWeak');
              setAddMode('multi');
            }}
            style={{
              padding: '5px 10px',
              borderRadius: '8px',
              border: 'none',
              background: addMode === 'multi' ? '#ffffff' : 'transparent',
              color: addMode === 'multi' ? 'var(--toss-blue)' : 'var(--text-tertiary)',
              boxShadow: addMode === 'multi' ? '0 1px 3px rgba(49,130,246,0.14)' : 'none',
              fontSize: '12px',
              fontWeight: '700',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '3px',
              whiteSpace: 'nowrap',
            }}
          >
            <Sparkles size={12} />
            <span>1컷 다중</span>
          </button>
        </div>
      </div>

      {/* 2. 가운데 독립 스크롤 본문 */}
      <div
        ref={bodyScrollRef}
        className="no-scrollbar"
        style={{
          flex: 1,
          minHeight: 0,
          overflowY: 'auto',
          overflowX: 'hidden',
          padding: '16px 20px 24px 20px',
          WebkitOverflowScrolling: 'touch'
        }}
      >
        {addMode === 'multi' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {/* 1) 서랍/선반 1컷 사진 촬영/선택 영역 */}
            <div className="form-group" style={{ marginBottom: 0 }}>
              {multiImagePreview ? (
                <div style={{ position: 'relative', width: '100%', height: '180px', borderRadius: 'var(--radius-sm)', overflow: 'hidden', background: '#f8f9fa', border: isAnalyzingMulti ? '1.5px solid var(--toss-blue)' : '1px solid var(--border-medium)' }}>
                  <img
                    src={multiImagePreview}
                    alt="drawer preview"
                    onClick={() => !isAnalyzingMulti && setIsImagePickerOpen(true)}
                    style={{ width: '100%', height: '100%', objectFit: 'contain', background: '#f8f9fa', cursor: isAnalyzingMulti ? 'default' : 'pointer' }}
                  />
                  {isAnalyzingMulti && (
                    <div
                      style={{
                        position: 'absolute',
                        left: '50%',
                        bottom: '10px',
                        transform: 'translateX(-50%)',
                        background: 'rgba(17, 24, 39, 0.82)',
                        color: '#fff',
                        fontSize: '12px',
                        fontWeight: '600',
                        padding: '6px 12px',
                        borderRadius: '16px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      <Loader2 size={13} className="animate-spin" />
                      <span>AI가 사진 속 여러 물건을 분해하는 중...</span>
                    </div>
                  )}
                  {!isAnalyzingMulti && (
                    <button
                      type="button"
                      onClick={() => {
                        setMultiImageFile(null);
                        setMultiImagePreview(null);
                        setMultiCandidates([]);
                      }}
                      style={{ position: 'absolute', top: '8px', right: '8px', background: 'rgba(0,0,0,0.6)', border: 'none', borderRadius: '50%', width: '28px', height: '28px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
                    >
                      <X size={16} color="#fff" />
                    </button>
                  )}
                </div>
              ) : (
                <div
                  onClick={() => setIsImagePickerOpen(true)}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    minHeight: '112px',
                    border: '2px dashed rgba(49, 130, 246, 0.45)',
                    borderRadius: '14px',
                    cursor: 'pointer',
                    gap: '7px',
                    background: 'rgba(49, 130, 246, 0.04)',
                    padding: '16px 14px',
                    textAlign: 'center',
                  }}
                >
                  <div style={{ width: '40px', height: '40px', borderRadius: '50%', background: 'rgba(49, 130, 246, 0.12)', color: 'var(--toss-blue)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Camera size={20} />
                  </div>
                  <span style={{ fontSize: '14.5px', color: 'var(--text-primary)', fontWeight: '700' }}>
                    서랍·선반 전체를 1장으로 찍어보세요
                  </span>
                  <span style={{ fontSize: '12px', color: 'var(--toss-blue)', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    <Sparkles size={12} /> AI가 여러 물건과 동의어 태그를 한 번에 추출해 드려요
                  </span>
                </div>
              )}

              {multiImagePreview && !isAnalyzingMulti && (
                <div style={{ marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                    <div
                      style={{
                        display: 'inline-flex',
                        background: '#eef1f5',
                        padding: '2px',
                        borderRadius: '9px',
                        gap: '2px',
                      }}
                    >
                      {([
                        { id: 'crop', label: '✂️ 개별 사진' },
                        { id: 'shared', label: '🖼️ 전체 사진' },
                        { id: 'none', label: '사진 안 함' },
                      ] as const).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            triggerHaptic('tickWeak');
                            setMultiPhotoMode(opt.id);
                          }}
                          style={{
                            padding: '4px 8px',
                            borderRadius: '7px',
                            border: 'none',
                            background: multiPhotoMode === opt.id ? '#fff' : 'transparent',
                            color: multiPhotoMode === opt.id ? 'var(--toss-blue)' : 'var(--text-tertiary)',
                            boxShadow: multiPhotoMode === opt.id ? '0 1px 2px rgba(0,0,0,0.08)' : 'none',
                            fontSize: '11.5px',
                            fontWeight: '700',
                            cursor: 'pointer',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsImagePickerOpen(true)}
                      style={{ background: 'none', border: 'none', color: 'var(--toss-blue)', fontSize: '12px', fontWeight: '700', cursor: 'pointer', padding: '2px 4px', whiteSpace: 'nowrap' }}
                    >
                      다시 찍기
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* 2) 공통 보관 위치 선택 */}
            <EditLocationPicker
              spaceId={selectedSpaceId}
              storageId={selectedStorageId}
              sectionId={selectedSectionId}
              onChangeSpaceId={setSelectedSpaceId}
              onChangeStorageId={setSelectedStorageId}
              onChangeSectionId={setSelectedSectionId}
              isExpanded={isLocationPickerExpanded}
              onExpandedChange={setIsLocationPickerExpanded}
            />

            {/* 3) AI 추출 물건 체크리스트 */}
            <div style={{
              background: '#fff',
              border: '1px solid var(--border-medium)',
              borderRadius: '14px',
              padding: '12px 14px',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                <span style={{ fontSize: '13.5px', fontWeight: '700', color: 'var(--text-primary)', whiteSpace: 'nowrap' }}>
                  인식된 물건 {multiCandidates.length > 0 ? `(${selectedMultiCount}/${multiCandidates.length})` : ''}
                </span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexShrink: 0 }}>
                  {multiCandidates.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const allSelected = multiCandidates.every(c => c.selected);
                        setMultiCandidates(prev => prev.map(c => ({ ...c, selected: !allSelected })));
                      }}
                      style={{ background: '#f3f4f6', border: 'none', borderRadius: '8px', padding: '4px 8px', fontSize: '11.5px', fontWeight: '700', color: 'var(--text-secondary)', cursor: 'pointer', whiteSpace: 'nowrap' }}
                    >
                      {multiCandidates.every(c => c.selected) ? '전체 해제' : '전체 선택'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('tickWeak');
                      setMultiCandidates(prev => [
                        ...prev,
                        { id: `multi-manual-${Date.now()}`, name: '', quantity: 1, tags: [], selected: true }
                      ]);
                    }}
                    style={{ background: 'rgba(49, 130, 246, 0.08)', border: 'none', borderRadius: '8px', padding: '4px 8px', fontSize: '11.5px', fontWeight: '700', color: 'var(--toss-blue)', cursor: 'pointer', whiteSpace: 'nowrap' }}
                  >
                    + 추가
                  </button>
                </div>
              </div>

              {multiCandidates.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '18px 8px', fontSize: '12.5px', color: 'var(--text-tertiary)', lineHeight: '1.5' }}>
                  {isAnalyzingMulti
                    ? '사진 속 물건들을 분석하고 있어요...'
                    : '위에서 서랍이나 선반 사진을 올리면 물건 목록이 자동으로 채워져요.'}
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {multiCandidates.map((cand) => {
                    const normCand = cand.name.replace(/\s+/g, '').toLowerCase();
                    const isDupInSection = Boolean(
                      normCand.length >= 2 &&
                      selectedSectionId &&
                      items.some(it => it.section_id === selectedSectionId && it.name.replace(/\s+/g, '').toLowerCase() === normCand)
                    );

                    return (
                      <div
                        key={cand.id}
                        style={{
                          padding: '10px 10px',
                          borderRadius: '11px',
                          border: cand.selected ? '1px solid rgba(49, 130, 246, 0.35)' : '1px solid var(--border-light)',
                          background: cand.selected ? 'rgba(49, 130, 246, 0.03)' : '#fafafa',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '6px',
                          opacity: cand.selected ? 1 : 0.65,
                        }}
                      >
                        {/* 1줄: 체크 + 썸네일 + 넓은 이름 입력 + 삭제 */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <input
                            type="checkbox"
                            checked={cand.selected}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              setMultiCandidates(prev => prev.map(c => c.id === cand.id ? { ...c, selected: checked } : c));
                            }}
                            style={{ width: '17px', height: '17px', accentColor: 'var(--toss-blue)', flexShrink: 0, cursor: 'pointer' }}
                          />
                          {multiPhotoMode !== 'none' && (
                            (multiPhotoMode === 'crop' && !cand.useSharedOverride && cand.croppedPreview) || multiImagePreview
                          ) && (
                            <img
                              src={(multiPhotoMode === 'crop' && !cand.useSharedOverride && cand.croppedPreview) ? cand.croppedPreview : (multiImagePreview || '')}
                              alt={cand.name || 'item'}
                              onClick={() => {
                                triggerHaptic('tap');
                                setPreviewMultiCandidateId(cand.id);
                              }}
                              title="탭하여 사진 크게 보기"
                              style={{
                                width: '40px',
                                height: '40px',
                                borderRadius: '8px',
                                objectFit: 'cover',
                                flexShrink: 0,
                                background: '#f3f4f6',
                                border: '1px solid var(--border-medium)',
                                cursor: 'pointer',
                              }}
                            />
                          )}
                          <input
                            type="text"
                            value={cand.name}
                            placeholder="물건 이름 입력"
                            onChange={(e) => {
                              const val = e.target.value;
                              setMultiCandidates(prev => prev.map(c => c.id === cand.id ? { ...c, name: val } : c));
                            }}
                            style={{
                              flex: 1,
                              minWidth: 0,
                              border: '1px solid var(--border-medium)',
                              borderRadius: '8px',
                              padding: '7px 10px',
                              fontSize: '14px',
                              fontWeight: '600',
                              background: '#fff',
                              color: 'var(--text-primary)',
                            }}
                          />
                          <button
                            type="button"
                            title="항목 제거"
                            onClick={() => handleRemoveMultiCandidate(cand.id)}
                            style={{ background: 'none', border: 'none', color: 'var(--text-tertiary)', cursor: 'pointer', padding: '4px', display: 'flex', flexShrink: 0 }}
                          >
                            <X size={16} />
                          </button>
                        </div>

                        {/* 2줄: 수량 조절 + 상세 옵션 버튼 + 배지/태그 */}
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', paddingLeft: '25px', flexWrap: 'wrap' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', background: '#fff', border: '1px solid var(--border-light)', borderRadius: '8px', padding: '2px 4px' }}>
                              <button
                                type="button"
                                onClick={() => setMultiCandidates(prev => prev.map(c => c.id === cand.id ? { ...c, quantity: Math.max(1, c.quantity - 1) } : c))}
                                style={{ width: '22px', height: '22px', borderRadius: '6px', border: 'none', background: '#f3f4f6', fontWeight: '700', cursor: 'pointer', padding: 0, fontSize: '13px' }}
                              >
                                -
                              </button>
                              <span style={{ fontSize: '12.5px', fontWeight: '700', minWidth: '20px', textAlign: 'center' }}>{cand.quantity}</span>
                              <button
                                type="button"
                                onClick={() => setMultiCandidates(prev => prev.map(c => c.id === cand.id ? { ...c, quantity: Math.min(99, c.quantity + 1) } : c))}
                                style={{ width: '22px', height: '22px', borderRadius: '6px', border: 'none', background: '#f3f4f6', fontWeight: '700', cursor: 'pointer', padding: 0, fontSize: '13px' }}
                              >
                                +
                              </button>
                            </div>

                            <button
                              type="button"
                              title="상세 옵션 편집 (유통기한·태그·메모)"
                              onClick={() => {
                                triggerHaptic('tap');
                                setEditingMultiTagInput('');
                                setEditingMultiCandidateId(cand.id);
                              }}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                padding: '4px 8px',
                                borderRadius: '8px',
                                border: 'none',
                                background: (cand.hasExpiration || cand.description?.trim() || cand.isPrivate)
                                  ? 'rgba(49, 130, 246, 0.1)'
                                  : '#eef1f5',
                                color: (cand.hasExpiration || cand.description?.trim() || cand.isPrivate)
                                  ? 'var(--toss-blue)'
                                  : 'var(--text-secondary)',
                                fontSize: '11.5px',
                                fontWeight: '700',
                                cursor: 'pointer',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              <SlidersHorizontal size={12} />
                              <span>상세 옵션</span>
                            </button>
                          </div>
                        </div>

                        {(cand.tags.length > 0 || isDupInSection || cand.hasExpiration || cand.isPrivate || cand.description?.trim()) && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap', paddingLeft: '25px' }}>
                            {isDupInSection && (
                              <span style={{ fontSize: '10.5px', fontWeight: '700', color: '#b45309', background: '#fef3c7', padding: '1px 6px', borderRadius: '6px' }}>
                                ⚠️ 같은 위치에 이미 있음
                              </span>
                            )}
                            {cand.hasExpiration && cand.expirationDate && (
                              <span style={{ fontSize: '10.5px', fontWeight: '700', color: '#0369a1', background: '#e0f2fe', padding: '1px 6px', borderRadius: '6px' }}>
                                📅 {cand.expirationDate}
                              </span>
                            )}
                            {cand.isPrivate && (
                              <span style={{ fontSize: '10.5px', fontWeight: '700', color: '#6d28d9', background: '#ede9fe', padding: '1px 6px', borderRadius: '6px' }}>
                                🔒 나만 보기
                              </span>
                            )}
                            {cand.description?.trim() && (
                              <span style={{ fontSize: '10.5px', fontWeight: '600', color: '#4b5563', background: '#f3f4f6', padding: '1px 6px', borderRadius: '6px' }}>
                                📝 메모
                              </span>
                            )}
                            {cand.tags.map((tag, tIdx) => (
                              <span key={tIdx} style={{ fontSize: '11px', color: 'var(--text-secondary)', background: '#eef1f5', padding: '1px 6px', borderRadius: '6px' }}>
                                #{tag}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ) : (
        <>
        <form id="add-item-form" onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        
        {/* 1. 스마트폰 카메라 연동 및 이미지 업로드 (사진 먼저 올려 AI 자동 입력 유도) */}
        <div className="form-group" style={{ marginBottom: 0 }}>
          {imagePreview ? (
            <div style={{ position: 'relative', width: '100%', height: '164px', borderRadius: 'var(--radius-sm)', overflow: 'hidden', background: '#f8f9fa', border: isAnalyzingImage ? '1.5px solid var(--toss-blue)' : '1px solid var(--border-medium)' }}>
              <img 
                src={imagePreview} 
                alt="preview" 
                onClick={() => setIsImagePickerOpen(true)}
                title="탭하여 사진 변경"
                style={{ width: '100%', height: '100%', objectFit: 'contain', background: '#f8f9fa', cursor: 'pointer' }} 
              />
              {isAnalyzingImage && (
                <div
                  style={{
                    position: 'absolute',
                    left: '50%',
                    bottom: '10px',
                    transform: 'translateX(-50%)',
                    background: 'rgba(17, 24, 39, 0.78)',
                    color: '#fff',
                    fontSize: '12px',
                    fontWeight: '600',
                    padding: '5px 12px',
                    borderRadius: '16px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    whiteSpace: 'nowrap'
                  }}
                >
                  <Loader2 size={13} className="animate-spin" />
                  <span>AI가 물건 이름과 태그를 채우는 중...</span>
                </div>
              )}
              <button 
                type="button" 
                onClick={() => {
                  setImageFile(null);
                  setImagePreview(null);
                  setAiAutoFilled(false);
                }}
                style={{ position: 'absolute', top: '8px', right: '8px', background: 'rgba(0,0,0,0.6)', border: 'none', borderRadius: '50%', width: '28px', height: '28px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
              >
                <X size={16} color="#fff" />
              </button>
            </div>
          ) : (
            <div 
              onClick={() => setIsImagePickerOpen(true)}
              style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '104px', height: 'auto', border: '2px dashed rgba(49, 130, 246, 0.35)', borderRadius: 'var(--radius-sm)', cursor: 'pointer', gap: '6px', background: 'rgba(49, 130, 246, 0.04)', padding: '14px 12px' }}
            >
              <Camera size={24} color="var(--toss-blue)" />
              <span style={{ fontSize: '14px', color: 'var(--text-primary)', fontWeight: '700' }}>
                물건 사진 올리기 (촬영 / 앨범)
              </span>
              <span style={{ fontSize: '12px', color: 'var(--toss-blue)', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '4px' }}>
                <Sparkles size={12} /> 사진을 올리면 AI가 물건 이름과 태그를 자동으로 채워드려요
              </span>
            </div>
          )}
          {imagePreview && !isAnalyzingImage && (
            <div
              onClick={() => setIsImagePickerOpen(true)}
              style={{
                marginTop: '6px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '5px',
                fontSize: '12px',
                color: aiAutoFilled ? 'var(--toss-blue)' : 'var(--text-tertiary)',
                fontWeight: aiAutoFilled ? '600' : '400',
                cursor: 'pointer'
              }}
            >
              {aiAutoFilled ? (
                <>
                  <Sparkles size={12} color="var(--toss-blue)" />
                  <span>AI가 채운 값을 확인하고 틀린 부분만 수정해 주세요</span>
                </>
              ) : (
                <>
                  <Camera size={12} color="var(--text-tertiary)" />
                  <span>사진을 터치하면 다시 촬영하거나 변경할 수 있어요</span>
                </>
              )}
            </div>
          )}
        </div>

        {/* 2. 물건 이름 (AI 자동 입력 결과 확인 및 수정) */}
        <div className="form-group" style={{ marginBottom: 0 }}>
          <label className="form-label">물건 이름 *</label>
          <div style={{ position: 'relative', width: '100%' }}>
            <input 
              ref={nameInputRef}
              type="text" 
              className="input-text" 
              placeholder={isAnalyzingImage ? "🤖 AI가 사진 속 물건과 추천 태그를 인식하고 있어요..." : "사진을 올리면 자동 입력 · 직접 수정 가능"}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setAiAutoFilled(false);
              }}
              style={{ paddingRight: (name || isAnalyzingImage) ? '40px' : '14px' }}
              required
            />
            {name && !isAnalyzingImage && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('tickWeak');
                  setName('');
                  setAiAutoFilled(false);
                  nameInputRef.current?.focus();
                }}
                style={{
                  position: 'absolute',
                  right: '12px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'var(--text-tertiary)',
                  border: 'none',
                  borderRadius: '50%',
                  width: '20px',
                  height: '20px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  padding: 0,
                  color: '#fff',
                  transition: 'opacity 0.15s ease'
                }}
                title="전체 지우기"
              >
                <X size={12} strokeWidth={2.8} />
              </button>
            )}
            {isAnalyzingImage && (
              <div style={{
                position: 'absolute',
                right: '12px',
                top: '50%',
                transform: 'translateY(-50%)',
                display: 'flex',
                alignItems: 'center'
              }}>
                <Loader2 size={18} className="animate-spin" color="var(--toss-blue)" />
              </div>
            )}
          </div>

          {/* [Phase 3 Step 1] 실시간 중복·유사 물건 안내 및 수량 합치기 카드 */}
          {!isAnalyzingImage && duplicateMatches.length > 0 && (
            <div
              style={{
                marginTop: '8px',
                padding: '10px 12px',
                borderRadius: '12px',
                background: exactSameLocationMatch ? '#fffbeb' : '#f4f8ff',
                border: `1px solid ${exactSameLocationMatch ? '#fde68a' : '#dbeafe'}`,
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '6px',
                  fontSize: '12px',
                  fontWeight: '700',
                  color: exactSameLocationMatch ? '#b45309' : '#1d4ed8',
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                  <AlertCircle size={14} />
                  {exactSameLocationMatch
                    ? '같은 위치에 똑같은 물건이 이미 있어요'
                    : `이미 등록된 비슷한 물건이 있어요 (${duplicateMatches.length}개)`}
                </span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {(isDuplicateListExpanded ? duplicateMatches : duplicateMatches.slice(0, 3)).map(({ item, isSameSection, locationPath }) => {
                  const isMergingThis = mergingItemId === item.id;
                  const addQty = Math.max(1, quantity || 1);
                  return (
                    <div
                      key={item.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '8px',
                        padding: '7px 9px',
                        borderRadius: '10px',
                        background: '#ffffff',
                        border: `1px solid ${isSameSection ? '#fcd34d' : '#e5e7eb'}`,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0, flex: 1 }}>
                        {item.image_url && (
                          <img
                            src={item.image_url}
                            alt={item.name}
                            style={{
                              width: '32px',
                              height: '32px',
                              borderRadius: '7px',
                              objectFit: 'cover',
                              flexShrink: 0,
                              background: '#f3f4f6',
                            }}
                          />
                        )}
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
                            <span
                              style={{
                                fontSize: '13px',
                                fontWeight: '700',
                                color: 'var(--text-primary)',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                                maxWidth: '100%',
                              }}
                            >
                              {item.name}
                            </span>
                            <span
                              style={{
                                fontSize: '11px',
                                fontWeight: '600',
                                color: '#4b5563',
                                background: '#f3f4f6',
                                padding: '1px 6px',
                                borderRadius: '6px',
                                flexShrink: 0,
                              }}
                            >
                              {Math.max(1, item.quantity || 1)}개
                            </span>
                          </div>
                          <div
                            style={{
                              fontSize: '11.5px',
                              color: isSameSection ? '#b45309' : 'var(--text-tertiary)',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                              marginTop: '1px',
                            }}
                          >
                            {isSameSection ? `같은 위치 · ${locationPath}` : locationPath}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={isUploading || Boolean(mergingItemId)}
                        onClick={() => {
                          triggerHaptic('tap');
                          handleMergeQuantity(item);
                        }}
                        style={{
                          flexShrink: 0,
                          padding: '6px 9px',
                          borderRadius: '8px',
                          border: 'none',
                          background: isSameSection ? '#f59e0b' : 'var(--toss-blue)',
                          color: '#ffffff',
                          fontSize: '11.5px',
                          fontWeight: '700',
                          cursor: (isUploading || Boolean(mergingItemId)) ? 'not-allowed' : 'pointer',
                          opacity: (isUploading || Boolean(mergingItemId)) ? 0.65 : 1,
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {isMergingThis ? '합치는 중...' : `+${addQty} 합치기`}
                      </button>
                    </div>
                  );
                })}
              </div>

              {duplicateMatches.length > 3 && (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('tickWeak');
                    setIsDuplicateListExpanded(prev => !prev);
                  }}
                  style={{
                    alignSelf: 'center',
                    background: 'none',
                    border: 'none',
                    padding: '2px 6px',
                    fontSize: '11.5px',
                    fontWeight: '600',
                    color: exactSameLocationMatch ? '#b45309' : '#2563eb',
                    cursor: 'pointer',
                  }}
                >
                  {isDuplicateListExpanded
                    ? '접기'
                    : `+${duplicateMatches.length - 3}개 더 보기`}
                </button>
              )}
            </div>
          )}
        </div>

        {/* 3단계 보관 위치 선택/추가 (물건 수정 화면과 동일한 EditLocationPicker로 통일) */}
        <EditLocationPicker
          spaceId={selectedSpaceId}
          storageId={selectedStorageId}
          sectionId={selectedSectionId}
          onChangeSpaceId={setSelectedSpaceId}
          onChangeStorageId={setSelectedStorageId}
          onChangeSectionId={setSelectedSectionId}
          isExpanded={isLocationPickerExpanded}
          onExpandedChange={setIsLocationPickerExpanded}
        />

        {/* 선택 항목 접힘/펼침 아코디언 (유통기한 · 수량 · 태그 · 메모) */}
        <div style={{
          border: '1px solid var(--border-medium)',
          borderRadius: 'var(--radius-md)',
          background: '#fff',
          overflow: 'hidden'
        }}>
          <button
            type="button"
            onClick={(e) => {
              triggerHaptic('tickWeak');
              const btn = e.currentTarget;
              setIsExtraInfoOpen(prev => {
                const next = !prev;
                if (next) {
                  requestAnimationFrame(() => {
                    requestAnimationFrame(() => {
                      btn.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    });
                  });
                }
                return next;
              });
            }}
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
              padding: '13px 14px',
              border: 'none',
              background: isExtraInfoOpen ? 'var(--bg-subtle)' : '#fff',
              cursor: 'pointer',
              textAlign: 'left'
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', minWidth: 0, flex: 1 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '14px', fontWeight: '700', color: 'var(--text-primary)' }}>
                  추가 정보 입력
                </span>
                <span style={{ fontSize: '12px', color: 'var(--text-tertiary)', fontWeight: '500' }}>
                  (선택)
                </span>
                {tags.length > 0 && (
                  <span style={{ fontSize: '11px', fontWeight: '700', color: 'var(--toss-blue)', background: 'var(--toss-blue-light)', padding: '2px 7px', borderRadius: '10px' }}>
                    태그 {tags.length}
                  </span>
                )}
                {quantity > 1 && (
                  <span style={{ fontSize: '11px', fontWeight: '700', color: 'var(--text-secondary)', background: 'var(--bg-subtle)', padding: '2px 7px', borderRadius: '10px' }}>
                    수량 {quantity}
                  </span>
                )}
                {hasExpiration && expirationDate && (
                  <span style={{ fontSize: '11px', fontWeight: '700', color: '#d97706', background: '#fef3c7', padding: '2px 7px', borderRadius: '10px' }}>
                    유통기한
                  </span>
                )}
                {description.trim() && (
                  <span style={{ fontSize: '11px', fontWeight: '700', color: 'var(--text-secondary)', background: 'var(--bg-subtle)', padding: '2px 7px', borderRadius: '10px' }}>
                    메모
                  </span>
                )}
              </div>
              {!isExtraInfoOpen && tags.length === 0 && quantity <= 1 && !(hasExpiration && expirationDate) && !description.trim() && (
                <span style={{ fontSize: '12px', color: 'var(--text-tertiary)' }}>
                  유통기한 · 수량 · 태그 · 메모
                </span>
              )}
            </div>
            <ChevronDown
              size={18}
              color="var(--text-tertiary)"
              style={{
                flexShrink: 0,
                transform: isExtraInfoOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                transition: 'transform 0.2s ease'
              }}
            />
          </button>

          {isExtraInfoOpen && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', padding: '12px', borderTop: '1px solid var(--border-subtle)' }}>
        {/* 유통기한 설정 (ON/OFF 스위치 + 원터치 기간 칩) */}
        <ExpirationDateField
          hasExpiration={hasExpiration}
          expirationDate={expirationDate}
          onChangeHasExpiration={setHasExpiration}
          onChangeExpirationDate={setExpirationDate}
        />

        {/* 개인 물건 설정 (보관소 소유자만 설정 가능) */}
        {ENABLE_FAMILY_SYNC && isOwner && (
          <div className="form-group" style={{ marginBottom: 0 }}>
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '10px',
              padding: '12px 14px',
              background: 'var(--bg-subtle)',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid var(--border-medium)'
            }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                <span style={{ fontSize: '14px', fontWeight: '600', color: 'var(--text-primary)' }}>
                  🔒 개인 물건 (가족 공유 시 숨기기)
                </span>
                <span style={{ fontSize: '12px', color: 'var(--text-tertiary)' }}>
                  체크하면 나에게만 보이고 가족 참가자에게는 숨겨집니다.
                </span>
              </div>
              <input 
                type="checkbox" 
                checked={isPrivate} 
                onChange={(e) => {
                  triggerHaptic('tickWeak');
                  setIsPrivate(e.target.checked);
                }} 
                style={{ cursor: 'pointer', width: '18px', height: '18px', flexShrink: 0 }}
              />
            </div>
          </div>
        )}

        {/* 수량 (컴팩트 1줄 그룹 카드) */}
        <div
          className="form-group"
          style={{
            marginBottom: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '10px 14px',
            background: 'var(--bg-subtle)',
            borderRadius: 'var(--radius-sm)',
            border: '1px solid var(--border-medium)'
          }}
        >
          <label className="form-label" style={{ margin: 0, fontSize: '14px' }}>수량</label>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <button 
              type="button"
              onClick={() => {
                triggerHaptic('basicMedium');
                setQuantity(prev => Math.max(1, prev - 1));
              }}
              style={{
                border: '1px solid var(--border-medium)',
                background: '#fff',
                color: 'var(--toss-blue)',
                width: '32px',
                height: '32px',
                borderRadius: '50%',
                fontWeight: '700',
                fontSize: '16px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                padding: 0
              }}
            >
              -
            </button>
            <span style={{ fontSize: '16px', fontWeight: '700', minWidth: '24px', textAlign: 'center', color: 'var(--text-primary)' }}>
              {quantity}
            </span>
            <button 
              type="button"
              onClick={() => {
                triggerHaptic('basicMedium');
                setQuantity(prev => prev + 1);
              }}
              style={{
                border: '1px solid var(--border-medium)',
                background: '#fff',
                color: 'var(--toss-blue)',
                width: '32px',
                height: '32px',
                borderRadius: '50%',
                fontWeight: '700',
                fontSize: '16px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                padding: 0
              }}
            >
              +
            </button>
          </div>
        </div>

        {/* 태그 등록 (스마트 토글 + 중복 제거) */}
        <TagEditorField
          tags={tags}
          tagInput={tagInput}
          allTags={allTags}
          onChangeTags={setTags}
          onChangeTagInput={setTagInput}
        />

        {/* 상세 설명 (독립 그룹 카드) */}
        <div
          className="form-group"
          style={{
            marginBottom: 0,
            padding: '12px 14px',
            background: 'var(--bg-subtle)',
            borderRadius: 'var(--radius-sm)',
            border: '1px solid var(--border-medium)'
          }}
        >
          <label className="form-label" style={{ fontSize: '14px', marginBottom: '8px' }}>설명 및 메모</label>
          <textarea 
            className="input-text"
            style={{ minHeight: '76px', resize: 'vertical', background: '#fff' }}
            placeholder="물건에 대한 설명이나 메모를 남겨보세요."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>
            </div>
          )}
        </div>

        </form>
        </>
        )}
      </div>

      {/* 3. 고정 하단 액션 푸터 ([저장] [취소] - 물건 정보 수정 바텀시트와 동일 구조) */}
      <div
        style={{
          flexShrink: 0,
          padding: '12px 20px max(20px, env(safe-area-inset-bottom)) 20px',
          background: 'rgba(255, 255, 255, 0.98)',
          borderTop: '1px solid var(--border-subtle)',
          display: 'flex',
          gap: '8px'
        }}
      >
        {addMode === 'multi' ? (
          <>
            <button
              type="button"
              onClick={handleSaveMultiItems}
              className="btn-primary"
              disabled={isSavingMulti || isAnalyzingMulti || selectedMultiCount === 0}
              style={{
                flex: 2,
                minHeight: '46px',
                height: 'auto',
                padding: 0,
                fontSize: '15px',
                fontWeight: '700',
                opacity: (isSavingMulti || isAnalyzingMulti || selectedMultiCount === 0) ? 0.55 : 1,
              }}
            >
              {isSavingMulti ? (
                <>
                  <Loader2 className="animate-spin" size={18} />
                  일괄 저장 중...
                </>
              ) : (
                `${selectedMultiCount}개 한 번에 저장`
              )}
            </button>
            <button
              type="button"
              onClick={handleMultiCancelOrClose}
              className="btn-secondary"
              disabled={isSavingMulti || isAnalyzingMulti}
              style={{ flex: 1, minHeight: '46px', height: 'auto', padding: 0, fontSize: '14.5px', fontWeight: '600' }}
            >
              {hasMultiDraft ? '취소' : '닫기'}
            </button>
          </>
        ) : (
          <>
            <button 
              type="submit" 
              form="add-item-form"
              className="btn-primary" 
              disabled={isUploading}
              style={{ flex: 2, minHeight: '46px', height: 'auto', padding: 0, fontSize: '15px', fontWeight: '700' }}
            >
              {isUploading ? (
                <>
                  <Loader2 className="animate-spin" size={18} />
                  저장 중...
                </>
              ) : (
                '저장'
              )}
            </button>
            <button 
              type="button" 
              onClick={handleCancel}
              className="btn-secondary"
              disabled={isUploading}
              style={{ flex: 1, minHeight: '46px', height: 'auto', padding: 0, fontSize: '14.5px', fontWeight: '600' }}
            >
              취소
            </button>
          </>
        )}
      </div>
      
      <style>{`
        .animate-spin {
          animation: spin 1s linear infinite;
        }
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>

      <ImagePickerBottomSheet
        isOpen={isImagePickerOpen}
        onClose={() => setIsImagePickerOpen(false)}
        onImageSelected={addMode === 'multi' ? handleMultiImageSelected : handleImageSelected}
        title={addMode === 'multi' ? '서랍·선반 1컷 다중 촬영' : '물건 사진 등록'}
        subtitle={
          addMode === 'multi'
            ? '서랍이나 선반 전체를 1장으로 찍으면 AI가 여러 물건을 한 번에 추출해요'
            : '사진을 등록하면 AI가 물건 이름과 태그를 스마트하게 자동 입력해 드려요'
        }
      />

      {/* [Phase 3 Step 4] 다중 인식 물건 사진 크게 보기 바텀시트 */}
      <BottomSheet
        isOpen={Boolean(previewMultiCandidateId)}
        onClose={() => setPreviewMultiCandidateId(null)}
        title={(() => {
          const target = multiCandidates.find(c => c.id === previewMultiCandidateId);
          return `${target?.name?.trim() || '인식된 물건'} 사진 미리보기`;
        })()}
        autoHeight
      >
        {(() => {
          const target = multiCandidates.find(c => c.id === previewMultiCandidateId);
          if (!target) return null;
          const isShowingCrop = Boolean(multiPhotoMode === 'crop' && !target.useSharedOverride && target.croppedPreview);
          const displayUrl = isShowingCrop ? (target.croppedPreview || '') : (multiImagePreview || '');
          const canToggleCrop = Boolean(multiPhotoMode === 'crop' && target.croppedPreview && multiImagePreview);

          return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', padding: '4px 0 12px 0' }}>
              <div style={{
                width: '100%',
                borderRadius: '14px',
                overflow: 'hidden',
                background: '#f8f9fa',
                border: '1px solid var(--border-medium)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                minHeight: '220px',
                maxHeight: '360px',
              }}>
                {displayUrl ? (
                  <img
                    src={displayUrl}
                    alt={target.name || 'preview'}
                    style={{ width: '100%', maxHeight: '360px', objectFit: 'contain' }}
                  />
                ) : (
                  <span style={{ fontSize: '13px', color: 'var(--text-tertiary)' }}>미리보기 이미지가 없어요.</span>
                )}
              </div>

              <div style={{ fontSize: '12px', color: 'var(--text-tertiary)', textAlign: 'center' }}>
                {isShowingCrop ? '✂️ AI가 자동으로 추출한 개별 사진이에요' : '🖼️ 서랍 전체 사진이 이 물건에 저장돼요'}
              </div>

              <div style={{ display: 'flex', gap: '8px' }}>
                {canToggleCrop && (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('tap');
                      setMultiCandidates(prev =>
                        prev.map(c => c.id === target.id ? { ...c, useSharedOverride: !c.useSharedOverride } : c)
                      );
                    }}
                    className="btn-secondary"
                    style={{ flex: 1.4, minHeight: '44px', height: 'auto', fontSize: '13.5px', fontWeight: '700' }}
                  >
                    {isShowingCrop ? '전체 사진으로 변경' : '개별 사진 다시 사용'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setPreviewMultiCandidateId(null)}
                  className="btn-primary"
                  style={{ flex: 1, minHeight: '44px', height: 'auto', fontSize: '14px', fontWeight: '700' }}
                >
                  확인
                </button>
              </div>
            </div>
          );
        })()}
      </BottomSheet>

      {/* [Phase 3 Step 4] 다중 등록 항목별 상세 옵션 편집 바텀시트 (단건 모든 옵션 동일 지원) */}
      <BottomSheet
        isOpen={Boolean(editingMultiCandidateId)}
        onClose={() => setEditingMultiCandidateId(null)}
        title={(() => {
          const target = multiCandidates.find(c => c.id === editingMultiCandidateId);
          return `${target?.name?.trim() || '물건'} 상세 옵션`;
        })()}
        footer={
          <button
            type="button"
            onClick={() => {
              const uncommittedTag = editingMultiTagInput.trim();
              if (uncommittedTag && editingMultiCandidateId) {
                setMultiCandidates(prev =>
                  prev.map(c =>
                    c.id === editingMultiCandidateId && !c.tags.includes(uncommittedTag)
                      ? { ...c, tags: [...c.tags, uncommittedTag] }
                      : c
                  )
                );
              }
              setEditingMultiTagInput('');
              setEditingMultiCandidateId(null);
            }}
            className="btn-primary"
            style={{ width: '100%', minHeight: '46px', height: 'auto', fontSize: '15px', fontWeight: '700' }}
          >
            적용 완료
          </button>
        }
      >
        {(() => {
          const target = multiCandidates.find(c => c.id === editingMultiCandidateId);
          if (!target) return null;
          const updateTarget = (patch: Partial<MultiDraftItem>) => {
            setMultiCandidates(prev => prev.map(c => c.id === target.id ? { ...c, ...patch } : c));
          };

          return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', padding: '4px 0 8px 0' }}>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label" style={{ fontSize: '13.5px', marginBottom: '6px' }}>물건 이름 *</label>
                <input
                  type="text"
                  className="input-text"
                  value={target.name}
                  placeholder="물건 이름 입력"
                  onChange={(e) => updateTarget({ name: e.target.value })}
                />
              </div>

              <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '10px 14px',
                background: 'var(--bg-subtle)',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--border-medium)',
              }}>
                <span style={{ fontSize: '14px', fontWeight: '600', color: 'var(--text-primary)' }}>수량</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <button
                    type="button"
                    onClick={() => updateTarget({ quantity: Math.max(1, target.quantity - 1) })}
                    style={{ width: '30px', height: '30px', borderRadius: '50%', border: '1px solid var(--border-medium)', background: '#fff', color: 'var(--toss-blue)', fontWeight: '700', cursor: 'pointer', padding: 0 }}
                  >
                    -
                  </button>
                  <span style={{ fontSize: '15px', fontWeight: '700', minWidth: '22px', textAlign: 'center' }}>{target.quantity}</span>
                  <button
                    type="button"
                    onClick={() => updateTarget({ quantity: Math.min(99, target.quantity + 1) })}
                    style={{ width: '30px', height: '30px', borderRadius: '50%', border: '1px solid var(--border-medium)', background: '#fff', color: 'var(--toss-blue)', fontWeight: '700', cursor: 'pointer', padding: 0 }}
                  >
                    +
                  </button>
                </div>
              </div>

              <ExpirationDateField
                hasExpiration={Boolean(target.hasExpiration)}
                expirationDate={target.expirationDate || ''}
                onChangeHasExpiration={(next) => updateTarget({ hasExpiration: next })}
                onChangeExpirationDate={(nextDate) => updateTarget({ expirationDate: nextDate })}
              />

              {ENABLE_FAMILY_SYNC && isOwner && (
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '10px',
                  padding: '12px 14px',
                  background: 'var(--bg-subtle)',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--border-medium)',
                }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                    <span style={{ fontSize: '14px', fontWeight: '600', color: 'var(--text-primary)' }}>
                      🔒 개인 물건 (가족 공유 시 숨기기)
                    </span>
                    <span style={{ fontSize: '12px', color: 'var(--text-tertiary)' }}>
                      체크하면 나에게만 보이고 가족 참가자에게는 숨겨집니다.
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(target.isPrivate)}
                    onChange={(e) => {
                      triggerHaptic('tickWeak');
                      updateTarget({ isPrivate: e.target.checked });
                    }}
                    style={{ cursor: 'pointer', width: '18px', height: '18px', flexShrink: 0 }}
                  />
                </div>
              )}

              <TagEditorField
                tags={target.tags}
                tagInput={editingMultiTagInput}
                allTags={allTags}
                onChangeTags={(nextTags) => updateTarget({ tags: nextTags })}
                onChangeTagInput={setEditingMultiTagInput}
              />

              <div
                className="form-group"
                style={{
                  marginBottom: 0,
                  padding: '12px 14px',
                  background: 'var(--bg-subtle)',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--border-medium)',
                }}
              >
                <label className="form-label" style={{ fontSize: '14px', marginBottom: '8px' }}>설명 및 메모</label>
                <textarea
                  className="input-text"
                  style={{ minHeight: '72px', resize: 'vertical', background: '#fff' }}
                  placeholder="물건에 대한 설명이나 메모를 남겨보세요."
                  value={target.description || ''}
                  onChange={(e) => updateTarget({ description: e.target.value })}
                />
              </div>
            </div>
          );
        })()}
      </BottomSheet>
    </div>
  );
};

export default AddTab;
