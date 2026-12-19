import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useData } from '../contexts/DataContext';
import { useAuth } from '../contexts/AuthContext';
import { ChevronRight, ChevronLeft, Trash2, Tag, Calendar, Camera, X, ChevronDown, Check, Plus, Layers, AlertCircle, Search, List, LayoutGrid, ArrowRightLeft } from 'lucide-react';
import BottomSheet from './BottomSheet';
import EmojiIcon from './EmojiIcon';
import { generateHapticFeedback } from '@apps-in-toss/web-framework';
import { StorageUnit, Section } from '../types';
import { getExpirationBadgeInfo } from '../utils/expiration';
import { DEFAULT_SPACE_ICONS } from '../utils/iconLoader';
import { ImagePickerBottomSheet } from './ImagePickerBottomSheet';
import InlineDeleteConfirmBar from './InlineDeleteConfirmBar';
import EditLocationPicker from './EditLocationPicker';
import ExpirationDateField from './ExpirationDateField';
import TagEditorField from './TagEditorField';
import CheckOutStatusBar from './CheckOutStatusBar';
import QuickMoveItemSheet from './QuickMoveItemSheet';
import { showToast, showCustomConfirm } from '../utils/toast';
import { ENABLE_FAMILY_SYNC } from '../version';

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


interface ExploreTabProps {
  initialParams?: {
    spaceId?: string | null;
    storageId?: string | null;
    sectionId?: string | null;
    selectedItemId?: string | null;
  } | null;
  onClearParams?: () => void;
  onZoomImage: (url: string | null) => void;
  registerBackHandler?: (handler: () => boolean) => () => void;
}

export const ExploreTab: React.FC<ExploreTabProps> = ({ 
  initialParams, 
  onClearParams, 
  onZoomImage,
  registerBackHandler
}) => {
  const { 
    spaces, storages, sections, items, loading,
    deleteItem, updateItem, uploadImage, allTags,
    createSpace, createStorage, createSection,
    moveItemsToSection, softDeleteItems
  } = useData();
  const { user, activeGroup, isOwner: authIsOwner, canEditItems, activeGroupMembers } = useAuth();
  const isOwner = Boolean(authIsOwner || (activeGroup && user && (activeGroup.owner_id === user.id || activeGroupMembers?.some(m => m.user_id === user.id && m.role === 'owner'))));

  // 파일 입력 Ref 선언 ( label 터치 오류 차단용 )
  const editFileInputRef = useRef<HTMLInputElement>(null);

  // 탐색 상태 관리
  const [selectedSpaceId, setSelectedSpaceId] = useState<string | null>(null);
  const [selectedStorageId, setSelectedStorageId] = useState<string | null>(null);
  const [selectedSectionId, setSelectedSectionId] = useState<string | null>(null);
  const [sectionSearchQuery, setSectionSearchQuery] = useState('');
  const [sectionSelectedTag, setSectionSelectedTag] = useState<string | null>(null);
  const [sectionViewMode, setSectionViewMode] = useState<'list' | 'grid'>(() => {
    try {
      return localStorage.getItem('wii_explore_view_mode') === 'grid' ? 'grid' : 'list';
    } catch {
      return 'list';
    }
  });
  const breadcrumbScrollRef = useRef<HTMLDivElement>(null);

  // [Phase 3 Step 8 UX 정리] 물건 상세 개별 이동 시트 & 칸 내 선택 정리(일괄 이동·삭제) 바텀시트 상태
  const [isQuickMoveOpen, setIsQuickMoveOpen] = useState(false);
  const [isBulkMoveOpen, setIsBulkMoveOpen] = useState(false);
  const [bulkActionMode, setBulkActionMode] = useState<'move' | 'delete'>('move');
  const [bulkMoveItemIds, setBulkMoveItemIds] = useState<string[]>([]);
  const [bulkMoveSpaceId, setBulkMoveSpaceId] = useState('');
  const [bulkMoveStorageId, setBulkMoveStorageId] = useState('');
  const [bulkMoveSectionId, setBulkMoveSectionId] = useState('');
  const [isBulkMoving, setIsBulkMoving] = useState(false);

  const openBulkMoveSheet = () => {
    if (!selectedSectionId) return;
    triggerHaptic('tap');
    const hasOtherSec = sections.some(sec => sec.id !== selectedSectionId);
    const curSec = sections.find(sec => sec.id === selectedSectionId);
    const curSt = curSec ? storages.find(st => st.id === curSec.storage_id) : undefined;
    if (hasOtherSec && curSec && curSt) {
      setBulkMoveSpaceId(curSt.space_id);
      setBulkMoveStorageId(curSt.id);
      setBulkMoveSectionId(curSec.id);
      setBulkActionMode('move');
    } else if (hasOtherSec && sections.length > 0) {
      const firstSec = sections[0];
      const firstSt = storages.find(st => st.id === firstSec.storage_id);
      setBulkMoveSpaceId(firstSt?.space_id || '');
      setBulkMoveStorageId(firstSt?.id || '');
      setBulkMoveSectionId(firstSec.id);
      setBulkActionMode('move');
    } else {
      setBulkMoveSpaceId('');
      setBulkMoveStorageId('');
      setBulkMoveSectionId('');
      setBulkActionMode('delete');
    }
    setBulkMoveItemIds(filteredItems.map(it => it.id));
    setIsBulkMoveOpen(true);
  };

  const handleConfirmBulkMove = async () => {
    if (isBulkMoving || bulkMoveItemIds.length === 0 || !bulkMoveSectionId || bulkMoveSectionId === selectedSectionId) return;
    triggerHaptic('tap');
    setIsBulkMoving(true);
    try {
      const movedCount = await moveItemsToSection(bulkMoveItemIds, bulkMoveSectionId);
      const targetSec = sections.find(s => s.id === bulkMoveSectionId);
      setIsBulkMoveOpen(false);
      setBulkMoveItemIds([]);
      triggerHaptic('success');
      showToast(`📦 물건 ${movedCount}개를 "${targetSec?.name || '선택한 위치'}"로 옮겼어요!`, 2600, 'success');
    } catch (err: any) {
      triggerHaptic('warning');
      showToast(err?.message || '물건 이동에 실패했어요. 잠시 후 다시 시도해 주세요.', 3000, 'warning');
    } finally {
      setIsBulkMoving(false);
    }
  };

  const handleConfirmBulkDelete = async () => {
    if (isBulkMoving || bulkMoveItemIds.length === 0) return;
    triggerHaptic('tap');
    setIsBulkMoving(true);
    try {
      const trashedCount = await softDeleteItems(bulkMoveItemIds);
      setIsBulkMoveOpen(false);
      setBulkMoveItemIds([]);
      triggerHaptic('success');
      showToast(`🗑️ 물건 ${trashedCount}개를 30일 휴지통으로 옮겼어요.`, 2800, 'info');
    } catch (err: any) {
      triggerHaptic('warning');
      showToast(err?.message || '물건 삭제에 실패했어요. 잠시 후 다시 시도해 주세요.', 3000, 'warning');
    } finally {
      setIsBulkMoving(false);
    }
  };

  // 세부위치 변경 시 칸 내 검색·태그 필터 자동 초기화
  useEffect(() => {
    setSectionSearchQuery('');
    setSectionSelectedTag(null);
  }, [selectedSectionId]);
  
  // 물건/수납처/세부위치 상세 바텀시트 상태
  const [viewItemId, setViewItemId] = useState<string | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [isPendingDelete, setIsPendingDelete] = useState(false);
  const [isEditLocationExpanded, setIsEditLocationExpanded] = useState(false);
  const [isEditExtraInfoOpen, setIsEditExtraInfoOpen] = useState(false);
  const [previewStorage, setPreviewStorage] = useState<StorageUnit | null>(null);
  const [previewSection, setPreviewSection] = useState<Section | null>(null);

  useEffect(() => {
    if (!isDetailOpen) {
      setIsPendingDelete(false);
      setIsEditLocationExpanded(false);
      setIsEditExtraInfoOpen(false);
    }
  }, [isDetailOpen, viewItemId]);

  // 물건 수정 상태 관리
  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editQty, setEditQty] = useState(1);
  const [editTags, setEditTags] = useState<string[]>([]);
  const [editTagInput, setEditTagInput] = useState('');
  const [editSpaceId, setEditSpaceId] = useState('');
  const [editStorageId, setEditStorageId] = useState('');
  const [editSectionId, setEditSectionId] = useState('');
  const [editImageFile, setEditImageFile] = useState<File | null>(null);
  const [editImagePreview, setEditImagePreview] = useState<string | null>(null);
  const [isUpdatingItem, setIsUpdatingItem] = useState(false);
  const [editIsPrivate, setEditIsPrivate] = useState(false);

  // 유통기한 수정 상태
  const [editHasExpiration, setEditHasExpiration] = useState(false);
  const [editExpirationDate, setEditExpirationDate] = useState('');

  // 위치 빠른 직접 추가 상태
  const [isAddingSpace, setIsAddingSpace] = useState(false);
  const [newSpaceName, setNewSpaceName] = useState('');
  const [newSpaceIcon, setNewSpaceIcon] = useState<string>(() => DEFAULT_SPACE_ICONS[0] || '🏠');
  const [showSpaceIconPicker, setShowSpaceIconPicker] = useState(false);

  const [isAddingStorage, setIsAddingStorage] = useState(false);
  const [newStorageName, setNewStorageName] = useState('');
  const [newStorageImageFile, setNewStorageImageFile] = useState<File | null>(null);
  const [newStorageImagePreview, setNewStorageImagePreview] = useState<string | null>(null);

  const [isAddingSection, setIsAddingSection] = useState(false);
  const [newSectionName, setNewSectionName] = useState('');
  const [newSectionImageFile, setNewSectionImageFile] = useState<File | null>(null);
  const [newSectionImagePreview, setNewSectionImagePreview] = useState<string | null>(null);

  const [isCreatingLoc, setIsCreatingLoc] = useState(false);
  const [imagePickerTarget, setImagePickerTarget] = useState<'storage' | 'section' | null>(null);

  const [isSpaceDropdownOpen, setIsSpaceDropdownOpen] = useState(false);
  const [isStorageDropdownOpen, setIsStorageDropdownOpen] = useState(false);
  const [isSectionDropdownOpen, setIsSectionDropdownOpen] = useState(false);

  const handleImageSelected = (file: File) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result as string;
      if (imagePickerTarget === 'storage') {
        setNewStorageImageFile(file);
        setNewStorageImagePreview(result);
      } else if (imagePickerTarget === 'section') {
        setNewSectionImageFile(file);
        setNewSectionImagePreview(result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCancelSpaceAdd = () => {
    setIsAddingSpace(false);
    setNewSpaceName('');
    setShowSpaceIconPicker(false);
  };

  const handleCancelStorageAdd = () => {
    setIsAddingStorage(false);
    setNewStorageName('');
    setNewStorageImageFile(null);
    setNewStorageImagePreview(null);
  };

  const handleCancelSectionAdd = () => {
    setIsAddingSection(false);
    setNewSectionName('');
    setNewSectionImageFile(null);
    setNewSectionImagePreview(null);
  };

  // 바텀시트 닫히거나 수정 모드 진입/해제 시 추가창 닫기
  useEffect(() => {
    if (!isEditing || !isDetailOpen) {
      handleCancelSpaceAdd();
      handleCancelStorageAdd();
      handleCancelSectionAdd();
    }
  }, [isEditing, isDetailOpen]);

  const handleQuickCreateSpace = async () => {
    if (!newSpaceName.trim()) return;
    try {
      setIsCreatingLoc(true);
      const created = await createSpace(newSpaceName.trim(), newSpaceIcon);
      triggerHaptic('success');
      setEditSpaceId(created.id);
      setEditStorageId('');
      setEditSectionId('');
      setNewSpaceName('');
      setNewSpaceIcon(DEFAULT_SPACE_ICONS[0] || '🏠');
      setShowSpaceIconPicker(false);
      setIsAddingSpace(false);
    } catch (err: any) {
      alert(err.message || '공간 추가 실패');
    } finally {
      setIsCreatingLoc(false);
    }
  };

  const handleQuickCreateStorage = async () => {
    if (!newStorageName.trim() || !editSpaceId) return;
    try {
      setIsCreatingLoc(true);
      let imageUrl: string | undefined = undefined;
      if (newStorageImageFile) {
        imageUrl = await uploadImage(newStorageImageFile);
      }
      const created = await createStorage(editSpaceId, newStorageName.trim(), '📦', imageUrl);
      triggerHaptic('success');
      setEditStorageId(created.id);
      setEditSectionId('');
      setNewStorageName('');
      setNewStorageImageFile(null);
      setNewStorageImagePreview(null);
      setIsAddingStorage(false);
    } catch (err: any) {
      alert(err.message || '수납처 추가 실패');
    } finally {
      setIsCreatingLoc(false);
    }
  };

  const handleQuickCreateSection = async () => {
    if (!newSectionName.trim() || !editStorageId) return;
    try {
      setIsCreatingLoc(true);
      let imageUrl: string | undefined = undefined;
      if (newSectionImageFile) {
        imageUrl = await uploadImage(newSectionImageFile);
      }
      const created = await createSection(editStorageId, newSectionName.trim(), undefined, imageUrl);
      triggerHaptic('success');
      setEditSectionId(created.id);
      setNewSectionName('');
      setNewSectionImageFile(null);
      setNewSectionImagePreview(null);
      setIsAddingSection(false);
    } catch (err: any) {
      alert(err.message || '세부 위치 추가 실패');
    } finally {
      setIsCreatingLoc(false);
    }
  };

  // 외부(Home/Search 등)에서 파라미터가 유입될 때 상태 동기화
  useEffect(() => {
    if (initialParams) {
      if (initialParams.sectionId) {
        const section = sections.find(se => se.id === initialParams.sectionId);
        if (section) {
          setSelectedSectionId(section.id);
          const storage = storages.find(st => st.id === section.storage_id);
          if (storage) {
            setSelectedStorageId(storage.id);
            setSelectedSpaceId(storage.space_id);
          }
        }
      } else if (initialParams.spaceId) {
        setSelectedSpaceId(initialParams.spaceId);
        setSelectedStorageId(null);
        setSelectedSectionId(null);
      }

      if (initialParams.selectedItemId) {
        setViewItemId(initialParams.selectedItemId);
        setIsDetailOpen(true);
      }

      // 파라미터 소비 후 초기화
      if (onClearParams) onClearParams();
    }
  }, [initialParams, sections, storages, onClearParams]);

  // 탐색 경로 변경 시 활성 브레드크럼 위치로 자동 가로 스크롤
  useEffect(() => {
    if (breadcrumbScrollRef.current) {
      breadcrumbScrollRef.current.scrollTo({
        left: breadcrumbScrollRef.current.scrollWidth,
        behavior: 'smooth'
      });
    }
  }, [selectedSpaceId, selectedStorageId, selectedSectionId]);

  // 엔티티 매핑
  const currentSpace = spaces.find(s => s.id === selectedSpaceId);
  const currentStorage = storages.find(s => s.id === selectedStorageId);
  const currentSection = sections.find(s => s.id === selectedSectionId);
  const currentItem = items.find(i => i.id === viewItemId);

  // 동일 이름 공간 중복 방어 렌더링 (DB 정리 전 비동기 찰나에도 화면상 1개로 표시)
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

  // 현재 필터링된 목록들 (동명 공간의 수납처까지 안전하게 통합 포함)
  const sameNameSpaceIds = useMemo(() => {
    if (!selectedSpaceId) return [];
    const targetSpace = spaces.find(s => s.id === selectedSpaceId);
    if (!targetSpace) return [selectedSpaceId];
    return spaces
      .filter(s => (s.name || '').trim().toLowerCase() === (targetSpace.name || '').trim().toLowerCase())
      .map(s => s.id);
  }, [selectedSpaceId, spaces]);

  const filteredStorages = storages.filter(st => sameNameSpaceIds.includes(st.space_id));
  const filteredSections = sections.filter(se => se.storage_id === selectedStorageId);
  const filteredItems = items.filter(it => it.section_id === selectedSectionId);

  // 현재 칸(세부위치)에 등록된 물건들의 태그 목록 (빈도순 정렬)
  const sectionTags = useMemo(() => {
    const counts = new Map<string, number>();
    filteredItems.forEach(it => {
      (it.tags || []).forEach(tag => {
        const clean = tag.trim();
        if (clean) counts.set(clean, (counts.get(clean) || 0) + 1);
      });
    });
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ko'))
      .map(([tag, count]) => ({ tag, count }));
  }, [filteredItems]);

  // 칸 내 검색어 + 태그 필터링이 적용된 최종 표시 물건 목록
  const displayedSectionItems = useMemo(() => {
    const q = sectionSearchQuery.trim().toLowerCase();
    return filteredItems.filter(it => {
      if (sectionSelectedTag && !(it.tags || []).includes(sectionSelectedTag)) {
        return false;
      }
      if (!q) return true;
      const nameMatch = (it.name || '').toLowerCase().includes(q);
      const descMatch = (it.description || '').toLowerCase().includes(q);
      const tagMatch = (it.tags || []).some(t => t.toLowerCase().includes(q));
      return nameMatch || descMatch || tagMatch;
    });
  }, [filteredItems, sectionSelectedTag, sectionSearchQuery]);

  // 특정 공간(및 동명 공간 통합)에 속한 물건 갯수 구하기
  const getSpaceItemsCount = (spaceId: string) => {
    const currentSpace = spaces.find(s => s.id === spaceId);
    const matchedSpaceIds = currentSpace 
      ? spaces.filter(s => (s.name || '').trim().toLowerCase() === (currentSpace.name || '').trim().toLowerCase()).map(s => s.id)
      : [spaceId];
    const storageIds = storages.filter(st => matchedSpaceIds.includes(st.space_id)).map(st => st.id);
    const secIds = sections.filter(sec => storageIds.includes(sec.storage_id)).map(sec => sec.id);
    return items.filter(it => secIds.includes(it.section_id)).length;
  };

  // 특정 공간(및 동명 공간 통합)에 속한 수납처 갯수 구하기
  const getSpaceStoragesCount = (spaceId: string) => {
    const currentSpace = spaces.find(s => s.id === spaceId);
    const matchedSpaceIds = currentSpace 
      ? spaces.filter(s => (s.name || '').trim().toLowerCase() === (currentSpace.name || '').trim().toLowerCase()).map(s => s.id)
      : [spaceId];
    return storages.filter(st => matchedSpaceIds.includes(st.space_id)).length;
  };

  // 특정 수납처에 속한 물건 갯수 구하기
  const getStorageItemsCount = (storageId: string) => {
    const secIds = sections.filter(sec => sec.storage_id === storageId).map(sec => sec.id);
    return items.filter(it => secIds.includes(it.section_id)).length;
  };


  // 수정 중 변경된 내용이 있는지 감지 (원래 물건 정보와 비교)
  const hasUnsavedChanges = (() => {
    if (!currentItem || !isEditing) return false;
    const origName = currentItem.name;
    const origDesc = currentItem.description || '';
    const origQty = currentItem.quantity;
    const origTags = currentItem.tags || [];
    const origSectionId = currentItem.section_id;
    const origHasExp = !!currentItem.expiration_date;
    const origExpDate = currentItem.expiration_date || '';
    const origPrivate = !!currentItem.is_private;
    const origImageUrl = currentItem.image_url || '';
    const currentImageUrl = editImagePreview || '';
    const hasImageChanged = !!editImageFile || (currentImageUrl !== origImageUrl);

    return (
      editName !== origName ||
      editDesc !== origDesc ||
      editQty !== origQty ||
      JSON.stringify(editTags) !== JSON.stringify(origTags) ||
      editSectionId !== origSectionId ||
      editHasExpiration !== origHasExp ||
      editExpirationDate !== origExpDate ||
      editIsPrivate !== origPrivate ||
      hasImageChanged
    );
  })();

  const handleCancelEdit = () => {
    if (!currentItem) return;
    setEditName(currentItem.name);
    setEditDesc(currentItem.description || '');
    setEditQty(currentItem.quantity);
    setEditTags(currentItem.tags || []);
    setEditTagInput('');
    setEditImageFile(null);
    setEditImagePreview(currentItem.image_url || null);
    setEditExpirationDate(currentItem.expiration_date || '');
    setEditHasExpiration(!!currentItem.expiration_date);
    setEditIsPrivate(currentItem.is_private || false);
    const sec = sections.find(s => s.id === currentItem.section_id);
    if (sec) {
      setEditSectionId(sec.id);
      const st = storages.find(s => s.id === sec.storage_id);
      if (st) {
        setEditStorageId(st.id);
        setEditSpaceId(st.space_id);
      }
    }
    setIsSpaceDropdownOpen(false);
    setIsStorageDropdownOpen(false);
    setIsSectionDropdownOpen(false);
    handleCancelSpaceAdd();
    handleCancelStorageAdd();
    handleCancelSectionAdd();
    setIsEditing(false);
  };

  // < 뒤로가기 또는 [취소] 클릭 시 경고창 처리 (수정 모드에서 상세 화면으로 복귀)
  const handleBackFromEdit = (): boolean => {
    if (hasUnsavedChanges) {
      triggerHaptic('tickMedium');
      const confirmed = window.confirm('수정 중인 내용이 있습니다. 변경사항을 저장하지 않고 나가시겠습니까?');
      if (!confirmed) {
        return true; // 취소 클릭: 수정 화면 유지
      }
    }
    if (viewItemId) {
      try {
        localStorage.removeItem(`wii_edit_item_draft_${viewItemId}`);
      } catch (e) {}
    }
    handleCancelEdit();
    return true;
  };

  // 상세 모달 닫기 전 수정 중 확인 (스와이프/X/배경 터치 공통)
  const handleBeforeCloseDetailModal = async (): Promise<boolean> => {
    if (isEditing && hasUnsavedChanges) {
      return await showCustomConfirm(
        '수정 중인 내용이 있습니다.\n변경사항을 저장하지 않고 나가시겠습니까?',
        { title: '수정 취소', confirmText: '나가기', cancelText: '계속 수정', isDanger: true }
      );
    }
    return true;
  };

  // 상세 모달 닫기 실행 (확인 통과 후 상태 정리)
  const handleCloseDetailModal = () => {
    if (viewItemId) {
      try {
        localStorage.removeItem(`wii_edit_item_draft_${viewItemId}`);
      } catch (e) {}
    }
    handleCancelEdit();
    setIsEditing(false);
    setIsDetailOpen(false);
    setViewItemId(null);
  };

  // 토스 네이티브 뒤로가기(backEvent) 연동
  useEffect(() => {
    if (!registerBackHandler) return;

    const hasBackAction = isBulkMoveOpen || !!viewItemId || isEditing || !!selectedSectionId || !!selectedStorageId || !!selectedSpaceId;
    
    if (hasBackAction) {
      const unregister = registerBackHandler(() => {
        if (isBulkMoveOpen) {
          if (!isBulkMoving) setIsBulkMoveOpen(false);
          return true;
        }
        if (isEditing) {
          return handleBackFromEdit();
        }
        if (viewItemId) {
          setViewItemId(null);
          setIsDetailOpen(false);
          return true; // handled
        }
        if (selectedSectionId) {
          setSelectedSectionId(null);
          return true; // handled
        }
        if (selectedStorageId) {
          setSelectedStorageId(null);
          return true; // handled
        }
        if (selectedSpaceId) {
          setSelectedSpaceId(null);
          return true; // handled
        }
        return false;
      });
      return unregister;
    }
  }, [registerBackHandler, isBulkMoveOpen, isBulkMoving, viewItemId, isEditing, hasUnsavedChanges, selectedSectionId, selectedStorageId, selectedSpaceId]);



  const handleConfirmDeleteItem = async (id: string, itemName?: string) => {
    try {
      if (id) {
        localStorage.removeItem(`wii_edit_item_draft_${id}`);
      }
      await deleteItem(id, false);
      triggerHaptic('success');
      setIsPendingDelete(false);
      setIsDetailOpen(false);
      setViewItemId(null);
      showToast(`🗑️ "${itemName || '물건'}"을(를) 30일 휴지통으로 옮겼어요.`, 2600, 'info');
    } catch (err: any) {
      setIsPendingDelete(false);
      alert('삭제 실패: ' + err.message);
    }
  };



  const commitEditTag = () => {
    const trimmed = editTagInput.trim();
    if (trimmed && !editTags.includes(trimmed)) {
      setEditTags(prev => [...prev, trimmed]);
      setEditTagInput('');
    }
  };

  const handleAddEditTag = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      commitEditTag();
    }
  };

  const handleRemoveEditTag = (tagToRemove: string) => {
    setEditTags(prev => prev.filter(t => t !== tagToRemove));
  };

  const handleEditImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setEditImageFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setEditImagePreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleStartEdit = () => {
    if (!currentItem) return;
    setEditName(currentItem.name);
    setEditDesc(currentItem.description || '');
    setEditQty(currentItem.quantity);
    setEditTags(currentItem.tags || []);
    setEditTagInput('');
    
    const section = sections.find(s => s.id === currentItem.section_id);
    if (section) {
      setEditSectionId(section.id);
      const storage = storages.find(st => st.id === section.storage_id);
      if (storage) {
        setEditStorageId(storage.id);
        setEditSpaceId(storage.space_id);
      }
    }
    
    setEditImageFile(null);
    setEditImagePreview(currentItem.image_url || null);
    setEditExpirationDate(currentItem.expiration_date || '');
    setEditHasExpiration(!!currentItem.expiration_date);
    setEditIsPrivate(currentItem.is_private || false);
    setIsEditLocationExpanded(false);
    setIsEditExtraInfoOpen(false);
    setIsEditing(true);
    setTimeout(() => {
      const sheetBody = document.querySelector('.bottom-sheet-body');
      if (sheetBody) {
        sheetBody.scrollTop = 0;
      }
    }, 10);
  };

  const handleSaveEdit = async () => {
    if (!currentItem) return;
    if (!editName.trim()) {
      triggerHaptic('error');
      alert('물건 이름을 입력해 주세요.');
      return;
    }
    if (!editSpaceId) {
      triggerHaptic('error');
      alert('1단계 보관 공간을 선택하거나 추가해 주세요.');
      return;
    }
    if (!editStorageId) {
      triggerHaptic('error');
      alert('2단계 수납처가 지정되지 않았습니다.\n[+ 새 수납처]를 눌러 수납처를 추가하거나 기존 수납처를 선택해 주세요.');
      return;
    }
    if (!editSectionId) {
      triggerHaptic('error');
      alert('3단계 세부 위치가 지정되지 않았습니다.\n[+ 새 위치]를 눌러 세부 위치를 추가하거나 기존 위치를 선택해 주세요.');
      return;
    }

    try {
      setIsUpdatingItem(true);
      let finalImageUrl = currentItem.image_url || '';

      if (editImageFile) {
        finalImageUrl = await uploadImage(editImageFile);
      } else if (!editImagePreview) {
        finalImageUrl = '';
      }

      const uncommittedTag = editTagInput.trim();
      const finalTags = (uncommittedTag && !editTags.includes(uncommittedTag))
        ? [...editTags, uncommittedTag]
        : editTags;

      await updateItem(currentItem.id, {
        name: editName.trim(),
        description: editDesc.trim() || undefined,
        quantity: editQty,
        tags: finalTags,
        section_id: editSectionId,
        image_url: finalImageUrl || undefined,
        expiration_date: editHasExpiration ? (editExpirationDate || null) : null,
        is_private: isOwner ? editIsPrivate : false
      });

      if (viewItemId) {
        try {
          localStorage.removeItem(`wii_edit_item_draft_${viewItemId}`);
        } catch (e) {}
      }
      setIsEditing(false);
      triggerHaptic('success');
      alert('물건 정보가 수정되었습니다.');
    } catch (err: any) {
      console.error(err);
      alert('수정 중 에러가 발생했습니다: ' + err.message);
    } finally {
      setIsUpdatingItem(false);
    }
  };

  const getFullLocationPath = (sectionId: string) => {
    const sec = sections.find(s => s.id === sectionId);
    if (!sec) return '';
    const st = storages.find(s => s.id === sec.storage_id);
    if (!st) return sec.name;
    const sp = spaces.find(s => s.id === st.space_id);
    if (!sp) return `${st.name} > ${sec.name}`;
    return (
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', verticalAlign: 'middle', flexWrap: 'wrap' }}>
        <EmojiIcon icon={sp.icon} size={14} style={{ marginRight: '2px' }} />
        <span>{sp.name}</span>
        <span style={{ color: 'var(--text-tertiary)', opacity: 0.7 }}>&gt;</span>
        <span>{st.name}</span>
        <span style={{ color: 'var(--text-tertiary)', opacity: 0.7 }}>&gt;</span>
        <span>{sec.name}</span>
      </span>
    );
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '320px', height: 'auto', gap: '12px' }}>
        <div style={{ width: '40px', height: '40px', border: '3px solid var(--toss-blue-light)', borderTopColor: 'var(--toss-blue)', borderRadius: '50%', animation: 'spin 1s linear infinite' }} />
        <span style={{ fontSize: '18px', color: 'var(--text-secondary)' }}>공간 탐색 중...</span>
      </div>
    );
  }

  return (
    <div className="page-transition">
      {/* 상단 브레드크럼 네비게이션 헤더 (가로 스크롤 칩 방식) - 스크롤 시 상단 고정(Sticky) */}
      <div 
        style={{ 
          position: 'sticky',
          top: '-16px',
          margin: '-16px -20px 16px -20px',
          padding: '12px 20px',
          background: 'var(--bg-app)',
          zIndex: 20,
          borderBottom: '1px solid var(--border-subtle)',
          boxShadow: '0 2px 8px rgba(0, 0, 0, 0.02)'
        }}
      >
        <div 
          ref={breadcrumbScrollRef}
          className="no-scrollbar"
          style={{ 
            display: 'flex', 
            alignItems: 'center', 
            gap: '6px', 
            overflowX: 'auto',
            whiteSpace: 'nowrap',
            padding: '2px 0',
            WebkitOverflowScrolling: 'touch'
          }}
        >
          {/* 위치 탐색 */}
          <span 
            onClick={() => {
              if (selectedSpaceId) {
                setSelectedSpaceId(null);
                setSelectedStorageId(null);
                setSelectedSectionId(null);
              }
            }}
            style={{ 
              fontSize: !selectedSpaceId ? '20px' : '17px', 
              color: !selectedSpaceId ? 'var(--text-primary)' : 'var(--text-secondary)', 
              cursor: selectedSpaceId ? 'pointer' : 'default', 
              fontWeight: !selectedSpaceId ? '700' : '600',
              padding: selectedSpaceId ? '6px 8px' : '0',
              margin: selectedSpaceId ? '-6px -4px' : '0',
              borderRadius: '8px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              flexShrink: 0,
              transition: 'all var(--transition-fast)'
            }}
          >
            <Layers size={!selectedSpaceId ? 20 : 17} color="var(--toss-blue)" style={{ flexShrink: 0 }} />
            <span>위치 탐색</span>
          </span>

          {selectedSpaceId && (
            <>
              <ChevronRight size={16} color="var(--text-tertiary)" style={{ flexShrink: 0 }} />
              <span 
                onClick={() => {
                  if (selectedStorageId) {
                    setSelectedStorageId(null);
                    setSelectedSectionId(null);
                  }
                }}
                style={{
                  fontSize: !selectedStorageId ? '20px' : '17px',
                  color: !selectedStorageId ? 'var(--text-primary)' : 'var(--text-secondary)',
                  cursor: selectedStorageId ? 'pointer' : 'default',
                  fontWeight: !selectedStorageId ? '700' : '600',
                  display: 'inline-flex',
                  alignItems: 'center',
                  flexShrink: 0,
                  padding: selectedStorageId ? '6px 8px' : '0',
                  margin: selectedStorageId ? '-6px -4px' : '0',
                  borderRadius: '8px',
                  verticalAlign: 'middle',
                  transition: 'all var(--transition-fast)'
                }}
                title={currentSpace?.name}
              >
                <EmojiIcon icon={currentSpace?.icon || ''} size={18} style={{ marginRight: '4px', flexShrink: 0 }} /> 
                <span>{currentSpace?.name}</span>
              </span>
            </>
          )}

          {selectedStorageId && (
            <>
              <ChevronRight size={16} color="var(--text-tertiary)" style={{ flexShrink: 0 }} />
              <span 
                onClick={() => {
                  if (selectedSectionId) {
                    setSelectedSectionId(null);
                  }
                }}
                style={{
                  fontSize: !selectedSectionId ? '20px' : '17px',
                  color: !selectedSectionId ? 'var(--text-primary)' : 'var(--text-secondary)',
                  cursor: selectedSectionId ? 'pointer' : 'default',
                  fontWeight: !selectedSectionId ? '700' : '600',
                  display: 'inline-flex',
                  alignItems: 'center',
                  flexShrink: 0,
                  padding: selectedSectionId ? '6px 8px' : '0',
                  margin: selectedSectionId ? '-6px -4px' : '0',
                  borderRadius: '8px',
                  verticalAlign: 'middle',
                  transition: 'all var(--transition-fast)'
                }}
                title={currentStorage?.name}
              >
                <EmojiIcon icon={currentStorage?.icon || ''} size={18} style={{ marginRight: '4px', flexShrink: 0 }} /> 
                <span>{currentStorage?.name}</span>
              </span>
            </>
          )}

          {selectedSectionId && (
            <>
              <ChevronRight size={16} color="var(--text-tertiary)" style={{ flexShrink: 0 }} />
              <span 
                style={{
                  fontSize: '20px',
                  color: 'var(--text-primary)',
                  fontWeight: '700',
                  display: 'inline-flex',
                  alignItems: 'center',
                  flexShrink: 0,
                  verticalAlign: 'middle'
                }}
                title={currentSection?.name}
              >
                {currentSection?.image_url ? (
                  <img 
                    src={currentSection.image_url} 
                    alt={currentSection.name} 
                    style={{ 
                      width: '24px', 
                      minHeight: '24px', height: '24px', 
                      borderRadius: '4px', 
                      objectFit: 'contain', 
                      background: '#f8f9fa',
                      marginRight: '4px',
                      flexShrink: 0
                    }} 
                  />
                ) : (
                  <EmojiIcon icon={currentSection?.icon || '📍'} size={18} style={{ marginRight: '4px', flexShrink: 0 }} />
                )}
                <span>{currentSection?.name}</span>
              </span>
            </>
          )}
        </div>
      </div>

      {/* 탐색 콘텐츠 영역 */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        
        {/* LEVEL 1: 공간 선택 */}
        {!selectedSpaceId && (
          displaySpaces.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--text-tertiary)' }}>
              공간이 존재하지 않습니다.<br />물건 추가 탭에서 새 공간을 생성해보세요!
            </div>
          ) : (
            displaySpaces.map(space => (
              <div 
                key={space.id} 
                className="toss-card toss-card-interactive"
                style={{ margin: 0, padding: '16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', minWidth: 0 }}
                onClick={() => setSelectedSpaceId(space.id)}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0, flex: 1 }}>
                  <EmojiIcon icon={space.icon} size={24} style={{ flexShrink: 0 }} />
                  <span style={{ fontWeight: '600', fontSize: '17px', wordBreak: 'keep-all', lineHeight: '1.35' }}>{space.name}</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                  <span style={{ fontSize: '13px', color: 'var(--text-tertiary)', fontWeight: '500', whiteSpace: 'nowrap' }}>
                    물건 {getSpaceItemsCount(space.id)}개 · 수납처 {getSpaceStoragesCount(space.id)}개
                  </span>
                  <ChevronRight size={18} color="var(--text-tertiary)" style={{ flexShrink: 0 }} />
                </div>
              </div>
            ))
          )
        )}

        {/* LEVEL 2: 수납처 선택 */}
        {selectedSpaceId && !selectedStorageId && (
          filteredStorages.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--text-tertiary)' }}>
              등록된 수납처가 없습니다.<br />하단 플러스 버튼을 클릭해 첫 물건과 함께 수납처를 등록해보세요!
            </div>
          ) : (
            filteredStorages.map(storage => (
              <div 
                key={storage.id} 
                className="toss-card toss-card-interactive"
                style={{ margin: 0, padding: '16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', minWidth: 0, cursor: 'pointer' }}
                onClick={() => setSelectedStorageId(storage.id)}
              >
                {/* 수납처 사진, 이름 탭 시 상세정보 바텀시트 표시 */}
                <div 
                  onClick={(e) => {
                    e.stopPropagation();
                    setPreviewStorage(storage as StorageUnit);
                  }}
                  style={{ 
                    display: 'flex', 
                    alignItems: 'center', 
                    gap: '12px', 
                    minWidth: 0, 
                    flex: 1, 
                    cursor: 'pointer',
                    padding: '4px 8px',
                    margin: '-4px -8px',
                    borderRadius: '8px',
                    transition: 'background 0.2s'
                  }}
                  onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(0,0,0,0.03)'}
                  onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                  title="사진 또는 이름 탭 시 상세 정보 바텀시트 표시"
                >
                  {storage.image_url ? (
                    <img src={storage.image_url} alt={storage.name} style={{ width: '48px', height: '48px', borderRadius: '4px', objectFit: 'contain', background: '#f8f9fa', flexShrink: 0 }} />
                  ) : (
                    <EmojiIcon icon={storage.icon} size={48} style={{ flexShrink: 0 }} />
                  )}
                  <span style={{ fontWeight: '600', fontSize: '17px', wordBreak: 'keep-all', lineHeight: '1.35' }}>{storage.name}</span>
                </div>

                {/* 나머지 영역 탭 시 기존과 같이 다음단계 (세부위치 선택) 이동 */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                  <span style={{ fontSize: '13px', color: 'var(--text-tertiary)', fontWeight: '500', whiteSpace: 'nowrap' }}>
                    물건 {getStorageItemsCount(storage.id)}개 · 세부위치 {sections.filter(se => se.storage_id === storage.id).length}개
                  </span>
                  <ChevronRight size={18} color="var(--text-tertiary)" style={{ flexShrink: 0 }} />
                </div>
              </div>
            ))
          )
        )}

        {/* LEVEL 3: 세부위치 선택 */}
        {selectedStorageId && !selectedSectionId && (
          filteredSections.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--text-tertiary)' }}>
              등록된 세부위치가 없습니다.<br />첫 물건을 등록하면서 세부위치(예: 서랍칸)를 추가해보세요!
            </div>
          ) : (
            filteredSections.map(section => (
              <div 
                key={section.id} 
                className="toss-card toss-card-interactive"
                style={{ margin: 0, padding: '16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', minWidth: 0, cursor: 'pointer' }}
                onClick={() => setSelectedSectionId(section.id)}
              >
                {/* 세부위치 사진, 이름 탭 시 상세정보 바텀시트 표시 */}
                <div 
                  onClick={(e) => {
                    e.stopPropagation();
                    setPreviewSection(section as Section);
                  }}
                  style={{ 
                    display: 'flex', 
                    alignItems: 'center', 
                    gap: '12px', 
                    minWidth: 0, 
                    flex: 1, 
                    cursor: 'pointer',
                    padding: '4px 8px',
                    margin: '-4px -8px',
                    borderRadius: '8px',
                    transition: 'background 0.2s'
                  }}
                  onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(0,0,0,0.03)'}
                  onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                  title="사진 또는 이름 탭 시 상세 정보 바텀시트 표시"
                >
                  {section.image_url ? (
                    <img src={section.image_url} alt={section.name} style={{ width: '48px', height: '48px', borderRadius: '4px', objectFit: 'contain', background: '#f8f9fa', flexShrink: 0 }} />
                  ) : (
                    <EmojiIcon icon={section.icon || '📍'} size={48} style={{ flexShrink: 0 }} />
                  )}
                  <span style={{ fontWeight: '600', fontSize: '17px', wordBreak: 'keep-all', lineHeight: '1.35' }}>{section.name}</span>
                </div>

                {/* 나머지 영역 탭 시 기존과 같이 다음단계 (물건 목록) 이동 */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                  <span style={{ fontSize: '13px', color: 'var(--text-tertiary)', fontWeight: '500', whiteSpace: 'nowrap' }}>
                    물건 {items.filter(it => it.section_id === section.id).length}개
                  </span>
                  <ChevronRight size={18} color="var(--text-tertiary)" style={{ flexShrink: 0 }} />
                </div>
              </div>
            ))
          )
        )}

        {/* LEVEL 4: 물건 목록 */}
        {selectedSectionId && (
          filteredItems.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--text-tertiary)' }}>
              이 위치에 저장된 물건이 없습니다.<br />하단 '추가' 탭에서 이 위치를 선택해 물건을 저장해보세요!
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {/* 상단 물건 개수 + 선택 정리(일괄 이동·삭제) 버튼 바 */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 2px', marginBottom: '2px' }}>
                <span style={{ fontSize: '13px', fontWeight: '700', color: 'var(--text-secondary)' }}>
                  보관된 물건 {filteredItems.length}개
                </span>
                {canEditItems && (
                  <button
                    type="button"
                    onClick={openBulkMoveSheet}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      padding: '5px 10px',
                      borderRadius: '8px',
                      border: '1px solid rgba(49, 130, 246, 0.25)',
                      background: 'var(--toss-blue-light)',
                      color: 'var(--toss-blue)',
                      fontSize: '12.5px',
                      fontWeight: '700',
                      cursor: 'pointer',
                    }}
                  >
                    <ArrowRightLeft size={13} />
                    <span>선택 정리</span>
                  </button>
                )}
              </div>

              {/* 상단 검색 + 보기 전환 + 태그 필터 바 (물건 2개 이상일 때 표시) */}
              {filteredItems.length >= 2 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '2px' }}>
                  {/* 1줄째: 칸 내 검색창 + 리스트/2열 사진 보기 전환 */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <div style={{ position: 'relative', flex: 1, minWidth: 0 }}>
                      <Search
                        size={15}
                        color="var(--text-tertiary)"
                        style={{ position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}
                      />
                      <input
                        type="text"
                        value={sectionSearchQuery}
                        onChange={(e) => setSectionSearchQuery(e.target.value)}
                        placeholder="이 칸에서 검색 (이름·메모·태그)"
                        style={{
                          width: '100%',
                          height: '38px',
                          padding: '0 32px 0 32px',
                          borderRadius: '10px',
                          border: '1px solid var(--border-medium)',
                          background: '#fff',
                          fontSize: '13.5px',
                          color: 'var(--text-primary)',
                          outline: 'none',
                          boxSizing: 'border-box'
                        }}
                      />
                      {sectionSearchQuery && (
                        <button
                          type="button"
                          onClick={() => {
                            triggerHaptic('tickWeak');
                            setSectionSearchQuery('');
                          }}
                          aria-label="검색어 지우기"
                          style={{
                            position: 'absolute',
                            right: '8px',
                            top: '50%',
                            transform: 'translateY(-50%)',
                            width: '18px',
                            height: '18px',
                            borderRadius: '50%',
                            border: 'none',
                            background: 'var(--text-tertiary)',
                            color: '#fff',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer',
                            padding: 0
                          }}
                        >
                          <X size={11} strokeWidth={2.8} />
                        </button>
                      )}
                    </div>

                    {/* 리스트 / 2열 사진 보기 전환 토글 */}
                    <div
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        background: 'var(--bg-subtle)',
                        border: '1px solid var(--border-medium)',
                        borderRadius: '10px',
                        padding: '2px',
                        height: '38px',
                        boxSizing: 'border-box',
                        flexShrink: 0
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic('tickWeak');
                          setSectionViewMode('list');
                          try { localStorage.setItem('wii_explore_view_mode', 'list'); } catch {}
                        }}
                        aria-label="리스트 보기"
                        title="리스트 보기"
                        style={{
                          width: '32px',
                          height: '32px',
                          borderRadius: '7px',
                          border: 'none',
                          background: sectionViewMode === 'list' ? '#fff' : 'transparent',
                          color: sectionViewMode === 'list' ? 'var(--toss-blue)' : 'var(--text-tertiary)',
                          boxShadow: sectionViewMode === 'list' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          cursor: 'pointer',
                          padding: 0
                        }}
                      >
                        <List size={16} />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic('tickWeak');
                          setSectionViewMode('grid');
                          try { localStorage.setItem('wii_explore_view_mode', 'grid'); } catch {}
                        }}
                        aria-label="2열 사진 보기"
                        title="2열 사진 보기"
                        style={{
                          width: '32px',
                          height: '32px',
                          borderRadius: '7px',
                          border: 'none',
                          background: sectionViewMode === 'grid' ? '#fff' : 'transparent',
                          color: sectionViewMode === 'grid' ? 'var(--toss-blue)' : 'var(--text-tertiary)',
                          boxShadow: sectionViewMode === 'grid' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          cursor: 'pointer',
                          padding: 0
                        }}
                      >
                        <LayoutGrid size={16} />
                      </button>
                    </div>
                  </div>

                  {/* 2줄째: [전체] + 현재 칸 태그 칩 가로 스크롤 바 */}
                  {sectionTags.length > 0 && (
                    <div
                      className="no-scrollbar"
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        overflowX: 'auto',
                        whiteSpace: 'nowrap',
                        paddingBottom: '2px',
                        WebkitOverflowScrolling: 'touch'
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic('tickWeak');
                          setSectionSelectedTag(null);
                        }}
                        style={{
                          padding: '5px 11px',
                          borderRadius: '16px',
                          border: '1px solid',
                          borderColor: sectionSelectedTag === null ? 'var(--toss-blue)' : 'var(--border-medium)',
                          background: sectionSelectedTag === null ? 'var(--toss-blue)' : '#fff',
                          color: sectionSelectedTag === null ? '#fff' : 'var(--text-secondary)',
                          fontSize: '12.5px',
                          fontWeight: '700',
                          cursor: 'pointer',
                          flexShrink: 0
                        }}
                      >
                        전체 {filteredItems.length}
                      </button>
                      {sectionTags.map(({ tag, count }) => {
                        const isActive = sectionSelectedTag === tag;
                        return (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => {
                              triggerHaptic('tickWeak');
                              setSectionSelectedTag(prev => (prev === tag ? null : tag));
                            }}
                            style={{
                              padding: '5px 10px',
                              borderRadius: '16px',
                              border: '1px solid',
                              borderColor: isActive ? 'var(--toss-blue)' : 'var(--border-medium)',
                              background: isActive ? 'var(--toss-blue-light)' : '#fff',
                              color: isActive ? 'var(--toss-blue)' : 'var(--text-secondary)',
                              fontSize: '12.5px',
                              fontWeight: isActive ? '700' : '600',
                              cursor: 'pointer',
                              flexShrink: 0
                            }}
                          >
                            #{tag} <span style={{ opacity: 0.7, fontSize: '11.5px' }}>{count}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* 필터 결과 없음 */}
              {displayedSectionItems.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '44px 16px', color: 'var(--text-tertiary)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
                  <span style={{ fontSize: '14px' }}>조건에 맞는 물건이 없어요.</span>
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('tickWeak');
                      setSectionSearchQuery('');
                      setSectionSelectedTag(null);
                    }}
                    style={{
                      border: '1px solid var(--border-medium)',
                      background: '#fff',
                      color: 'var(--toss-blue)',
                      padding: '6px 14px',
                      borderRadius: '14px',
                      fontSize: '13px',
                      fontWeight: '700',
                      cursor: 'pointer'
                    }}
                  >
                    필터 초기화
                  </button>
                </div>
              ) : sectionViewMode === 'grid' ? (
                /* 2열 사진 보기 (Grid View) */
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '8px' }}>
                  {displayedSectionItems.map(item => (
                    <div
                      key={item.id}
                      className="toss-card toss-card-interactive"
                      style={{
                        margin: 0,
                        padding: '8px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '7px',
                        minWidth: 0
                      }}
                      onClick={() => { setViewItemId(item.id); setIsDetailOpen(true); }}
                    >
                      <div style={{ position: 'relative', width: '100%', height: '112px', borderRadius: '8px', overflow: 'hidden', background: '#f8f9fa', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        {item.image_url ? (
                          <img src={item.image_url} alt={item.name} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                        ) : (
                          <div style={{ width: '100%', height: '100%', background: 'var(--toss-blue-light)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '34px' }}>
                            📦
                          </div>
                        )}
                        {item.quantity > 1 && (
                          <span style={{
                            position: 'absolute',
                            top: '6px',
                            right: '6px',
                            fontSize: '11px',
                            fontWeight: '700',
                            color: '#fff',
                            background: 'rgba(0, 0, 0, 0.62)',
                            padding: '2px 6px',
                            borderRadius: '8px'
                          }}>
                            x{item.quantity}
                          </span>
                        )}
                        {item.is_private && (
                          <span style={{
                            position: 'absolute',
                            top: '6px',
                            left: '6px',
                            fontSize: '10.5px',
                            fontWeight: '700',
                            color: 'var(--toss-blue)',
                            background: 'rgba(255, 255, 255, 0.92)',
                            padding: '2px 5px',
                            borderRadius: '6px'
                          }}>
                            🔒
                          </span>
                        )}
                        {item.is_checked_out && (
                          <span style={{
                            position: 'absolute',
                            bottom: '6px',
                            left: '6px',
                            fontSize: '10px',
                            fontWeight: '700',
                            color: '#c2410c',
                            background: 'rgba(255, 237, 213, 0.95)',
                            border: '1px solid #fed7aa',
                            padding: '2px 6px',
                            borderRadius: '6px'
                          }}>
                            📤 꺼냄
                          </span>
                        )}
                      </div>
                      <div style={{ minWidth: 0, padding: '0 2px' }}>
                        <h4 style={{ fontSize: '14px', fontWeight: '600', margin: 0, textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap', color: 'var(--text-primary)' }}>
                          {item.name}
                        </h4>
                        {item.description && (
                          <p style={{ fontSize: '12px', color: 'var(--text-secondary)', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap', margin: '2px 0 0 0' }}>
                            {item.description}
                          </p>
                        )}
                        {item.expiration_date && (() => {
                          const badge = getExpirationBadgeInfo(item.expiration_date);
                          return (
                            <span style={{
                              marginTop: '4px',
                              fontSize: '10.5px',
                              fontWeight: '700',
                              color: badge.color,
                              background: badge.bg,
                              border: badge.border,
                              padding: '1px 5px',
                              borderRadius: '4px',
                              display: 'inline-flex',
                              alignItems: 'center'
                            }}>
                              {badge.label}
                            </span>
                          );
                        })()}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                /* 컴팩트 리스트 보기 (A안) */
                <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
                  {displayedSectionItems.map(item => (
                    <div 
                      key={item.id} 
                      className="toss-card toss-card-interactive"
                      style={{ margin: 0, padding: '9px 12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}
                      onClick={() => { setViewItemId(item.id); setIsDetailOpen(true); }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: 1 }}>
                        {item.image_url ? (
                          <img src={item.image_url} alt={item.name} style={{ width: '44px', height: '44px', borderRadius: '8px', objectFit: 'contain', background: '#f8f9fa', flexShrink: 0 }} />
                        ) : (
                          <div style={{ width: '44px', height: '44px', borderRadius: '8px', background: 'var(--toss-blue-light)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '23px', flexShrink: 0 }}>
                            📦
                          </div>
                        )}
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
                            <h4 style={{ fontSize: '15.5px', fontWeight: '600', margin: 0, textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>{item.name}</h4>
                            {item.is_private && (
                              <span style={{ fontSize: '10.5px', fontWeight: '700', color: 'var(--toss-blue)', background: 'var(--toss-blue-light)', border: '1px solid rgba(49, 130, 246, 0.2)', padding: '1px 5px', borderRadius: '4px' }}>
                                🔒 개인
                              </span>
                            )}
                            {item.is_checked_out && (
                              <span style={{ fontSize: '10.5px', fontWeight: '700', color: '#c2410c', background: '#ffedd5', border: '1px solid #fed7aa', padding: '1px 5px', borderRadius: '4px' }}>
                                📤 꺼냄{item.checked_out_by ? ` · ${item.checked_out_by}` : ''}
                              </span>
                            )}
                            {item.quantity > 1 && (
                              <span style={{ fontSize: '11.5px', color: 'var(--text-secondary)', background: 'var(--bg-input)', padding: '1px 5px', borderRadius: '4px' }}>
                                x{item.quantity}
                              </span>
                            )}
                            {item.expiration_date && (
                              (() => {
                                const badge = getExpirationBadgeInfo(item.expiration_date);
                                return (
                                  <span style={{ 
                                    fontSize: '10.5px', 
                                    fontWeight: '700', 
                                    color: badge.color, 
                                    background: badge.bg, 
                                    border: badge.border, 
                                    padding: '1px 5px', 
                                    borderRadius: '4px',
                                    display: 'inline-flex',
                                    alignItems: 'center'
                                  }}>
                                    {badge.label}
                                  </span>
                                );
                              })()
                            )}
                          </div>
                          {item.description && (
                            <p style={{ fontSize: '12.5px', color: 'var(--text-secondary)', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap', margin: '2px 0 0 0' }}>
                              {item.description}
                            </p>
                          )}
                        </div>
                      </div>
                      <ChevronRight size={16} color="var(--text-tertiary)" style={{ flexShrink: 0 }} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )
        )}

      </div>

      {/* 물건 상세정보 바텀시트 */}
      <BottomSheet 
        isOpen={isDetailOpen} 
        onBeforeClose={handleBeforeCloseDetailModal}
        onClose={handleCloseDetailModal}
        footer={
          currentItem ? (
            isEditing ? (
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  onClick={handleSaveEdit}
                  className="btn-primary"
                  disabled={isUpdatingItem}
                  style={{ flex: 2, minHeight: '46px', height: 'auto', padding: 0, fontSize: '15px', fontWeight: '700' }}
                >
                  {isUpdatingItem ? '저장 중...' : '수정 완료'}
                </button>
                <button
                  type="button"
                  onClick={handleBackFromEdit}
                  className="btn-secondary"
                  disabled={isUpdatingItem}
                  style={{ flex: 1, minHeight: '46px', height: 'auto', padding: 0, fontSize: '14.5px', fontWeight: '600' }}
                >
                  취소
                </button>
              </div>
            ) : !canEditItems ? (
              <div style={{
                textAlign: 'center',
                fontSize: '12.5px',
                fontWeight: '600',
                color: 'var(--text-tertiary)',
                padding: '10px 12px',
                background: 'var(--bg-subtle)',
                borderRadius: '10px',
              }}>
                👀 보기 전용 권한으로 참여 중이에요 (수정·삭제 불가)
              </div>
            ) : isPendingDelete ? (
              <InlineDeleteConfirmBar
                itemName={currentItem.name}
                durationSec={5}
                onConfirmDelete={() => handleConfirmDeleteItem(currentItem.id, currentItem.name)}
                onCancel={() => setIsPendingDelete(false)}
              />
            ) : (
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('tap');
                    setIsPendingDelete(false);
                    setIsQuickMoveOpen(true);
                  }}
                  className="btn-secondary"
                  style={{
                    flex: 1.15,
                    minHeight: '46px',
                    height: 'auto',
                    padding: '0 6px',
                    fontSize: '14px',
                    fontWeight: '700',
                    background: 'var(--toss-blue-light)',
                    color: 'var(--toss-blue)',
                    border: 'none',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '4px',
                  }}
                >
                  <ArrowRightLeft size={14} /> 이동
                </button>
                <button 
                  onClick={() => {
                    setIsPendingDelete(false);
                    handleStartEdit();
                  }}
                  className="btn-primary" 
                  style={{ flex: 1.4, minHeight: '46px', height: 'auto', padding: 0, fontSize: '14.5px', fontWeight: '700' }}
                >
                  수정
                </button>
                <button 
                  onClick={() => {
                    triggerHaptic('tickMedium');
                    setIsPendingDelete(true);
                  }}
                  className="btn-secondary" 
                  style={{
                    flex: 1,
                    minHeight: '46px',
                    height: 'auto',
                    padding: '0 6px',
                    fontSize: '14px',
                    fontWeight: '600',
                    background: 'var(--accent-red-light)',
                    color: 'var(--accent-red)',
                    border: 'none',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '4px',
                  }}
                  onMouseEnter={(e) => e.currentTarget.style.background = '#ffd1d1'}
                  onMouseLeave={(e) => e.currentTarget.style.background = 'var(--accent-red-light)'}
                >
                  <Trash2 size={14} /> 삭제
                </button>
              </div>
            )
          ) : undefined
        }
        title={
          isEditing ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <button 
                type="button" 
                onClick={handleBackFromEdit}
                style={{ 
                  border: 'none', 
                  background: 'none', 
                  padding: '4px', 
                  cursor: 'pointer', 
                  display: 'flex', 
                  alignItems: 'center', 
                  color: 'var(--text-primary)',
                  marginLeft: '-4px' 
                }}
                aria-label="뒤로가기"
              >
                <ChevronLeft size={22} strokeWidth={2.4} />
              </button>
              <h3 className="h2-title" style={{ margin: 0, fontSize: '20px', fontWeight: '700', color: 'var(--text-primary)' }}>
                물건 정보 수정
              </h3>
            </div>
          ) : (
            currentItem ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <h3 className="h2-title" style={{ margin: 0, fontSize: '20px', wordBreak: 'break-word', color: 'var(--text-primary)' }}>
                  {currentItem.name}
                </h3>
                {currentItem.is_private && (
                  <span style={{ fontSize: '11px', fontWeight: '700', color: 'var(--toss-blue)', background: 'var(--toss-blue-light)', border: '1px solid rgba(49, 130, 246, 0.2)', padding: '2px 8px', borderRadius: '6px', whiteSpace: 'nowrap' }}>
                    🔒 개인
                  </span>
                )}
              </div>
            ) : "물건 상세 정보"
          )
        }
      >
        {currentItem && (() => {
          const selectedSpace = spaces.find(s => s.id === editSpaceId);
          const selectedStorage = storages.find(st => st.id === editStorageId);
          const selectedSection = sections.find(se => se.id === editSectionId);
          const section = sections.find(s => s.id === currentItem.section_id);
          const storage = section ? storages.find(st => st.id === section.storage_id) : null;
          const hasSectionImage = !!section?.image_url;
          const hasStorageImage = !!storage?.image_url;
          return isEditing ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {/* 1. 물건 이름 */}
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">물건 이름 *</label>
                <div style={{ position: 'relative', width: '100%' }}>
                  <input 
                    type="text" 
                    className="input-text" 
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    placeholder="예: 비상약, 헤어드라이기"
                    style={{ paddingRight: editName ? '38px' : '14px' }}
                    required
                  />
                  {editName && (
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic('tickWeak');
                        setEditName('');
                      }}
                      style={{
                        position: 'absolute',
                        right: '10px',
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
                        color: '#fff'
                      }}
                      title="전체 지우기"
                    >
                      <X size={12} strokeWidth={2.8} />
                    </button>
                  )}
                </div>
              </div>

              {/* 2. 물건 사진 (컴팩트 미리보기 + 1줄 안내) */}
              <div className="form-group" style={{ marginBottom: 0 }}>
                {editImagePreview ? (
                  <>
                    <div style={{ position: 'relative', width: '100%', height: '140px', borderRadius: '12px', overflow: 'hidden', background: '#f8f9fa', border: '1px solid var(--border-medium)' }}>
                      <img 
                        src={editImagePreview} 
                        alt="preview" 
                        onClick={() => editFileInputRef.current?.click()}
                        title="탭하여 사진 변경"
                        style={{ width: '100%', height: '100%', objectFit: 'contain', background: '#f8f9fa', cursor: 'pointer' }} 
                      />
                      <button 
                        type="button" 
                        onClick={() => { setEditImageFile(null); setEditImagePreview(null); }}
                        style={{ position: 'absolute', top: '8px', right: '8px', background: 'rgba(0,0,0,0.6)', border: 'none', borderRadius: '50%', width: '28px', height: '28px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', zIndex: 2 }}
                        aria-label="사진 삭제"
                      >
                        <X size={14} color="#fff" />
                      </button>
                    </div>
                    <div
                      onClick={() => editFileInputRef.current?.click()}
                      style={{ marginTop: '6px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px', fontSize: '12px', color: 'var(--text-tertiary)', cursor: 'pointer' }}
                    >
                      <Camera size={12} color="var(--text-tertiary)" />
                      <span>사진을 터치하면 다시 촬영하거나 변경할 수 있어요</span>
                    </div>
                  </>
                ) : (
                  <div 
                    onClick={() => editFileInputRef.current?.click()}
                    style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '80px', border: '2px dashed var(--border-medium)', borderRadius: '12px', cursor: 'pointer', gap: '5px', background: 'var(--bg-subtle)', padding: '10px' }}
                  >
                    <Camera size={22} color="var(--text-tertiary)" />
                    <span style={{ fontSize: '13px', color: 'var(--text-secondary)', fontWeight: '600' }}>사진 찍기 또는 앨범에서 선택</span>
                  </div>
                )}
                <input 
                  ref={editFileInputRef}
                  type="file" 
                  accept="image/*" 
                  style={{ display: 'none' }} 
                  onChange={handleEditImageChange}
                />
              </div>

              {/* 3. 보관 위치 (통합 EditLocationPicker: 1줄 요약 + 드롭다운 추가 + 추천 칩 + AI 수납처 인식) */}
              <EditLocationPicker
                spaceId={editSpaceId}
                storageId={editStorageId}
                sectionId={editSectionId}
                onChangeSpaceId={setEditSpaceId}
                onChangeStorageId={setEditStorageId}
                onChangeSectionId={setEditSectionId}
                isExpanded={isEditLocationExpanded}
                onExpandedChange={setIsEditLocationExpanded}
              />

              {/* 4. 추가 정보 수정 아코디언 (기본 접힘 + 통일된 그룹 카드) */}
              <div style={{
                border: '1px solid var(--border-medium)',
                borderRadius: '12px',
                background: '#fff',
                overflow: 'hidden'
              }}>
                <button
                  type="button"
                  onClick={(e) => {
                    triggerHaptic('tickWeak');
                    const btn = e.currentTarget;
                    setIsEditExtraInfoOpen(prev => {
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
                    padding: '12px 14px',
                    border: 'none',
                    background: isEditExtraInfoOpen ? 'var(--bg-subtle)' : '#fff',
                    cursor: 'pointer',
                    textAlign: 'left'
                  }}
                >
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', minWidth: 0, flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '14px', fontWeight: '700', color: 'var(--text-primary)' }}>추가 정보 수정</span>
                      {editQty > 1 && (
                        <span style={{ fontSize: '11px', fontWeight: '700', color: 'var(--text-secondary)', background: 'var(--bg-subtle)', padding: '2px 7px', borderRadius: '10px' }}>
                          수량 {editQty}
                        </span>
                      )}
                      {editHasExpiration && editExpirationDate && (
                        <span style={{ fontSize: '11px', fontWeight: '700', color: '#d97706', background: '#fef3c7', padding: '2px 7px', borderRadius: '10px' }}>
                          유통기한
                        </span>
                      )}
                      {editTags.length > 0 && (
                        <span style={{ fontSize: '11px', fontWeight: '700', color: 'var(--toss-blue)', background: 'var(--toss-blue-light)', padding: '2px 7px', borderRadius: '10px' }}>
                          태그 {editTags.length}
                        </span>
                      )}
                      {editDesc.trim() && (
                        <span style={{ fontSize: '11px', fontWeight: '700', color: 'var(--text-secondary)', background: 'var(--bg-subtle)', padding: '2px 7px', borderRadius: '10px' }}>
                          메모
                        </span>
                      )}
                    </div>
                    {!isEditExtraInfoOpen && editQty <= 1 && !(editHasExpiration && editExpirationDate) && editTags.length === 0 && !editDesc.trim() && (
                      <span style={{ fontSize: '12px', color: 'var(--text-tertiary)' }}>수량 · 유통기한 · 태그 · 메모</span>
                    )}
                  </div>
                  <ChevronDown
                    size={18}
                    color="var(--text-tertiary)"
                    style={{
                      flexShrink: 0,
                      transform: isEditExtraInfoOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                      transition: 'transform 0.2s ease'
                    }}
                  />
                </button>

                {isEditExtraInfoOpen && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', padding: '12px', borderTop: '1px solid var(--border-subtle)' }}>
                    {/* 유통기한 설정 (ON/OFF 스위치 + 원터치 기간 칩) */}
                    <ExpirationDateField
                      hasExpiration={editHasExpiration}
                      expirationDate={editExpirationDate}
                      onChangeHasExpiration={setEditHasExpiration}
                      onChangeExpirationDate={setEditExpirationDate}
                    />

                    {/* 개인 물건 설정 카드 */}
                    {ENABLE_FAMILY_SYNC && isOwner && (
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', padding: '12px 14px', background: 'var(--bg-subtle)', borderRadius: '10px', border: '1px solid var(--border-medium)' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                          <span style={{ fontSize: '14px', fontWeight: '600', color: 'var(--text-primary)' }}>🔒 개인 물건 (가족 공유 시 숨기기)</span>
                          <span style={{ fontSize: '12px', color: 'var(--text-tertiary)' }}>체크하면 나에게만 보이고 가족 참가자에게는 숨겨집니다.</span>
                        </div>
                        <input 
                          type="checkbox"
                          checked={editIsPrivate}
                          onChange={(e) => {
                            triggerHaptic('tickWeak');
                            setEditIsPrivate(e.target.checked);
                          }}
                          style={{ cursor: 'pointer', width: '17px', height: '17px', flexShrink: 0 }}
                        />
                      </div>
                    )}

                    {/* 수량 1줄 컴팩트 카드 */}
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px', background: 'var(--bg-subtle)', borderRadius: '10px', border: '1px solid var(--border-medium)' }}>
                      <span style={{ fontSize: '14px', fontWeight: '700', color: 'var(--text-primary)' }}>수량</span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <button 
                          type="button"
                          onClick={() => { triggerHaptic('basicMedium'); setEditQty(prev => Math.max(1, prev - 1)); }}
                          style={{ border: '1px solid var(--border-medium)', background: '#fff', color: 'var(--toss-blue)', width: '32px', height: '32px', borderRadius: '50%', fontWeight: '700', fontSize: '16px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0 }}
                        >
                          -
                        </button>
                        <span style={{ fontSize: '16px', fontWeight: '700', minWidth: '24px', textAlign: 'center', color: 'var(--text-primary)' }}>
                          {editQty}
                        </span>
                        <button 
                          type="button"
                          onClick={() => { triggerHaptic('basicMedium'); setEditQty(prev => prev + 1); }}
                          style={{ border: '1px solid var(--border-medium)', background: '#fff', color: 'var(--toss-blue)', width: '32px', height: '32px', borderRadius: '50%', fontWeight: '700', fontSize: '16px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0 }}
                        >
                          +
                        </button>
                      </div>
                    </div>

                    {/* 태그 (스마트 토글 + 중복 제거) */}
                    <TagEditorField
                      tags={editTags}
                      tagInput={editTagInput}
                      allTags={allTags}
                      onChangeTags={setEditTags}
                      onChangeTagInput={setEditTagInput}
                    />

                    {/* 설명 및 메모 카드 */}
                    <div style={{ padding: '12px 14px', background: 'var(--bg-subtle)', borderRadius: '10px', border: '1px solid var(--border-medium)' }}>
                      <label className="form-label" style={{ fontSize: '14px', marginBottom: '8px' }}>설명 및 메모</label>
                      <textarea 
                        className="input-text"
                        style={{ minHeight: '72px', resize: 'vertical', padding: '10px 12px', fontSize: '14px', background: '#fff' }}
                        placeholder="설명을 남겨보세요."
                        value={editDesc}
                        onChange={(e) => setEditDesc(e.target.value)}
                      />
                    </div>
                  </div>
                )}
              </div>

            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              
              {/* 물건 사진 (등록된 경우에만 컴팩트하게 표시, 탭 시 확대) */}
              {currentItem.image_url && (
                <div style={{ width: '100%', display: 'flex', justifyContent: 'center', background: '#f8f9fa', borderRadius: '14px', border: '1px solid var(--border-subtle)', overflow: 'hidden', padding: '6px' }}>
                  <img 
                    src={currentItem.image_url} 
                    alt={currentItem.name} 
                    onClick={() => onZoomImage(currentItem.image_url || null)}
                    title="탭하여 크게 보기"
                    style={{ width: 'auto', maxHeight: '140px', maxWidth: '100%', objectFit: 'contain', cursor: 'zoom-in', borderRadius: '8px' }} 
                  />
                </div>
              )}

              {/* [Phase 3 Step 6] [보관 중 / 꺼냄] 원탭 상태 토글 */}
              <CheckOutStatusBar item={currentItem} />

              {/* 보관 위치 경로 카드 (위치 사진이 있을 때만 썸네일 표시) */}
              <div style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border-medium)', borderRadius: '12px', padding: '12px 14px' }}>
                <div style={{ fontSize: '12px', color: 'var(--text-tertiary)', fontWeight: '600', marginBottom: '4px' }}>보관 위치</div>
                <div style={{ fontSize: '14.5px', fontWeight: '700', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', flexWrap: 'wrap' }}>
                  {getFullLocationPath(currentItem.section_id)}
                </div>
                {(hasSectionImage || hasStorageImage) && (
                  <div style={{ display: 'flex', gap: '8px', marginTop: '10px' }}>
                    {hasStorageImage && (
                      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '4px', minWidth: 0 }}>
                        <span style={{ fontSize: '11px', color: 'var(--text-secondary)', fontWeight: '600', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>📦 {storage?.name}</span>
                        <img 
                          src={storage?.image_url} 
                          alt={storage?.name} 
                          onClick={() => onZoomImage(storage?.image_url || null)}
                          style={{ width: '100%', height: '76px', borderRadius: '8px', objectFit: 'cover', border: '1px solid var(--border-medium)', cursor: 'zoom-in' }} 
                        />
                      </div>
                    )}
                    {hasSectionImage && (
                      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '4px', minWidth: 0 }}>
                        <span style={{ fontSize: '11px', color: 'var(--text-secondary)', fontWeight: '600', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>📍 {section?.name}</span>
                        <img 
                          src={section?.image_url} 
                          alt={section?.name} 
                          onClick={() => onZoomImage(section?.image_url || null)}
                          style={{ width: '100%', height: '76px', borderRadius: '8px', objectFit: 'cover', border: '1px solid var(--border-medium)', cursor: 'zoom-in' }} 
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* 1줄 3칸 스펙 요약 바 (수량 · 유통기한 · 등록일) */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                background: 'var(--bg-subtle)',
                border: '1px solid var(--border-medium)',
                borderRadius: '12px',
                padding: '10px 6px'
              }}>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '3px', padding: '0 4px' }}>
                  <span style={{ fontSize: '11px', color: 'var(--text-tertiary)', fontWeight: '600' }}>수량</span>
                  <span style={{ fontSize: '14.5px', fontWeight: '700', color: 'var(--text-primary)' }}>{currentItem.quantity}개</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '3px', padding: '0 4px', borderLeft: '1px solid var(--border-subtle)', borderRight: '1px solid var(--border-subtle)' }}>
                  <span style={{ fontSize: '11px', color: 'var(--text-tertiary)', fontWeight: '600' }}>유통기한</span>
                  {currentItem.expiration_date ? (() => {
                    const badge = getExpirationBadgeInfo(currentItem.expiration_date);
                    return (
                      <span style={{
                        fontSize: '12px',
                        fontWeight: '700',
                        color: badge.color,
                        background: badge.bg,
                        border: badge.border,
                        padding: '1px 6px',
                        borderRadius: '6px',
                        whiteSpace: 'nowrap'
                      }} title={currentItem.expiration_date}>
                        {badge.label}
                      </span>
                    );
                  })() : (
                    <span style={{ fontSize: '13.5px', fontWeight: '600', color: 'var(--text-tertiary)' }}>없음</span>
                  )}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '3px', padding: '0 4px' }}>
                  <span style={{ fontSize: '11px', color: 'var(--text-tertiary)', fontWeight: '600' }}>등록일</span>
                  <span style={{ fontSize: '13.5px', fontWeight: '600', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                    {(() => {
                      const d = new Date(currentItem.created_at);
                      return `${String(d.getFullYear()).slice(2)}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
                    })()}
                  </span>
                </div>
              </div>

              {/* 설명 및 메모 (작성된 내용이 있을 때만 표시) */}
              {currentItem.description && (
                <div style={{
                  background: 'var(--bg-subtle)',
                  padding: '10px 12px',
                  borderRadius: '10px',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-primary)',
                  fontSize: '13.5px',
                  lineHeight: '1.55',
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-word'
                }}>
                  {currentItem.description}
                </div>
              )}

              {/* 태그 칩 (별도 제목 없이 깔끔하게 표시) */}
              {currentItem.tags && currentItem.tags.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  {currentItem.tags.map(tag => (
                    <span key={tag} style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      padding: '4px 9px',
                      borderRadius: '14px',
                      fontSize: '12.5px',
                      fontWeight: '600',
                      background: 'var(--toss-blue-light)',
                      color: 'var(--toss-blue)'
                    }}>
                      #{tag}
                    </span>
                  ))}
                </div>
              )}

            </div>
          );
        })()}
      </BottomSheet>

      {/* 수납처 상세 정보 바텀시트 */}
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
              {/* 대표 이미지 영역 */}
              {previewStorage.image_url ? (
                <img 
                  src={previewStorage.image_url} 
                  alt={previewStorage.name} 
                  style={{ width: '100%', minHeight: '220px', maxHeight: '340px', height: 'auto', borderRadius: 'var(--radius-md)', objectFit: 'contain', background: '#f8f9fa' }} 
                />
              ) : (
                <div style={{ width: '100%', minHeight: '140px', height: 'auto', borderRadius: 'var(--radius-md)', background: 'var(--toss-blue-light)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '8px', padding: '24px 0' }}>
                  <EmojiIcon icon={previewStorage.icon || '📦'} size={52} />
                  <span style={{ fontSize: '14px', color: 'var(--text-tertiary)' }}>등록된 사진이 없습니다</span>
                </div>
              )}

              {/* 수납처 이름 및 설명 */}
              <div>
                <h2 className="h2-title" style={{ fontSize: '20px', margin: '0 0 4px', fontWeight: '700', color: 'var(--text-primary)', wordBreak: 'break-all' }}>
                  {previewStorage.name}
                </h2>
                <p className="body-desc" style={{ color: 'var(--text-secondary)', margin: 0, fontSize: '14px' }}>
                  2단계 수납처
                </p>
              </div>

              {/* 보관 위치 경로 (Breadcrumb Card) */}
              <div style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border-medium)', borderRadius: 'var(--radius-sm)', padding: '14px' }}>
                <div className="text-small" style={{ marginBottom: '6px', fontWeight: '600' }}>보관 위치</div>
                <div style={{ fontSize: '15px', fontWeight: 'bold', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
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
                <span style={{ fontSize: '15px', fontWeight: '600', color: 'var(--text-secondary)' }}>보관 현황</span>
                <span style={{ fontSize: '16px', fontWeight: '700', color: 'var(--text-primary)' }}>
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

      {/* 세부위치 상세 정보 바텀시트 */}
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
                  <span style={{ fontSize: '14px', color: 'var(--text-tertiary)' }}>등록된 사진이 없습니다</span>
                </div>
              )}

              {/* 세부위치 이름 및 설명 */}
              <div>
                <h2 className="h2-title" style={{ fontSize: '20px', margin: '0 0 4px', fontWeight: '700', color: 'var(--text-primary)', wordBreak: 'break-all' }}>
                  {previewSection.name}
                </h2>
                <p className="body-desc" style={{ color: 'var(--text-secondary)', margin: 0, fontSize: '14px' }}>
                  3단계 세부 위치
                </p>
              </div>

              {/* 보관 위치 경로 (Breadcrumb Card) */}
              <div style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border-medium)', borderRadius: 'var(--radius-sm)', padding: '14px' }}>
                <div className="text-small" style={{ marginBottom: '6px', fontWeight: '600' }}>보관 위치</div>
                <div style={{ fontSize: '15px', fontWeight: 'bold', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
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
                <span style={{ fontSize: '15px', fontWeight: '600', color: 'var(--text-secondary)' }}>보관 현황</span>
                <span style={{ fontSize: '16px', fontWeight: '700', color: 'var(--text-primary)' }}>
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
      {/* [Phase 3 Step 8 UX 정리] 물건 개별 빠른 이동 바텀시트 */}
      <QuickMoveItemSheet
        item={isQuickMoveOpen ? currentItem || null : null}
        onClose={() => setIsQuickMoveOpen(false)}
        onMoved={() => {
          setIsDetailOpen(false);
          setViewItemId(null);
        }}
      />

      {/* [Phase 3 Step 8 UX 정리] 물건 선택 정리 바텀시트 (일괄 이동 + 일괄 휴지통 삭제) */}
      <BottomSheet
        isOpen={isBulkMoveOpen}
        onClose={() => {
          if (!isBulkMoving) setIsBulkMoveOpen(false);
        }}
        title="물건 선택 정리"
      >
        {selectedSectionId && (() => {
          const hasMoveDestination = sections.some((sec) => sec.id !== selectedSectionId);
          const validStorageIds = new Set(sections.map((sec) => sec.storage_id));
          const validTargetStorages = storages.filter((st) => validStorageIds.has(st.id));
          const validSpaceIds = new Set(validTargetStorages.map((st) => st.space_id));
          const validTargetSpaces = spaces.filter((sp) => validSpaceIds.has(sp.id));

          const storagesInSpace = validTargetStorages.filter((st) => st.space_id === bulkMoveSpaceId);
          const sectionsInStorage = sections.filter((sec) => sec.storage_id === bulkMoveStorageId);
          const isSameAsCurrent = bulkMoveSectionId === selectedSectionId;
          const validSelectedIds = bulkMoveItemIds.filter((id) => filteredItems.some((it) => it.id === id));
          const isAllSelected = validSelectedIds.length === filteredItems.length && filteredItems.length > 0;

          return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', paddingBottom: '8px' }}>
              {/* 0. 작업 모드 선택 탭 (일괄 이동 / 일괄 삭제) */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '6px',
                padding: '4px',
                borderRadius: '12px',
                background: '#f1f5f9',
              }}>
                <button
                  type="button"
                  disabled={!hasMoveDestination}
                  onClick={() => {
                    triggerHaptic('tickWeak');
                    setBulkActionMode('move');
                  }}
                  style={{
                    padding: '9px 8px',
                    borderRadius: '9px',
                    border: 'none',
                    background: bulkActionMode === 'move' ? '#ffffff' : 'transparent',
                    color: bulkActionMode === 'move' ? 'var(--toss-blue)' : 'var(--text-secondary)',
                    boxShadow: bulkActionMode === 'move' ? '0 1px 4px rgba(0,0,0,0.08)' : 'none',
                    fontSize: '13px',
                    fontWeight: '700',
                    cursor: hasMoveDestination ? 'pointer' : 'not-allowed',
                    opacity: hasMoveDestination ? 1 : 0.45,
                  }}
                >
                  📦 다른 위치로 이동
                </button>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('tickWeak');
                    setBulkActionMode('delete');
                  }}
                  style={{
                    padding: '9px 8px',
                    borderRadius: '9px',
                    border: 'none',
                    background: bulkActionMode === 'delete' ? '#ffffff' : 'transparent',
                    color: bulkActionMode === 'delete' ? '#dc2626' : 'var(--text-secondary)',
                    boxShadow: bulkActionMode === 'delete' ? '0 1px 4px rgba(0,0,0,0.08)' : 'none',
                    fontSize: '13px',
                    fontWeight: '700',
                    cursor: 'pointer',
                  }}
                >
                  🗑️ 삭제(→30일 휴지통)
                </button>
              </div>

              {/* 1. 정리할 물건 체크리스트 */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                  <span style={{ fontSize: '13.5px', fontWeight: '700', color: 'var(--text-primary)' }}>
                    {bulkActionMode === 'move' ? '옮길 물건' : '삭제할 물건'} ({validSelectedIds.length}/{filteredItems.length} 선택)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('tickWeak');
                      setBulkMoveItemIds(isAllSelected ? [] : filteredItems.map((it) => it.id));
                    }}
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

                <div style={{ maxHeight: '190px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px', padding: '2px' }}>
                  {filteredItems.map((it) => {
                    const checked = validSelectedIds.includes(it.id);
                    const accentColor = bulkActionMode === 'delete' ? '#dc2626' : 'var(--toss-blue)';
                    const accentBg = bulkActionMode === 'delete' ? 'rgba(239, 68, 68, 0.05)' : 'rgba(49, 130, 246, 0.05)';
                    return (
                      <button
                        key={`bulk-move-${it.id}`}
                        type="button"
                        onClick={() => {
                          triggerHaptic('tickWeak');
                          setBulkMoveItemIds((prev) =>
                            prev.includes(it.id) ? prev.filter((x) => x !== it.id) : [...prev, it.id]
                          );
                        }}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '10px',
                          padding: '8px 10px',
                          borderRadius: '11px',
                          border: checked ? `1.5px solid ${accentColor}` : '1px solid var(--border-light)',
                          background: checked ? accentBg : '#ffffff',
                          textAlign: 'left',
                          cursor: 'pointer',
                        }}
                      >
                        <div style={{
                          width: '20px',
                          height: '20px',
                          borderRadius: '6px',
                          border: checked ? 'none' : '1.5px solid #cbd5e1',
                          background: checked ? accentColor : '#ffffff',
                          color: '#ffffff',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                        }}>
                          {checked && <Check size={13} strokeWidth={3} />}
                        </div>
                        {it.image_url ? (
                          <img src={it.image_url} alt={it.name} style={{ width: '30px', height: '30px', borderRadius: '6px', objectFit: 'cover', flexShrink: 0, background: '#f8fafc' }} />
                        ) : (
                          <div style={{ width: '30px', height: '30px', borderRadius: '6px', background: 'var(--toss-blue-light)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '15px', flexShrink: 0 }}>
                            📦
                          </div>
                        )}
                        <div style={{ flex: 1, minWidth: 0, fontSize: '13.5px', fontWeight: '700', color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {it.name}
                          {it.quantity > 1 && (
                            <span style={{ fontSize: '11.5px', color: 'var(--text-tertiary)', marginLeft: '5px', fontWeight: '600' }}>
                              x{it.quantity}
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2. 모드별 옵션 영역 */}
              {bulkActionMode === 'move' ? (
                <div style={{
                  padding: '10px 11px',
                  borderRadius: '12px',
                  background: '#f8fafc',
                  border: '1px solid var(--border-light)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                }}>
                  <div style={{ fontSize: '12px', fontWeight: '700', color: 'var(--text-secondary)' }}>
                    📍 옮길 위치 선택
                  </div>
                  <select
                    value={bulkMoveSpaceId}
                    onChange={(e) => {
                      const nextSpaceId = e.target.value;
                      setBulkMoveSpaceId(nextSpaceId);
                      const nextSts = validTargetStorages.filter((st) => st.space_id === nextSpaceId);
                      const firstSt = nextSts[0];
                      setBulkMoveStorageId(firstSt?.id || '');
                      const nextSecs = firstSt ? sections.filter((sec) => sec.storage_id === firstSt.id) : [];
                      setBulkMoveSectionId(nextSecs[0]?.id || '');
                    }}
                    style={{
                      width: '100%',
                      height: '34px',
                      padding: '0 10px',
                      borderRadius: '8px',
                      border: '1px solid var(--border-medium)',
                      background: '#ffffff',
                      fontSize: '12.5px',
                      fontWeight: '600',
                      color: 'var(--text-primary)',
                    }}
                  >
                    {validTargetSpaces.map((sp) => (
                      <option key={sp.id} value={sp.id}>공간: {sp.name}</option>
                    ))}
                  </select>
                  <select
                    value={bulkMoveStorageId}
                    onChange={(e) => {
                      const nextStId = e.target.value;
                      setBulkMoveStorageId(nextStId);
                      const nextSecs = sections.filter((sec) => sec.storage_id === nextStId);
                      setBulkMoveSectionId(nextSecs[0]?.id || '');
                    }}
                    style={{
                      width: '100%',
                      height: '34px',
                      padding: '0 10px',
                      borderRadius: '8px',
                      border: '1px solid var(--border-medium)',
                      background: '#ffffff',
                      fontSize: '12.5px',
                      fontWeight: '600',
                      color: 'var(--text-primary)',
                    }}
                  >
                    {storagesInSpace.map((st) => (
                      <option key={st.id} value={st.id}>수납처: {st.name}</option>
                    ))}
                  </select>
                  <select
                    value={bulkMoveSectionId}
                    onChange={(e) => setBulkMoveSectionId(e.target.value)}
                    style={{
                      width: '100%',
                      height: '34px',
                      padding: '0 10px',
                      borderRadius: '8px',
                      border: isSameAsCurrent ? '1px solid var(--border-medium)' : '1.5px solid var(--toss-blue)',
                      background: '#ffffff',
                      fontSize: '12.5px',
                      fontWeight: '700',
                      color: 'var(--text-primary)',
                    }}
                  >
                    {sectionsInStorage.map((sec) => (
                      <option key={sec.id} value={sec.id}>
                        세부 위치: {sec.name}{sec.id === selectedSectionId ? ' (현재 위치)' : ''}
                      </option>
                    ))}
                  </select>
                  {isSameAsCurrent && (
                    <div style={{ fontSize: '11.5px', color: 'var(--text-tertiary)', marginTop: '1px' }}>
                      현재 위치와 다른 위치를 선택해 주세요.
                    </div>
                  )}
                </div>
              ) : (
                <div style={{
                  padding: '12px 14px',
                  borderRadius: '14px',
                  background: 'rgba(239, 68, 68, 0.05)',
                  border: '1px solid rgba(239, 68, 68, 0.2)',
                  fontSize: '12.5px',
                  color: '#991b1b',
                  lineHeight: 1.5,
                }}>
                  선택한 물건은 바로 영구 삭제되지 않고 <strong>30일 휴지통</strong>으로 이동해요.
                  <br />
                  설정 &gt; 휴지통에서 30일 내에 언제든 원클릭으로 복원할 수 있어요.
                </div>
              )}

              {/* 3. 하단 액션 */}
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  disabled={isBulkMoving}
                  onClick={() => setIsBulkMoveOpen(false)}
                  style={{
                    flex: 1,
                    padding: '13px',
                    borderRadius: '12px',
                    border: 'none',
                    background: '#f1f5f9',
                    color: 'var(--text-secondary)',
                    fontSize: '14px',
                    fontWeight: '700',
                    cursor: isBulkMoving ? 'not-allowed' : 'pointer',
                  }}
                >
                  취소
                </button>
                {bulkActionMode === 'move' ? (
                  <button
                    type="button"
                    disabled={isBulkMoving || validSelectedIds.length === 0 || !bulkMoveSectionId || isSameAsCurrent}
                    onClick={handleConfirmBulkMove}
                    style={{
                      flex: 1.6,
                      padding: '12px',
                      borderRadius: '12px',
                      border: 'none',
                      background: 'var(--toss-blue)',
                      color: '#ffffff',
                      fontSize: '14px',
                      fontWeight: '700',
                      cursor: isBulkMoving || validSelectedIds.length === 0 || !bulkMoveSectionId || isSameAsCurrent ? 'not-allowed' : 'pointer',
                      opacity: isBulkMoving || validSelectedIds.length === 0 || !bulkMoveSectionId || isSameAsCurrent ? 0.5 : 1,
                    }}
                  >
                    {isBulkMoving ? '이동 중...' : `선택한 ${validSelectedIds.length}개 이동`}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={isBulkMoving || validSelectedIds.length === 0}
                    onClick={handleConfirmBulkDelete}
                    style={{
                      flex: 1.6,
                      padding: '12px',
                      borderRadius: '12px',
                      border: 'none',
                      background: '#ef4444',
                      color: '#ffffff',
                      fontSize: '14px',
                      fontWeight: '700',
                      cursor: isBulkMoving || validSelectedIds.length === 0 ? 'not-allowed' : 'pointer',
                      opacity: isBulkMoving || validSelectedIds.length === 0 ? 0.5 : 1,
                    }}
                  >
                    {isBulkMoving ? '삭제 중...' : `선택한 ${validSelectedIds.length}개 삭제`}
                  </button>
                )}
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
          imagePickerTarget === 'storage'
            ? '수납처 사진 등록'
            : '세부위치 사진 등록'
        }
        subtitle="카메라로 직접 촬영하거나 사진 앨범에서 선택해 주세요"
      />
    </div>
  );
};
export default ExploreTab;
