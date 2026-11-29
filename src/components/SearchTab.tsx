import React, { useState, useEffect, useRef } from 'react';
import { useData } from '../contexts/DataContext';
import { useAuth } from '../contexts/AuthContext';
import { Search, Tag, X, ChevronRight, ChevronLeft, ChevronDown, Archive, Clock, Calendar, Camera, Trash2, Check, Plus, AlertCircle } from 'lucide-react';
import type { Item } from '../types';
import BottomSheet from './BottomSheet';
import EmojiIcon from './EmojiIcon';
import { getExpirationBadgeInfo } from '../utils/expiration';
import { generateHapticFeedback } from '@apps-in-toss/web-framework';
import { DEFAULT_SPACE_ICONS } from '../utils/iconLoader';
import { ImagePickerBottomSheet } from './ImagePickerBottomSheet';
import InlineDeleteConfirmBar from './InlineDeleteConfirmBar';
import { showToast } from '../utils/toast';
import { ENABLE_FAMILY_SYNC } from '../version';
import { triggerSearchViewAd } from '../services/ads';
import { trackItemSearched } from '../services/analytics';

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

interface SearchTabProps {
  onNavigateTab?: (tab: 'home' | 'explore' | 'add' | 'search', params?: any) => void;
  onZoomImage: (url: string | null) => void;
  registerBackHandler?: (handler: () => boolean) => () => void;
}

// 한글 초성 추출 함수
const getChosung = (str: string) => {
  const cho = [
    'ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'
  ];
  let result = '';
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i) - 44032;
    if (code > -1 && code < 11172) {
      result += cho[Math.floor(code / 588)];
    } else {
      result += str.charAt(i);
    }
  }
  return result.toLowerCase();
};

export const SearchTab: React.FC<SearchTabProps> = ({ onNavigateTab, onZoomImage, registerBackHandler }) => {
  const { items, spaces, storages, sections, deleteItem, updateItem, uploadImage, allTags, createSpace, createStorage, createSection } = useData();
  const { user, activeGroup, isOwner: authIsOwner, activeGroupMembers } = useAuth();
  const isOwner = Boolean(authIsOwner || (activeGroup && user && (activeGroup.owner_id === user.id || activeGroupMembers?.some(m => m.user_id === user.id && m.role === 'owner'))));
  
  // 파일 입력 Ref 선언 ( label 터치 오류 차단용 )
  const editFileInputRef = useRef<HTMLInputElement>(null);

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Item[]>([]);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  
  // 물건 상세 모달 상태
  const [viewItemId, setViewItemId] = useState<string | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [isPendingDelete, setIsPendingDelete] = useState(false);
  const [isEditLocationExpanded, setIsEditLocationExpanded] = useState(false);
  const [isEditExtraInfoOpen, setIsEditExtraInfoOpen] = useState(false);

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

  useEffect(() => {
    if (!isDetailOpen || !isEditing) {
      handleCancelSpaceAdd();
      handleCancelStorageAdd();
      handleCancelSectionAdd();
    }
  }, [isDetailOpen, isEditing]);

  // 로컬스토리지에서 최근 검색어 가져오기 및 세션 스토리지 자동 검색 키워드 확인
  useEffect(() => {
    const stored = localStorage.getItem('wii_recent_searches');
    if (stored) {
      setRecentSearches(JSON.parse(stored));
    }

    try {
      const keyword = sessionStorage.getItem('wii_search_keyword');
      if (keyword) {
        setQuery(keyword);
        sessionStorage.removeItem('wii_search_keyword');
      }
    } catch (e) {
      console.error(e);
    }
  }, []);



  // 검색어 입력 시 실시간 매칭
  useEffect(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) {
      setResults([]);
      return;
    }

    const isChosungQuery = /^[ㄱ-ㅎ\s]+$/.test(trimmed);

    const filtered = items.filter(item => {
      // 1. 이름 매칭 (일반/초성)
      const name = item.name.toLowerCase();
      const nameMatch = name.includes(trimmed);
      const chosungMatch = isChosungQuery && getChosung(item.name).includes(trimmed);
      
      // 2. 설명 매칭
      const descMatch = item.description?.toLowerCase().includes(trimmed) || false;
      
      // 3. 태그 매칭
      const tagMatch = item.tags.some(tag => tag.toLowerCase().includes(trimmed));

      return nameMatch || chosungMatch || descMatch || tagMatch;
    });

    setResults(filtered);
  }, [query, items]);

  // 최근 검색어 추가 및 검색 실행
  const handleSearchSubmit = (searchTerm: string) => {
    const term = searchTerm.trim();
    if (!term) return;

    setQuery(term);

    // 중복 제거 및 최근 5개 유지
    setRecentSearches(prev => {
      const updated = [term, ...prev.filter(t => t !== term)].slice(0, 5);
      localStorage.setItem('wii_recent_searches', JSON.stringify(updated));
      return updated;
    });

    // 토스 분석 지표 이벤트 전송
    trackItemSearched(term, results.length).catch(e => console.warn(e));
  };

  const handleClearRecentSearch = (termToRemove: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setRecentSearches(prev => {
      const updated = prev.filter(t => t !== termToRemove);
      localStorage.setItem('wii_recent_searches', JSON.stringify(updated));
      return updated;
    });
  };

  // 물건의 전체 경로 구하기 (예: "안방 > 옷장 > 첫째 서랍")
  const getItemPath = (sectionId: string) => {
    const section = sections.find((s) => s.id === sectionId);
    if (!section) return '알 수 없는 세부위치';

    const storage = storages.find((st) => st.id === section.storage_id);
    if (!storage) return section.name;

    const space = spaces.find((sp) => sp.id === storage.space_id);
    if (!space) return `${storage.name} > ${section.name}`;

    return (
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', verticalAlign: 'middle', flexWrap: 'wrap' }}>
        <EmojiIcon icon={space.icon} size={12} style={{ marginRight: '2px' }} />
        <span>{space.name}</span>
        <span style={{ color: 'var(--text-tertiary)', opacity: 0.7 }}>&gt;</span>
        <span>{storage.name}</span>
        <span style={{ color: 'var(--text-tertiary)', opacity: 0.7 }}>&gt;</span>
        <span>{section.name}</span>
      </span>
    );
  };

  // 모든 등록된 태그 구하기 (추천 태그용: 상위 8개)
  const popularTags = allTags.slice(0, 8);

  const currentItem = items.find(i => i.id === viewItemId);
  const section = currentItem ? sections.find(s => s.id === currentItem.section_id) : null;
  const storage = section ? storages.find(st => st.id === section.storage_id) : null;
  const hasSectionImage = !!section?.image_url;
  const hasStorageImage = !!storage?.image_url;

  // 드롭다운 열림 상태
  const [isSpaceDropdownOpen, setIsSpaceDropdownOpen] = useState(false);
  const [isStorageDropdownOpen, setIsStorageDropdownOpen] = useState(false);
  const [isSectionDropdownOpen, setIsSectionDropdownOpen] = useState(false);

  // 현재 선택된 수정 대상 공간, 수납처, 세부위치
  const editSelectedSpace = spaces.find(s => s.id === editSpaceId);
  const editAvailableStorages = storages.filter(st => st.space_id === editSpaceId);
  const editSelectedStorage = editAvailableStorages.find(st => st.id === editStorageId);
  const editAvailableSections = sections.filter(sec => sec.storage_id === editStorageId);
  const editSelectedSection = editAvailableSections.find(sec => sec.id === editSectionId);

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
    if (items.length >= 30) {
      setTimeout(() => {
        triggerSearchViewAd(items.length).catch(err => console.warn('Failed to play search ad:', err));
      }, 200);
    }
  };

  // 토스 네이티브 뒤로가기(backEvent) 연동
  useEffect(() => {
    if (!registerBackHandler) return;

    const hasBackAction = !!viewItemId || isEditing;
    if (hasBackAction) {
      const unregister = registerBackHandler(() => {
        if (isEditing) {
          return handleBackFromEdit();
        }
        if (viewItemId) {
          handleCloseDetailModal();
          return true; // handled
        }
        return false;
      });
      return unregister;
    }
  }, [registerBackHandler, viewItemId, isEditing, hasUnsavedChanges, items.length]);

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

  return (
    <div className="page-transition">
      
      {/* 탭 헤더 타이틀 */}
      <h2 className="h2-title" style={{ fontSize: '20px', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '14px' }}>
        <Search size={20} color="var(--toss-blue)" />
        <span>검색</span>
      </h2>

      {/* 상단 고정(Sticky) 검색 입력 필드 */}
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
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
          <input
            type="text"
            className="input-text"
            style={{ paddingLeft: '48px', paddingRight: query ? '40px' : '16px', minHeight: '52px', height: 'auto' }}
            placeholder="물건명, 초성(예: ㅇㅍ), 태그, 설명 검색"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSearchSubmit(query)}
          />
          <Search size={20} color="var(--text-tertiary)" style={{ position: 'absolute', left: '16px' }} />
          
          {query && (
            <button
              onClick={() => setQuery('')}
              style={{ position: 'absolute', right: '14px', border: 'none', background: 'none', cursor: 'pointer', display: 'flex', padding: '4px' }}
            >
              <X size={18} color="var(--text-tertiary)" />
            </button>
          )}
        </div>
      </div>

      {/* 검색 결과 목록 */}
      {query.trim() ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ fontSize: '14px', color: 'var(--text-secondary)', fontWeight: '600', marginBottom: '4px' }}>
            검색 결과 {results.length}개
          </div>

          {results.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--text-tertiary)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px' }}>
              <Archive size={36} strokeWidth={1.5} />
              <span>일치하는 물건을 찾지 못했습니다.<br />초성이나 태그를 다시 확인해 보세요.</span>
            </div>
          ) : (
            results.map(item => (
              <div
                key={item.id}
                className="toss-card toss-card-interactive"
                style={{ margin: 0, padding: '12px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}
                onClick={() => {
                  handleSearchSubmit(query); // 최근 검색어 추가
                  setViewItemId(item.id);
                  setIsDetailOpen(true);
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0, flex: 1 }}>
                  {item.image_url ? (
                    <img src={item.image_url} alt={item.name} style={{ width: '48px', height: '48px', borderRadius: '8px', objectFit: 'contain', background: '#f8f9fa' }} />
                  ) : (
                    <div style={{ width: '48px', height: '48px', borderRadius: '8px', background: 'var(--toss-blue-light)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '22px' }}>
                      📦
                    </div>
                  )}
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '2px', flexWrap: 'wrap' }}>
                      <h4 style={{ fontSize: '17px', fontWeight: '600', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>
                        {item.name}
                      </h4>
                      {item.is_private && (
                        <span style={{ fontSize: '11px', fontWeight: '700', color: 'var(--toss-blue)', background: 'var(--toss-blue-light)', border: '1px solid rgba(49, 130, 246, 0.2)', padding: '2px 6px', borderRadius: '4px' }}>
                          🔒 개인
                        </span>
                      )}
                      {item.quantity > 1 && (
                        <span style={{ fontSize: '12px', color: 'var(--text-secondary)', background: 'var(--bg-input)', padding: '2px 6px', borderRadius: '4px' }}>
                          x{item.quantity}
                        </span>
                      )}
                      {item.expiration_date && (
                        (() => {
                          const badge = getExpirationBadgeInfo(item.expiration_date);
                          return (
                            <span style={{ 
                              fontSize: '11px', 
                              fontWeight: '700', 
                              color: badge.color, 
                              background: badge.bg, 
                              border: badge.border, 
                              padding: '2px 6px', 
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
                      <p style={{ 
                        fontSize: '13px', 
                        color: 'var(--text-secondary)', 
                        textOverflow: 'ellipsis', 
                        overflow: 'hidden', 
                        whiteSpace: 'nowrap',
                        margin: '2px 0'
                      }}>
                        {item.description}
                      </p>
                    )}
                    <p style={{ fontSize: '14px', color: 'var(--text-tertiary)', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>
                      {getItemPath(item.section_id)}
                    </p>
                  </div>
                </div>
                <ChevronRight size={18} color="var(--text-tertiary)" />
              </div>
            ))
          )}

        </div>
      ) : (
        /* 초기 기본 뷰: 최근 검색어 & 추천 태그 */
        <div>
          {/* 최근 검색어 */}
          {recentSearches.length > 0 && (
            <div style={{ marginBottom: '28px' }}>
              <div className="form-label" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>최근 검색어</span>
                <button
                  onClick={() => { setRecentSearches([]); localStorage.removeItem('wii_recent_searches'); }}
                  style={{ border: 'none', background: 'none', color: 'var(--text-tertiary)', fontSize: '14px', cursor: 'pointer' }}
                >
                  전체 삭제
                </button>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', marginTop: '10px' }}>
                {recentSearches.map(term => (
                  <div
                    key={term}
                    onClick={() => handleSearchSubmit(term)}
                    style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer' }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--text-secondary)' }}>
                      <Clock size={16} color="var(--text-tertiary)" />
                      <span style={{ fontSize: '17px' }}>{term}</span>
                    </div>
                    <button
                      onClick={(e) => handleClearRecentSearch(term, e)}
                      style={{ border: 'none', background: 'none', cursor: 'pointer', padding: '4px', display: 'flex' }}
                    >
                      <X size={14} color="var(--text-tertiary)" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 추천 태그 */}
          {popularTags.length > 0 && (
            <div>
              <label className="form-label">자주 찾는 태그</label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '8px' }}>
                {popularTags.map(tag => (
                  <button
                    key={tag}
                    onClick={() => handleSearchSubmit(tag)}
                    style={{
                      border: '1px solid var(--border-medium)',
                      background: 'var(--bg-subtle)',
                      padding: '8px 12px',
                      borderRadius: '20px',
                      fontSize: '14px',
                      color: 'var(--text-secondary)',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      transition: 'background var(--transition-fast)'
                    }}
                    onMouseEnter={(e) => e.currentTarget.style.background = 'var(--border-subtle)'}
                    onMouseLeave={(e) => e.currentTarget.style.background = 'var(--bg-subtle)'}
                  >
                    <Tag size={12} color="var(--toss-blue)" />
                    {tag}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 물건 상세 바텀시트 */}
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
          const editSelectedSpace = spaces.find(s => s.id === editSpaceId);
          const editSelectedStorage = storages.find(st => st.id === editStorageId);
          const editSelectedSection = sections.find(se => se.id === editSectionId);
          return isEditing ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {/* 1. 물건 이름 */}
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label" style={{ fontSize: '14px' }}>물건 이름 *</label>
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

              {/* 3. 보관 위치 (3단계 선택 완료 시 1줄 요약 카드, [변경] 클릭 시 펼침) */}
              {editSelectedSpace && editSelectedStorage && editSelectedSection && !isEditLocationExpanded ? (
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
                      <EmojiIcon icon={editSelectedSpace.icon} size={15} />
                      <span>{editSelectedSpace.name}</span>
                    </span>
                    <ChevronRight size={13} color="var(--text-tertiary)" />
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <EmojiIcon icon={editSelectedStorage.icon || '📦'} size={15} />
                      <span>{editSelectedStorage.name}</span>
                    </span>
                    <ChevronRight size={13} color="var(--text-tertiary)" />
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: 'var(--toss-blue)' }}>
                      <EmojiIcon icon={editSelectedSection.icon || '📍'} size={15} />
                      <span>{editSelectedSection.name}</span>
                    </span>
                  </div>
                </div>
              ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', padding: '14px', background: 'var(--bg-subtle)', borderRadius: '12px', border: '1px solid var(--border-medium)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '14.5px', fontWeight: 'bold', color: 'var(--text-primary)' }}>📍 보관할 위치 수정</span>
                  {editSelectedSpace && editSelectedStorage && editSelectedSection && (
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
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                    <label className="form-label" style={{ fontSize: '14px', margin: 0 }}>1단계: 공간 *</label>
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
                        {editSelectedSpace ? (
                          <>
                            <EmojiIcon icon={editSelectedSpace.icon} size={18} />
                            <span style={{ color: 'var(--text-primary)', fontWeight: '600' }}>{editSelectedSpace.name}</span>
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
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                    <label className="form-label" style={{ fontSize: '14px', margin: 0 }}>2단계: 수납처 *</label>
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
                        {editSelectedStorage ? (
                          <>
                            {editSelectedStorage.image_url ? (
                              <img 
                                src={editSelectedStorage.image_url} 
                                alt={editSelectedStorage.name} 
                                style={{ width: '18px', height: '18px', borderRadius: '4px', objectFit: 'contain', background: '#f8f9fa', flexShrink: 0 }} 
                              />
                            ) : (
                              <EmojiIcon icon={editSelectedStorage.icon || '📦'} size={18} />
                            )}
                            <span style={{ color: 'var(--text-primary)', fontWeight: '600' }}>{editSelectedStorage.name}</span>
                          </>
                        ) : (
                          <span style={{ color: 'var(--text-tertiary)' }}>
                            {!editSpaceId ? '먼저 공간을 선택해 주세요' : '수납처를 선택하세요'}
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
                          {editAvailableStorages.length === 0 ? (
                            <div style={{ padding: '12px', fontSize: '13px', color: 'var(--text-tertiary)', textAlign: 'center' }}>
                              이 공간에 등록된 수납처가 없습니다.
                            </div>
                          ) : (
                            editAvailableStorages.map(st => {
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
                                    <img 
                                      src={st.image_url} 
                                      alt={st.name} 
                                      style={{ width: '18px', height: '18px', borderRadius: '4px', objectFit: 'contain', background: '#f8f9fa', flexShrink: 0 }} 
                                    />
                                  ) : (
                                    <EmojiIcon icon={st.icon || '📦'} size={18} />
                                  )}
                                  <span style={{ fontWeight: isSelected ? '700' : '500', color: isSelected ? 'var(--toss-blue)' : 'var(--text-primary)' }}>
                                    {st.name}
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
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                    <label className="form-label" style={{ fontSize: '14px', margin: 0 }}>3단계: 세부 위치 *</label>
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
                        {editSelectedSection ? (
                          <>
                            {editSelectedSection.image_url ? (
                              <img 
                                src={editSelectedSection.image_url} 
                                alt={editSelectedSection.name} 
                                style={{ width: '18px', height: '18px', borderRadius: '4px', objectFit: 'contain', background: '#f8f9fa', flexShrink: 0 }} 
                              />
                            ) : (
                              <EmojiIcon icon={editSelectedSection.icon || '📍'} size={18} />
                            )}
                            <span style={{ color: 'var(--text-primary)', fontWeight: '600' }}>{editSelectedSection.name}</span>
                          </>
                        ) : (
                          <span style={{ color: 'var(--text-tertiary)' }}>
                            {!editStorageId ? '먼저 수납처를 선택해 주세요' : '세부위치를 선택하세요'}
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
                          {editAvailableSections.length === 0 ? (
                            <div style={{ padding: '12px', fontSize: '13px', color: 'var(--text-tertiary)', textAlign: 'center' }}>
                              이 수납처에 등록된 세부위치가 없습니다.
                            </div>
                          ) : (
                            editAvailableSections.map(se => {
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
                                    <img 
                                      src={se.image_url} 
                                      alt={se.name} 
                                      style={{ width: '18px', height: '18px', borderRadius: '4px', objectFit: 'contain', background: '#f8f9fa', flexShrink: 0 }} 
                                    />
                                  ) : (
                                    <EmojiIcon icon={se.icon || '📍'} size={18} />
                                  )}
                                  <span style={{ fontWeight: isSelected ? '700' : '500', color: isSelected ? 'var(--toss-blue)' : 'var(--text-primary)' }}>
                                    {se.name}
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
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                  <span style={{ fontSize: '12px', color: 'var(--text-tertiary)', fontWeight: '600' }}>보관 위치</span>
                  {onNavigateTab && (
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic('basicMedium');
                        setIsDetailOpen(false);
                        const sec = sections.find(s => s.id === currentItem.section_id);
                        const st = sec ? storages.find(s => s.id === sec.storage_id) : null;
                        onNavigateTab('explore', {
                          spaceId: st?.space_id,
                          storageId: st?.id,
                          sectionId: sec?.id
                        });
                      }}
                      style={{
                        border: 'none',
                        background: 'var(--toss-blue-light)',
                        padding: '3px 8px',
                        borderRadius: '6px',
                        fontSize: '12px',
                        fontWeight: '700',
                        color: 'var(--toss-blue)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '2px',
                        cursor: 'pointer',
                        transition: 'opacity var(--transition-fast)'
                      }}
                    >
                      위치 바로가기
                      <ChevronRight size={13} />
                    </button>
                  )}
                </div>
                <div 
                  onClick={() => {
                    if (onNavigateTab && currentItem) {
                      triggerHaptic('basicMedium');
                      setIsDetailOpen(false);
                      const sec = sections.find(s => s.id === currentItem.section_id);
                      const st = sec ? storages.find(s => s.id === sec.storage_id) : null;
                      onNavigateTab('explore', {
                        spaceId: st?.space_id,
                        storageId: st?.id,
                        sectionId: sec?.id
                      });
                    }
                  }}
                  style={{ 
                    fontSize: '14.5px', 
                    fontWeight: '700', 
                    color: 'var(--text-primary)', 
                    display: 'flex', 
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    cursor: onNavigateTab ? 'pointer' : 'default'
                  }}
                >
                  {getItemPath(currentItem.section_id)}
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
export default SearchTab;
