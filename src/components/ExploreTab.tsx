import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useData } from '../contexts/DataContext';
import { useAuth } from '../contexts/AuthContext';
import { ChevronRight, ChevronLeft, Trash2, Tag, Calendar, Camera, X, ChevronDown, Check, Plus, Layers, AlertCircle, Search, List, LayoutGrid } from 'lucide-react';
import BottomSheet from './BottomSheet';
import EmojiIcon from './EmojiIcon';
import { generateHapticFeedback } from '@apps-in-toss/web-framework';
import { StorageUnit, Section } from '../types';
import { getExpirationBadgeInfo } from '../utils/expiration';
import { DEFAULT_SPACE_ICONS } from '../utils/iconLoader';
import { ImagePickerBottomSheet } from './ImagePickerBottomSheet';
import InlineDeleteConfirmBar from './InlineDeleteConfirmBar';
import { showToast } from '../utils/toast';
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
    createSpace, createStorage, createSection
  } = useData();
  const { user, activeGroup, isOwner: authIsOwner, activeGroupMembers } = useAuth();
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

  // 상세 모달 닫기 (X 버튼 또는 배경 터치 시)
  const handleCloseDetailModal = () => {
    if (isEditing && hasUnsavedChanges) {
      triggerHaptic('tickMedium');
      const confirmed = window.confirm('수정 중인 내용이 있습니다. 변경사항을 저장하지 않고 나가시겠습니까?');
      if (!confirmed) {
        return; // 사용자가 취소함 -> 수정 모드 유지
      }
    }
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

    const hasBackAction = !!viewItemId || isEditing || !!selectedSectionId || !!selectedStorageId || !!selectedSpaceId;
    
    if (hasBackAction) {
      const unregister = registerBackHandler(() => {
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
  }, [registerBackHandler, viewItemId, isEditing, hasUnsavedChanges, selectedSectionId, selectedStorageId, selectedSpaceId]);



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
      showToast(`"${itemName || '물건'}" 삭제가 완료되었어요`, 2000, 'success');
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
                  onClick={() => {
                    setIsPendingDelete(false);
                    handleStartEdit();
                  }}
                  className="btn-primary" 
                  style={{ flex: 2, minHeight: '46px', height: 'auto', padding: 0, fontSize: '15px', fontWeight: '700' }}
                >
                  수정하기
                </button>
                <button 
                  onClick={() => {
                    triggerHaptic('tickMedium');
                    setIsPendingDelete(true);
                  }}
                  className="btn-secondary" 
                  style={{ flex: 1, minHeight: '46px', height: 'auto', padding: 0, fontSize: '14.5px', fontWeight: '600', background: 'var(--accent-red-light)', color: 'var(--accent-red)', border: 'none' }}
                  onMouseEnter={(e) => e.currentTarget.style.background = '#ffd1d1'}
                  onMouseLeave={(e) => e.currentTarget.style.background = 'var(--accent-red-light)'}
                >
                  <Trash2 size={15} /> 삭제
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

              {/* 3. 보관 위치 (3단계 선택 완료 시 1줄 요약 카드로 표시, [변경] 클릭 시 펼침) */}
              {selectedSpace && selectedStorage && selectedSection && !isEditLocationExpanded ? (
                <div
                  onClick={() => {
                    triggerHaptic('tickWeak');
                    setIsEditLocationExpanded(true);
                  }}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                    padding: '12px 14px',
                    background: 'var(--bg-subtle)',
                    borderRadius: '12px',
                    border: '1px solid var(--border-medium)',
                    cursor: 'pointer'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '13px', fontWeight: '700', color: 'var(--text-primary)' }}>📍 보관 위치</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        triggerHaptic('tickWeak');
                        setIsEditLocationExpanded(true);
                      }}
                      style={{
                        border: '1px solid rgba(49, 130, 246, 0.25)',
                        background: '#fff',
                        color: 'var(--toss-blue)',
                        fontSize: '12px',
                        fontWeight: '700',
                        padding: '3px 10px',
                        borderRadius: '10px',
                        cursor: 'pointer'
                      }}
                    >
                      변경
                    </button>
                  </div>
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '5px',
                    fontSize: '14px',
                    fontWeight: '700',
                    color: 'var(--text-primary)',
                    background: '#fff',
                    padding: '9px 11px',
                    borderRadius: '9px',
                    border: '1px solid var(--border-subtle)'
                  }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <EmojiIcon icon={selectedSpace.icon} size={15} />
                      <span>{selectedSpace.name}</span>
                    </span>
                    <ChevronRight size={13} color="var(--text-tertiary)" />
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <EmojiIcon icon={selectedStorage.icon || '📦'} size={15} />
                      <span>{selectedStorage.name}</span>
                    </span>
                    <ChevronRight size={13} color="var(--text-tertiary)" />
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: 'var(--toss-blue)' }}>
                      <EmojiIcon icon={selectedSection.icon || '📍'} size={15} />
                      <span>{selectedSection.name}</span>
                    </span>
                  </div>
                </div>
              ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', padding: '14px', background: 'var(--bg-subtle)', borderRadius: '12px', border: '1px solid var(--border-medium)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '14.5px', fontWeight: 'bold', color: 'var(--text-primary)' }}>📍 보관할 위치 수정</span>
                  {selectedSpace && selectedStorage && selectedSection && (
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic('tickWeak');
                        setIsEditLocationExpanded(false);
                      }}
                      style={{
                        border: 'none',
                        background: 'var(--toss-blue-light)',
                        color: 'var(--toss-blue)',
                        fontSize: '12px',
                        fontWeight: '700',
                        padding: '3px 10px',
                        borderRadius: '10px',
                        cursor: 'pointer'
                      }}
                    >
                      완료
                    </button>
                  )}
                </div>
                
                {/* 1단계: 공간 */}
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                    <label className="form-label" style={{ margin: 0 }}>1단계: 공간 *</label>
                    <button 
                      type="button" 
                      onClick={() => { setIsAddingSpace(!isAddingSpace); setNewSpaceName(''); }}
                      style={{ border: 'none', background: 'none', color: 'var(--toss-blue)', fontSize: '13px', fontWeight: '600', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '2px', padding: '2px 4px' }}
                    >
                      {isAddingSpace ? <><X size={13} /> 닫기</> : <><Plus size={13} /> 새 공간</>}
                    </button>
                  </div>

                  {isAddingSpace && (
                    <div style={{ marginBottom: '10px', width: '100%', background: 'var(--bg-subtle)', padding: '10px', borderRadius: '10px', border: '1px solid var(--border-medium)' }}>
                      <div style={{ display: 'flex', gap: '6px', alignItems: 'center', width: '100%' }}>
                        <button
                          type="button"
                          onClick={() => setShowSpaceIconPicker(!showSpaceIconPicker)}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '2px',
                            height: '38px',
                            minHeight: '38px',
                            padding: '0 8px',
                            background: '#fff',
                            border: showSpaceIconPicker ? '1.5px solid var(--toss-blue)' : '1px solid var(--border-medium)',
                            borderRadius: '8px',
                            cursor: 'pointer',
                            flexShrink: 0
                          }}
                          title="기본 공간 아이콘 선택"
                        >
                          <EmojiIcon icon={newSpaceIcon} size={20} />
                          <ChevronDown size={12} color="var(--text-tertiary)" />
                        </button>
                        <input
                          type="text"
                          className="input-text"
                          style={{ flex: 1, minWidth: 0, minHeight: '38px', height: '38px', fontSize: '14px', padding: '0 12px', background: '#fff', border: '1.5px solid var(--toss-blue)', borderRadius: '8px', boxSizing: 'border-box' }}
                          placeholder="새 공간 이름 (예: 안방, 베란다)"
                          value={newSpaceName}
                          onChange={(e) => setNewSpaceName(e.target.value)}
                          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleQuickCreateSpace(); } }}
                          autoFocus
                        />
                        <button
                          type="button"
                          onClick={handleQuickCreateSpace}
                          className="btn-primary"
                          style={{ width: 'auto', flexShrink: 0, minHeight: '38px', height: '38px', padding: '0 14px', fontSize: '13px', whiteSpace: 'nowrap', borderRadius: '8px' }}
                          disabled={isCreatingLoc || !newSpaceName.trim()}
                        >
                          {isCreatingLoc ? '추가 중...' : '추가'}
                        </button>
                        <button
                          type="button"
                          onClick={handleCancelSpaceAdd}
                          className="btn-secondary"
                          style={{ width: 'auto', flexShrink: 0, minHeight: '38px', height: '38px', padding: '0 10px', fontSize: '13px', whiteSpace: 'nowrap', borderRadius: '8px' }}
                        >
                          취소
                        </button>
                      </div>

                      {showSpaceIconPicker && (
                        <div style={{
                          marginTop: '8px',
                          padding: '10px',
                          background: '#fff',
                          border: '1px solid var(--border-medium)',
                          borderRadius: '8px',
                          boxShadow: '0 4px 12px rgba(0,0,0,0.06)'
                        }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                            <span style={{ fontSize: '12px', color: 'var(--text-secondary)', fontWeight: '700' }}>
                              기본 공간 아이콘 선택
                            </span>
                            <button
                              type="button"
                              onClick={() => setShowSpaceIconPicker(false)}
                              style={{ border: 'none', background: 'none', cursor: 'pointer', padding: '2px', display: 'flex' }}
                            >
                              <X size={14} color="var(--text-tertiary)" />
                            </button>
                          </div>
                          <div style={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(6, 1fr)',
                            gap: '6px',
                            maxHeight: '140px',
                            overflowY: 'auto',
                            padding: '2px'
                          }}>
                            {DEFAULT_SPACE_ICONS.map((ic) => (
                              <button
                                key={ic}
                                type="button"
                                onClick={() => {
                                  setNewSpaceIcon(ic);
                                  setShowSpaceIconPicker(false);
                                }}
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  height: '38px',
                                  borderRadius: '8px',
                                  border: newSpaceIcon === ic ? '2px solid var(--toss-blue)' : '1px solid var(--border-medium)',
                                  background: newSpaceIcon === ic ? 'var(--toss-blue-light)' : '#fff',
                                  cursor: 'pointer',
                                  padding: 0
                                }}
                              >
                                <EmojiIcon icon={ic} size={22} />
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  <div style={{ position: 'relative' }}>
                    <div 
                      onClick={() => {
                        setIsSpaceDropdownOpen(!isSpaceDropdownOpen);
                        setIsStorageDropdownOpen(false);
                        setIsSectionDropdownOpen(false);
                      }}
                      style={{ 
                        display: 'flex', 
                        alignItems: 'center', 
                        justifyContent: 'space-between', 
                        width: '100%', 
                        minHeight: '42px', height: 'auto', 
                        padding: '0 12px', 
                        background: '#fff', 
                        border: isSpaceDropdownOpen ? '1.5px solid var(--toss-blue)' : '1px solid var(--border-medium)', 
                        borderRadius: 'var(--radius-sm)', 
                        cursor: 'pointer', 
                        fontSize: '14px',
                        boxShadow: isSpaceDropdownOpen ? '0 0 0 3px rgba(49, 130, 246, 0.15)' : 'none',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        {selectedSpace ? (
                          <>
                            <EmojiIcon icon={selectedSpace.icon} size={18} />
                            <span style={{ color: 'var(--text-primary)', fontWeight: '600' }}>{selectedSpace.name}</span>
                          </>
                        ) : (
                          <span style={{ color: 'var(--text-tertiary)' }}>공간을 선택하세요</span>
                        )}
                      </div>
                      <ChevronDown 
                        size={18} 
                        color="var(--text-tertiary)" 
                        style={{ 
                          transform: isSpaceDropdownOpen ? 'rotate(180deg)' : 'none', 
                          transition: 'transform 0.2s ease' 
                        }} 
                      />
                    </div>
                    {isSpaceDropdownOpen && (
                      <>
                        <div 
                          onClick={() => setIsSpaceDropdownOpen(false)}
                          style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, zIndex: 999 }}
                        />
                        <div style={{ 
                          position: 'absolute', 
                          top: 'calc(100% + 4px)', 
                          left: 0, 
                          right: 0, 
                          background: '#fff', 
                          border: '1px solid var(--border-medium)', 
                          borderRadius: 'var(--radius-sm)', 
                          boxShadow: '0 8px 24px rgba(0,0,0,0.12)', 
                          zIndex: 1000, 
                          maxHeight: '200px', 
                          overflowY: 'auto' 
                        }}>
                          {spaces.length === 0 ? (
                            <div style={{ padding: '12px', fontSize: '13px', color: 'var(--text-tertiary)', textAlign: 'center' }}>
                              등록된 공간이 없습니다.
                            </div>
                          ) : (
                            spaces.map(s => {
                              const isSelected = editSpaceId === s.id;
                              return (
                                <div 
                                  key={s.id} 
                                  onClick={() => {
                                    setEditSpaceId(s.id); 
                                    setEditStorageId(''); 
                                    setEditSectionId('');
                                    setIsSpaceDropdownOpen(false);
                                  }}
                                  style={{ 
                                    display: 'flex', 
                                    alignItems: 'center', 
                                    gap: '10px', 
                                    padding: '10px 12px', 
                                    cursor: 'pointer', 
                                    fontSize: '14px',
                                    background: isSelected ? 'var(--toss-blue-light)' : '#fff',
                                    borderBottom: '1px solid var(--border-subtle)'
                                  }}
                                  className="dropdown-option-hover"
                                >
                                  <EmojiIcon icon={s.icon} size={18} />
                                  <span style={{ fontWeight: isSelected ? '700' : '500', color: isSelected ? 'var(--toss-blue)' : 'var(--text-primary)' }}>
                                    {s.name}
                                  </span>
                                  {isSelected && (
                                    <Check size={16} color="var(--toss-blue)" style={{ marginLeft: 'auto' }} />
                                  )}
                                </div>
                              );
                            })
                          )}
                          <div 
                            onClick={() => {
                              setIsSpaceDropdownOpen(false);
                              setIsAddingSpace(true);
                              setNewSpaceName('');
                            }}
                            style={{ 
                              display: 'flex', 
                              alignItems: 'center', 
                              justifyContent: 'center',
                              gap: '6px', 
                              padding: '10px', 
                              cursor: 'pointer', 
                              fontSize: '13px', 
                              fontWeight: '600',
                              color: 'var(--toss-blue)',
                              background: '#f8faff',
                              borderTop: '1px solid var(--border-subtle)'
                            }}
                          >
                            <Plus size={15} /> 새 공간 추가하기
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {/* 2단계: 수납처 */}
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                    <label className="form-label" style={{ margin: 0 }}>2단계: 수납처 *</label>
                    {editSpaceId && (
                      <button 
                        type="button" 
                        onClick={() => { setIsAddingStorage(!isAddingStorage); setNewStorageName(''); }}
                        style={{ border: 'none', background: 'none', color: 'var(--toss-blue)', fontSize: '13px', fontWeight: '600', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '2px', padding: '2px 4px' }}
                      >
                        {isAddingStorage ? <><X size={13} /> 닫기</> : <><Plus size={13} /> 새 수납처</>}
                      </button>
                    )}
                  </div>

                  {isAddingStorage && (
                    <div style={{ marginBottom: '10px', width: '100%', background: 'var(--bg-subtle)', padding: '10px', borderRadius: '10px', border: '1px solid var(--border-medium)' }}>
                      <div style={{ display: 'flex', gap: '6px', alignItems: 'center', width: '100%' }}>
                        <button
                          type="button"
                          onClick={() => setImagePickerTarget('storage')}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            height: '38px',
                            minHeight: '38px',
                            width: '42px',
                            minWidth: '42px',
                            padding: 0,
                            background: '#fff',
                            border: newStorageImagePreview ? '1.5px solid var(--toss-blue)' : '1px solid var(--border-medium)',
                            borderRadius: '8px',
                            cursor: 'pointer',
                            flexShrink: 0,
                            overflow: 'hidden'
                          }}
                          title={newStorageImagePreview ? '사진 변경' : '수납처 사진 등록 (카메라/앨범)'}
                        >
                          {newStorageImagePreview ? (
                            <img src={newStorageImagePreview} alt="수납처 사진" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                          ) : (
                            <Camera size={18} color="var(--text-secondary)" />
                          )}
                        </button>
                        <input
                          type="text"
                          className="input-text"
                          style={{ flex: 1, minWidth: 0, minHeight: '38px', height: '38px', fontSize: '14px', padding: '0 12px', background: '#fff', border: '1.5px solid var(--toss-blue)', borderRadius: '8px', boxSizing: 'border-box' }}
                          placeholder="새 수납처 이름 (예: 서랍장, 옷장)"
                          value={newStorageName}
                          onChange={(e) => setNewStorageName(e.target.value)}
                          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleQuickCreateStorage(); } }}
                          autoFocus
                        />
                        <button
                          type="button"
                          onClick={handleQuickCreateStorage}
                          className="btn-primary"
                          style={{ width: 'auto', flexShrink: 0, minHeight: '38px', height: '38px', padding: '0 14px', fontSize: '13px', whiteSpace: 'nowrap', borderRadius: '8px' }}
                          disabled={isCreatingLoc || !newStorageName.trim()}
                        >
                          {isCreatingLoc ? '추가 중...' : '추가'}
                        </button>
                        <button
                          type="button"
                          onClick={handleCancelStorageAdd}
                          className="btn-secondary"
                          style={{ width: 'auto', flexShrink: 0, minHeight: '38px', height: '38px', padding: '0 10px', fontSize: '13px', whiteSpace: 'nowrap', borderRadius: '8px' }}
                        >
                          취소
                        </button>
                      </div>

                      {newStorageImagePreview ? (
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '6px', padding: '4px 8px', background: '#fff', borderRadius: '6px', border: '1px solid var(--border-subtle)' }}>
                          <span style={{ fontSize: '12px', color: 'var(--toss-blue)', fontWeight: '600' }}>
                            📷 수납처 사진 첨부됨
                          </span>
                          <button
                            type="button"
                            onClick={() => { setNewStorageImageFile(null); setNewStorageImagePreview(null); }}
                            style={{ border: 'none', background: 'none', color: 'var(--text-tertiary)', fontSize: '11px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '2px', padding: '2px 4px' }}
                          >
                            <X size={12} /> 사진 삭제
                          </button>
                        </div>
                      ) : (
                        <div style={{ fontSize: '11px', color: 'var(--text-tertiary)', marginTop: '6px' }}>
                          💡 사진을 등록하지 않으면 기본 아이콘(📦 박스)으로 생성됩니다.
                        </div>
                      )}
                    </div>
                  )}

                  <div style={{ position: 'relative' }}>
                    <div 
                      onClick={() => {
                        if (!editSpaceId) return;
                        setIsStorageDropdownOpen(!isStorageDropdownOpen);
                        setIsSpaceDropdownOpen(false);
                        setIsSectionDropdownOpen(false);
                      }}
                      style={{ 
                        display: 'flex', 
                        alignItems: 'center', 
                        justifyContent: 'space-between', 
                        width: '100%', 
                        minHeight: '42px', height: 'auto', 
                        padding: '0 12px', 
                        background: editSpaceId ? '#fff' : 'var(--bg-subtle)', 
                        border: isStorageDropdownOpen ? '1.5px solid var(--toss-blue)' : '1px solid var(--border-medium)', 
                        borderRadius: 'var(--radius-sm)', 
                        cursor: editSpaceId ? 'pointer' : 'not-allowed', 
                        opacity: editSpaceId ? 1 : 0.65,
                        fontSize: '14px',
                        boxShadow: isStorageDropdownOpen ? '0 0 0 3px rgba(49, 130, 246, 0.15)' : 'none',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        {selectedStorage ? (
                          <>
                            {selectedStorage.image_url ? (
                              <img src={selectedStorage.image_url} alt={selectedStorage.name} style={{ width: '18px', height: '18px', borderRadius: '4px', objectFit: 'contain', background: '#f8f9fa', flexShrink: 0 }} />
                            ) : (
                              <EmojiIcon icon={selectedStorage.icon || '📦'} size={18} />
                            )}
                            <span style={{ color: 'var(--text-primary)', fontWeight: '600' }}>{selectedStorage.name}</span>
                          </>
                        ) : (
                          <span style={{ color: 'var(--text-tertiary)' }}>
                            {!editSpaceId ? '공간을 선택하세요' : '수납처를 선택하세요'}
                          </span>
                        )}
                      </div>
                      <ChevronDown 
                        size={18} 
                        color="var(--text-tertiary)" 
                        style={{ 
                          transform: isStorageDropdownOpen ? 'rotate(180deg)' : 'none', 
                          transition: 'transform 0.2s ease' 
                        }} 
                      />
                    </div>
                    {isStorageDropdownOpen && editSpaceId && (
                      <>
                        <div 
                          onClick={() => setIsStorageDropdownOpen(false)}
                          style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, zIndex: 999 }}
                        />
                        <div style={{ 
                          position: 'absolute', 
                          top: 'calc(100% + 4px)', 
                          left: 0, 
                          right: 0, 
                          background: '#fff', 
                          border: '1px solid var(--border-medium)', 
                          borderRadius: 'var(--radius-sm)', 
                          boxShadow: '0 8px 24px rgba(0,0,0,0.12)', 
                          zIndex: 1000, 
                          maxHeight: '200px', 
                          overflowY: 'auto' 
                        }}>
                          {storages.filter(st => st.space_id === editSpaceId).length === 0 ? (
                            <div style={{ padding: '12px', fontSize: '13px', color: 'var(--text-tertiary)', textAlign: 'center' }}>
                              이 공간에 등록된 수납처가 없습니다.
                            </div>
                          ) : (
                            storages.filter(st => st.space_id === editSpaceId).map(st => {
                              const isSelected = editStorageId === st.id;
                              return (
                                <div 
                                  key={st.id} 
                                  onClick={() => {
                                    setEditStorageId(st.id); 
                                    setEditSectionId('');
                                    setIsStorageDropdownOpen(false);
                                  }}
                                  style={{ 
                                    display: 'flex', 
                                    alignItems: 'center', 
                                    gap: '10px', 
                                    padding: '10px 12px', 
                                    cursor: 'pointer', 
                                    fontSize: '14px',
                                    background: isSelected ? 'var(--toss-blue-light)' : '#fff',
                                    borderBottom: '1px solid var(--border-subtle)'
                                  }}
                                  className="dropdown-option-hover"
                                >
                                  {st.image_url ? (
                                    <img src={st.image_url} alt={st.name} style={{ width: '18px', height: '18px', borderRadius: '4px', objectFit: 'contain', background: '#f8f9fa', flexShrink: 0 }} />
                                  ) : (
                                    <EmojiIcon icon={st.icon || '📦'} size={18} />
                                  )}
                                  <span style={{ fontWeight: isSelected ? '700' : '500', color: isSelected ? 'var(--toss-blue)' : 'var(--text-primary)' }}>{st.name}</span>
                                  {isSelected && (
                                    <Check size={16} color="var(--toss-blue)" style={{ marginLeft: 'auto' }} />
                                  )}
                                </div>
                              );
                            })
                          )}
                          <div 
                            onClick={() => {
                              setIsStorageDropdownOpen(false);
                              setIsAddingStorage(true);
                              setNewStorageName('');
                            }}
                            style={{ 
                              display: 'flex', 
                              alignItems: 'center', 
                              justifyContent: 'center',
                              gap: '6px', 
                              padding: '10px', 
                              cursor: 'pointer', 
                              fontSize: '13px', 
                              fontWeight: '600',
                              color: 'var(--toss-blue)',
                              background: '#f8faff',
                              borderTop: '1px solid var(--border-subtle)'
                            }}
                          >
                            <Plus size={15} /> 새 수납처 추가하기
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {/* 3단계: 세부위치 */}
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                    <label className="form-label" style={{ margin: 0 }}>3단계: 세부 위치 *</label>
                    {editStorageId && (
                      <button 
                        type="button" 
                        onClick={() => { setIsAddingSection(!isAddingSection); setNewSectionName(''); }}
                        style={{ border: 'none', background: 'none', color: 'var(--toss-blue)', fontSize: '13px', fontWeight: '600', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '2px', padding: '2px 4px' }}
                      >
                        {isAddingSection ? <><X size={13} /> 닫기</> : <><Plus size={13} /> 새 위치</>}
                      </button>
                    )}
                  </div>

                  {isAddingSection && (
                    <div style={{ marginBottom: '10px', width: '100%', background: 'var(--bg-subtle)', padding: '10px', borderRadius: '10px', border: '1px solid var(--border-medium)' }}>
                      <div style={{ display: 'flex', gap: '6px', alignItems: 'center', width: '100%' }}>
                        <button
                          type="button"
                          onClick={() => setImagePickerTarget('section')}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            height: '38px',
                            minHeight: '38px',
                            width: '42px',
                            minWidth: '42px',
                            padding: 0,
                            background: '#fff',
                            border: newSectionImagePreview ? '1.5px solid var(--toss-blue)' : '1px solid var(--border-medium)',
                            borderRadius: '8px',
                            cursor: 'pointer',
                            flexShrink: 0,
                            overflow: 'hidden'
                          }}
                          title={newSectionImagePreview ? '사진 변경' : '세부위치 사진 등록 (카메라/앨범)'}
                        >
                          {newSectionImagePreview ? (
                            <img src={newSectionImagePreview} alt="세부위치 사진" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                          ) : (
                            <Camera size={18} color="var(--text-secondary)" />
                          )}
                        </button>
                        <input
                          type="text"
                          className="input-text"
                          style={{ flex: 1, minWidth: 0, minHeight: '38px', height: '38px', fontSize: '14px', padding: '0 12px', background: '#fff', border: '1.5px solid var(--toss-blue)', borderRadius: '8px', boxSizing: 'border-box' }}
                          placeholder="새 세부 위치 (예: 1번칸, 맨위)"
                          value={newSectionName}
                          onChange={(e) => setNewSectionName(e.target.value)}
                          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleQuickCreateSection(); } }}
                          autoFocus
                        />
                        <button
                          type="button"
                          onClick={handleQuickCreateSection}
                          className="btn-primary"
                          style={{ width: 'auto', flexShrink: 0, minHeight: '38px', height: '38px', padding: '0 14px', fontSize: '13px', whiteSpace: 'nowrap', borderRadius: '8px' }}
                          disabled={isCreatingLoc || !newSectionName.trim()}
                        >
                          {isCreatingLoc ? '추가 중...' : '추가'}
                        </button>
                        <button
                          type="button"
                          onClick={handleCancelSectionAdd}
                          className="btn-secondary"
                          style={{ width: 'auto', flexShrink: 0, minHeight: '38px', height: '38px', padding: '0 10px', fontSize: '13px', whiteSpace: 'nowrap', borderRadius: '8px' }}
                        >
                          취소
                        </button>
                      </div>

                      {newSectionImagePreview ? (
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '6px', padding: '4px 8px', background: '#fff', borderRadius: '6px', border: '1px solid var(--border-subtle)' }}>
                          <span style={{ fontSize: '12px', color: 'var(--toss-blue)', fontWeight: '600' }}>
                            📷 세부위치 사진 첨부됨
                          </span>
                          <button
                            type="button"
                            onClick={() => { setNewSectionImageFile(null); setNewSectionImagePreview(null); }}
                            style={{ border: 'none', background: 'none', color: 'var(--text-tertiary)', fontSize: '11px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '2px', padding: '2px 4px' }}
                          >
                            <X size={12} /> 사진 삭제
                          </button>
                        </div>
                      ) : (
                        <div style={{ fontSize: '11px', color: 'var(--text-tertiary)', marginTop: '6px' }}>
                          💡 사진을 등록하지 않으면 기본 아이콘(📍 spot)으로 생성됩니다.
                        </div>
                      )}
                    </div>
                  )}
                  <div style={{ position: 'relative' }}>
                    <div 
                      onClick={() => {
                        if (!editStorageId) return;
                        setIsSectionDropdownOpen(!isSectionDropdownOpen);
                        setIsSpaceDropdownOpen(false);
                        setIsStorageDropdownOpen(false);
                      }}
                      style={{ 
                        display: 'flex', 
                        alignItems: 'center', 
                        justifyContent: 'space-between', 
                        width: '100%', 
                        minHeight: '42px', height: 'auto', 
                        padding: '0 12px', 
                        background: editStorageId ? '#fff' : 'var(--bg-subtle)', 
                        border: isSectionDropdownOpen ? '1.5px solid var(--toss-blue)' : '1px solid var(--border-medium)', 
                        borderRadius: 'var(--radius-sm)', 
                        cursor: editStorageId ? 'pointer' : 'not-allowed', 
                        opacity: editStorageId ? 1 : 0.65,
                        fontSize: '14px',
                        boxShadow: isSectionDropdownOpen ? '0 0 0 3px rgba(49, 130, 246, 0.15)' : 'none',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        {selectedSection ? (
                          <>
                            {selectedSection.image_url ? (
                              <img src={selectedSection.image_url} alt={selectedSection.name} style={{ width: '18px', height: '18px', borderRadius: '4px', objectFit: 'contain', background: '#f8f9fa' }} />
                            ) : (
                              <EmojiIcon icon={selectedSection.icon || '📍'} size={18} />
                            )}
                            <span style={{ color: 'var(--text-primary)', fontWeight: '600' }}>{selectedSection.name}</span>
                          </>
                        ) : (
                          <span style={{ color: 'var(--text-tertiary)' }}>
                            {!editStorageId ? '수납처를 선택하세요' : '세부위치를 선택하세요'}
                          </span>
                        )}
                      </div>
                      <ChevronDown 
                        size={18} 
                        color="var(--text-tertiary)" 
                        style={{ 
                          transform: isSectionDropdownOpen ? 'rotate(180deg)' : 'none', 
                          transition: 'transform 0.2s ease' 
                        }} 
                      />
                    </div>
                    {isSectionDropdownOpen && editStorageId && (
                      <>
                        <div 
                          onClick={() => setIsSectionDropdownOpen(false)}
                          style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, zIndex: 999 }}
                        />
                        <div style={{ 
                          position: 'absolute', 
                          top: 'calc(100% + 4px)', 
                          left: 0, 
                          right: 0, 
                          background: '#fff', 
                          border: '1px solid var(--border-medium)', 
                          borderRadius: 'var(--radius-sm)', 
                          boxShadow: '0 8px 24px rgba(0,0,0,0.12)', 
                          zIndex: 1000, 
                          maxHeight: '200px', 
                          overflowY: 'auto' 
                        }}>
                          {sections.filter(se => se.storage_id === editStorageId).length === 0 ? (
                            <div style={{ padding: '12px', fontSize: '13px', color: 'var(--text-tertiary)', textAlign: 'center' }}>
                              이 수납처에 등록된 세부위치가 없습니다.
                            </div>
                          ) : (
                            sections.filter(se => se.storage_id === editStorageId).map(se => {
                              const isSelected = editSectionId === se.id;
                              return (
                                <div 
                                  key={se.id} 
                                  onClick={() => {
                                    setEditSectionId(se.id); 
                                    setIsSectionDropdownOpen(false);
                                  }}
                                  style={{ 
                                    display: 'flex', 
                                    alignItems: 'center', 
                                    gap: '10px', 
                                    padding: '10px 12px', 
                                    cursor: 'pointer', 
                                    fontSize: '14px',
                                    background: isSelected ? 'var(--toss-blue-light)' : '#fff',
                                    borderBottom: '1px solid var(--border-subtle)'
                                  }}
                                  className="dropdown-option-hover"
                                >
                                  {se.image_url ? (
                                    <img src={se.image_url} alt={se.name} style={{ width: '18px', height: '18px', borderRadius: '4px', objectFit: 'contain', background: '#f8f9fa' }} />
                                  ) : (
                                    <EmojiIcon icon={se.icon || '📍'} size={18} />
                                  )}
                                  <span style={{ fontWeight: isSelected ? '700' : '500', color: isSelected ? 'var(--toss-blue)' : 'var(--text-primary)' }}>{se.name}</span>
                                  {isSelected && (
                                    <Check size={16} color="var(--toss-blue)" style={{ marginLeft: 'auto' }} />
                                  )}
                                </div>
                              );
                            })
                          )}
                          <div 
                            onClick={() => {
                              setIsSectionDropdownOpen(false);
                              setIsAddingSection(true);
                              setNewSectionName('');
                            }}
                            style={{ 
                              display: 'flex', 
                              alignItems: 'center', 
                              justifyContent: 'center',
                              gap: '6px', 
                              padding: '10px', 
                              cursor: 'pointer', 
                              fontSize: '13px', 
                              fontWeight: '600',
                              color: 'var(--toss-blue)',
                              background: '#f8faff',
                              borderTop: '1px solid var(--border-subtle)'
                            }}
                          >
                            <Plus size={15} /> 새 세부위치 추가하기
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {/* 3단계 전체 등록 안내 메시지 */}
                {(!editSpaceId || !editStorageId || !editSectionId) && (
                  <div style={{
                    padding: '10px 12px',
                    background: '#fff9db',
                    border: '1px solid #ffe066',
                    borderRadius: '8px',
                    fontSize: '13px',
                    color: '#d9480f',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    lineHeight: '1.4'
                  }}>
                    <AlertCircle size={16} style={{ flexShrink: 0 }} />
                    <span>
                      {!editSpaceId
                        ? '보관할 1단계 공간을 선택하거나 추가해 주세요.'
                        : !editStorageId
                          ? '새 공간이 선택되었습니다. 2단계 [+ 새 수납처]를 추가해 주세요.'
                          : '3단계 [+ 새 위치]를 추가하여 보관할 위치 지정을 완료해 주세요.'}
                    </span>
                  </div>
                )}
              </div>
              )}

              {/* 4. 추가 정보 수정 아코디언 (기본 접힘 + 통일된 그룹 카드) */}
              <div style={{
                border: '1px solid var(--border-medium)',
                borderRadius: '12px',
                background: '#fff',
                overflow: 'hidden'
              }}>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('tickWeak');
                    setIsEditExtraInfoOpen(prev => !prev);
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
                    {/* 유통기한 카드 */}
                    <div style={{ padding: '12px 14px', background: 'var(--bg-subtle)', borderRadius: '10px', border: '1px solid var(--border-medium)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                        <label className="form-label" style={{ margin: 0, fontSize: '14px' }}>유통기한</label>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontSize: '13px', fontWeight: '600', color: 'var(--text-secondary)', userSelect: 'none' }}>
                          <input 
                            type="checkbox" 
                            checked={!editHasExpiration} 
                            onChange={(e) => {
                              setEditHasExpiration(!e.target.checked);
                              if (e.target.checked) setEditExpirationDate('');
                            }} 
                            style={{ cursor: 'pointer', width: '14px', minHeight: '14px', height: 'auto', margin: 0 }}
                          />
                          유통기한 없음 (N/A)
                        </label>
                      </div>
                      {editHasExpiration ? (
                        <input 
                          type="date"
                          className="input-text"
                          value={editExpirationDate}
                          onChange={(e) => setEditExpirationDate(e.target.value)}
                          style={{ minHeight: '42px', height: 'auto', padding: '0 12px', fontSize: '14px', background: '#fff' }}
                        />
                      ) : (
                        <div style={{ minHeight: '42px', border: '1px solid var(--border-medium)', borderRadius: 'var(--radius-sm)', background: '#fff', color: 'var(--text-tertiary)', display: 'flex', alignItems: 'center', padding: '0 12px', fontSize: '13.5px', fontWeight: '500' }}>
                          유통기한 정보 없음 (N/A)
                        </div>
                      )}
                    </div>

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

                    {/* 태그 그룹 카드 */}
                    <div style={{ padding: '12px 14px', background: 'var(--bg-subtle)', borderRadius: '10px', border: '1px solid var(--border-medium)' }}>
                      <label className="form-label" style={{ fontSize: '14px', marginBottom: '8px' }}>태그</label>
                      {editTags.length > 0 && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '8px' }}>
                          {editTags.map(t => (
                            <span key={t} className="badge badge-blue" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '5px 9px' }}>
                              <Tag size={11} /> {t}
                              <button type="button" onClick={() => handleRemoveEditTag(t)} style={{ border: 'none', background: 'none', display: 'flex', cursor: 'pointer', padding: 0 }}>
                                <X size={11} color="var(--toss-blue)" />
                              </button>
                            </span>
                          ))}
                        </div>
                      )}
                      <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                        <input 
                          type="text"
                          className="input-text"
                          style={{ flex: 1, minWidth: 0, width: '100%', minHeight: '42px', height: '42px', padding: '0 12px', fontSize: '14px', background: '#fff' }}
                          placeholder="태그 입력 (Enter 또는 추가)"
                          enterKeyHint="done"
                          value={editTagInput}
                          onChange={(e) => setEditTagInput(e.target.value)}
                          onKeyDown={handleAddEditTag}
                          onBlur={commitEditTag}
                        />
                        <button
                          type="button"
                          onClick={() => { triggerHaptic('tickWeak'); commitEditTag(); }}
                          disabled={!editTagInput.trim()}
                          className="btn-secondary"
                          style={{ width: 'auto', minWidth: '64px', minHeight: '42px', height: '42px', padding: '0 14px', flexShrink: 0, fontWeight: '700', fontSize: '14px', borderRadius: 'var(--radius-xs)', margin: 0, opacity: !editTagInput.trim() ? 0.45 : 1 }}
                        >
                          추가
                        </button>
                      </div>
                      {allTags.length > 0 && (
                        <div style={{ marginTop: '8px' }}>
                          <span style={{ fontSize: '12px', color: 'var(--text-tertiary)', fontWeight: '600', display: 'block', marginBottom: '6px' }}>
                            🏷️ 기존 등록된 태그에서 선택
                          </span>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', maxHeight: '110px', overflowY: 'auto', padding: '2px', WebkitOverflowScrolling: 'touch' }}>
                            {allTags.map(tag => {
                              const isSelected = editTags.includes(tag);
                              return (
                                <button
                                  key={tag}
                                  type="button"
                                  onClick={() => {
                                    triggerHaptic('tickWeak');
                                    if (isSelected) setEditTags(prev => prev.filter(t => t !== tag));
                                    else setEditTags(prev => [...prev, tag]);
                                  }}
                                  style={{
                                    display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '4px 8px', borderRadius: '16px', fontSize: '12px',
                                    fontWeight: isSelected ? '700' : '500',
                                    border: isSelected ? '1px solid var(--toss-blue)' : '1px solid var(--border-medium)',
                                    background: isSelected ? 'var(--toss-blue-light)' : '#ffffff',
                                    color: isSelected ? 'var(--toss-blue)' : 'var(--text-secondary)',
                                    cursor: 'pointer'
                                  }}
                                >
                                  {isSelected ? <Check size={10} strokeWidth={2.8} /> : <Plus size={10} />}
                                  <span>{tag}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>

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
