import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useData } from '../contexts/DataContext';
import { useAuth } from '../contexts/AuthContext';
import { Search, Tag, X, ChevronRight, ChevronLeft, ChevronDown, Archive, Clock, Calendar, Camera, Trash2, Check, Plus, AlertCircle, List, LayoutGrid, ArrowRightLeft } from 'lucide-react';
import type { Item } from '../types';
import BottomSheet from './BottomSheet';
import EmojiIcon from './EmojiIcon';
import { getExpirationBadgeInfo } from '../utils/expiration';
import { generateHapticFeedback } from '@apps-in-toss/web-framework';
import { DEFAULT_SPACE_ICONS } from '../utils/iconLoader';
import { ImagePickerBottomSheet } from './ImagePickerBottomSheet';
import InlineDeleteConfirmBar from './InlineDeleteConfirmBar';
import EditLocationPicker from './EditLocationPicker';
import ExpirationDateField from './ExpirationDateField';
import TagEditorField from './TagEditorField';
import CheckOutStatusBar from './CheckOutStatusBar';
import PinToggleButton from './PinToggleButton';
import QuickMoveItemSheet from './QuickMoveItemSheet';
import { showToast, showCustomConfirm } from '../utils/toast';
import { ENABLE_FAMILY_SYNC } from '../version';
import { MIN_ITEMS_FOR_ADS, triggerSearchViewAd } from '../services/ads';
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
  const { user, activeGroup, isOwner: authIsOwner, canEditItems, activeGroupMembers } = useAuth();
  const isOwner = Boolean(authIsOwner || (activeGroup && user && (activeGroup.owner_id === user.id || activeGroupMembers?.some(m => m.user_id === user.id && m.role === 'owner'))));
  
  // 파일 입력 Ref 선언 ( label 터치 오류 차단용 )
  const editFileInputRef = useRef<HTMLInputElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const listTopRef = useRef<HTMLDivElement>(null);

  const scrollListToTopIfNeeded = () => {
    const el = listTopRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.top < 100) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const [query, setQuery] = useState('');
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [results, setResults] = useState<Item[]>([]);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [selectedFilterSpaceId, setSelectedFilterSpaceId] = useState<string | null>(null);
  const [searchViewMode, setSearchViewMode] = useState<'list' | 'grid'>(() => {
    try {
      return localStorage.getItem('wii_search_view_mode') === 'grid' ? 'grid' : 'list';
    } catch {
      return 'list';
    }
  });

  const PAGE_SIZE = 20;
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const loadMoreSentinelRef = useRef<HTMLDivElement>(null);

  // 검색어 변경 시 공간 필터 및 표시 개수 초기화
  useEffect(() => {
    setSelectedFilterSpaceId(null);
    setVisibleCount(PAGE_SIZE);
  }, [query]);

  // 공간 필터 변경 시 표시 개수 초기화
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [selectedFilterSpaceId]);

  // 검색어 하이라이트 헬퍼
  const highlightText = (text: string, keyword: string): React.ReactNode => {
    const clean = keyword.trim();
    if (!clean || !text) return text;
    try {
      const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const parts = text.split(new RegExp(`(${escaped})`, 'gi'));
      if (parts.length <= 1) return text;
      return parts.map((part, idx) =>
        part.toLowerCase() === clean.toLowerCase() ? (
          <mark
            key={idx}
            style={{
              background: 'rgba(49, 130, 246, 0.14)',
              color: 'var(--toss-blue)',
              fontWeight: '700',
              borderRadius: '3px',
              padding: '0 1px',
            }}
          >
            {part}
          </mark>
        ) : (
          part
        )
      );
    } catch {
      return text;
    }
  };

  // 물건이 속한 1단계 공간 정보 조회
  const getItemSpace = (sectionId: string) => {
    const sec = sections.find(s => s.id === sectionId);
    if (!sec) return null;
    const st = storages.find(s => s.id === sec.storage_id);
    if (!st) return null;
    return spaces.find(sp => sp.id === st.space_id) || null;
  };

  const isSearching = query.trim().length > 0;
  const baseList = isSearching ? results : items;

  // 현재 목록(검색 결과 또는 전체 물건) 내 공간별 집계 (2개 이상 공간에 걸쳐 있을 때 필터 칩 제공)
  const resultSpaces = useMemo(() => {
    const map = new Map<string, { id: string; name: string; icon: string; count: number }>();
    baseList.forEach(item => {
      const sp = getItemSpace(item.section_id);
      if (!sp) return;
      const existing = map.get(sp.id);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(sp.id, { id: sp.id, name: sp.name, icon: sp.icon, count: 1 });
      }
    });
    return Array.from(map.values()).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'ko'));
  }, [baseList, sections, storages, spaces]);

  // 공간 필터링이 적용된 최종 목록
  const displayedResults = useMemo(() => {
    if (!selectedFilterSpaceId) return baseList;
    return baseList.filter(item => getItemSpace(item.section_id)?.id === selectedFilterSpaceId);
  }, [baseList, selectedFilterSpaceId, sections, storages, spaces]);

  // 무한 스크롤용 슬라이스 목록 (초기 20개, 스크롤 시 20개씩 추가)
  const visibleItems = useMemo(() => {
    return displayedResults.slice(0, visibleCount);
  }, [displayedResults, visibleCount]);

  const hasMoreItems = visibleCount < displayedResults.length;

  useEffect(() => {
    if (!hasMoreItems) return;
    const el = loadMoreSentinelRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount(prev => Math.min(prev + PAGE_SIZE, displayedResults.length));
        }
      },
      { rootMargin: '200px 0px' }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMoreItems, displayedResults.length]);
  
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
  const [isQuickMoveOpen, setIsQuickMoveOpen] = useState(false);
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
    setIsSearchFocused(false);
    searchInputRef.current?.blur();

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
    if (items.length >= MIN_ITEMS_FOR_ADS) {
      setTimeout(() => {
        triggerSearchViewAd(items.length).catch(err => console.warn('Failed to play search ad:', err));
      }, 200);
    }
  };

  // 토스 네이티브 뒤로가기(backEvent) 연동
  useEffect(() => {
    if (!registerBackHandler) return;

    const hasBackAction = !!viewItemId || isEditing || isSearchFocused || isSearching;
    if (hasBackAction) {
      const unregister = registerBackHandler(() => {
        if (isEditing) {
          return handleBackFromEdit();
        }
        if (viewItemId) {
          handleCloseDetailModal();
          return true; // handled
        }
        if (isSearchFocused || isSearching) {
          setQuery('');
          setIsSearchFocused(false);
          searchInputRef.current?.blur();
          return true;
        }
        return false;
      });
      return unregister;
    }
  }, [registerBackHandler, viewItemId, isEditing, hasUnsavedChanges, items.length, isSearchFocused, isSearching]);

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

  return (
    <div className="page-transition">
      
      {/* 탭 헤더 타이틀 */}
      <h2 className="h2-title" style={{ fontSize: '19px', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '7px', marginBottom: '10px' }}>
        <Search size={19} color="var(--toss-blue)" />
        <span>검색</span>
      </h2>

      {/* 상단 고정(Sticky) 검색 입력 필드 + 공간 필터 칩 */}
      <div 
        style={{ 
          position: 'sticky', 
          top: '-16px', 
          margin: '-10px -20px 12px -20px', 
          padding: '8px 20px 10px 20px', 
          background: 'var(--bg-app)', 
          zIndex: 20,
          borderBottom: '1px solid var(--border-subtle)',
          boxShadow: '0 2px 8px rgba(0, 0, 0, 0.02)',
          display: 'flex',
          flexDirection: 'column',
          gap: '8px'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <div style={{ position: 'relative', display: 'flex', alignItems: 'center', flex: 1, minWidth: 0 }}>
            <input
              ref={searchInputRef}
              type="text"
              className="input-text"
              style={{ paddingLeft: '42px', paddingRight: query ? '38px' : '14px', minHeight: '44px', height: '44px', fontSize: '15px' }}
              placeholder="이름, 초성(ㅇㅍ), 태그 검색"
              value={query}
              onFocus={() => setIsSearchFocused(true)}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSearchSubmit(query)}
            />
            <Search size={18} color="var(--text-tertiary)" style={{ position: 'absolute', left: '14px', pointerEvents: 'none' }} />
            
            {query && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('tickWeak');
                  setQuery('');
                  setIsSearchFocused(true);
                  searchInputRef.current?.focus();
                }}
                aria-label="검색어 지우기"
                style={{ position: 'absolute', right: '10px', border: 'none', background: 'none', cursor: 'pointer', display: 'flex', padding: '4px' }}
              >
                <X size={17} color="var(--text-tertiary)" />
              </button>
            )}
          </div>

          {(isSearchFocused || isSearching) && (
            <button
              type="button"
              onClick={() => {
                triggerHaptic('tickWeak');
                setQuery('');
                setIsSearchFocused(false);
                searchInputRef.current?.blur();
              }}
              style={{
                border: 'none',
                background: 'none',
                color: 'var(--text-secondary)',
                fontSize: '14px',
                fontWeight: '600',
                cursor: 'pointer',
                padding: '6px 4px',
                flexShrink: 0,
                whiteSpace: 'nowrap'
              }}
            >
              취소
            </button>
          )}
        </div>

        {/* 공간별 빠른 필터 칩 (목록 표시 중 & 2개 이상 공간 분포 시 상단 고정) */}
        {(isSearching || (!isSearchFocused && items.length > 0)) && resultSpaces.length >= 2 && (
          <div
            className="no-scrollbar"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              overflowX: 'auto',
              whiteSpace: 'nowrap',
              paddingBottom: '1px',
              WebkitOverflowScrolling: 'touch'
            }}
          >
            <button
              type="button"
              onClick={() => {
                triggerHaptic('tickWeak');
                setSelectedFilterSpaceId(null);
                scrollListToTopIfNeeded();
              }}
              style={{
                padding: '5px 11px',
                borderRadius: '16px',
                border: '1px solid',
                borderColor: selectedFilterSpaceId === null ? 'var(--toss-blue)' : 'var(--border-medium)',
                background: selectedFilterSpaceId === null ? 'var(--toss-blue)' : '#fff',
                color: selectedFilterSpaceId === null ? '#fff' : 'var(--text-secondary)',
                fontSize: '12.5px',
                fontWeight: '700',
                cursor: 'pointer',
                flexShrink: 0
              }}
            >
              전체 {baseList.length}
            </button>
            {resultSpaces.map(sp => {
              const isActive = selectedFilterSpaceId === sp.id;
              return (
                <button
                  key={sp.id}
                  type="button"
                  onClick={() => {
                    triggerHaptic('tickWeak');
                    setSelectedFilterSpaceId(prev => (prev === sp.id ? null : sp.id));
                    scrollListToTopIfNeeded();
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
                    flexShrink: 0,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px'
                  }}
                >
                  <EmojiIcon icon={sp.icon} size={13} />
                  <span>{sp.name}</span>
                  <span style={{ opacity: 0.7, fontSize: '11.5px' }}>{sp.count}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* 검색창 포커스 시에만 표시: 최근 검색어 & 자주 찾는 태그 */}
      {!isSearching && isSearchFocused && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', paddingTop: '4px' }}>
          {/* 최근 검색어 (가로 스크롤 캡슐 칩) */}
          {recentSearches.length > 0 && (
            <div>
              <div className="form-label" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                <span style={{ fontSize: '14px', fontWeight: '700' }}>최근 검색어</span>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('tickWeak');
                    setRecentSearches([]);
                    localStorage.removeItem('wii_recent_searches');
                  }}
                  style={{ border: 'none', background: 'none', color: 'var(--text-tertiary)', fontSize: '12.5px', fontWeight: '600', cursor: 'pointer', padding: '2px 4px' }}
                >
                  전체 삭제
                </button>
              </div>
              <div
                className="no-scrollbar"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '7px',
                  overflowX: 'auto',
                  whiteSpace: 'nowrap',
                  paddingBottom: '2px',
                  WebkitOverflowScrolling: 'touch'
                }}
              >
                {recentSearches.map(term => (
                  <div
                    key={term}
                    onClick={() => {
                      triggerHaptic('tickWeak');
                      handleSearchSubmit(term);
                    }}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '6px 10px 6px 12px',
                      borderRadius: '18px',
                      background: '#fff',
                      border: '1px solid var(--border-medium)',
                      color: 'var(--text-primary)',
                      fontSize: '13.5px',
                      fontWeight: '600',
                      cursor: 'pointer',
                      flexShrink: 0
                    }}
                  >
                    <Clock size={13} color="var(--text-tertiary)" />
                    <span>{term}</span>
                    <button
                      type="button"
                      onClick={(e) => handleClearRecentSearch(term, e)}
                      aria-label={`${term} 삭제`}
                      style={{ border: 'none', background: 'none', cursor: 'pointer', padding: '2px', display: 'flex', color: 'var(--text-tertiary)' }}
                    >
                      <X size={13} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 자주 찾는 태그 (#태그 깔끔 칩) */}
          {popularTags.length > 0 && (
            <div>
              <label className="form-label" style={{ fontSize: '14px', fontWeight: '700', marginBottom: '10px' }}>자주 찾는 태그</label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '7px' }}>
                {popularTags.map(tag => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => {
                      triggerHaptic('tickWeak');
                      handleSearchSubmit(tag);
                    }}
                    style={{
                      border: '1px solid rgba(49, 130, 246, 0.2)',
                      background: 'var(--toss-blue-light)',
                      padding: '6px 12px',
                      borderRadius: '16px',
                      fontSize: '13px',
                      fontWeight: '600',
                      color: 'var(--toss-blue)',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '2px',
                      transition: 'opacity var(--transition-fast)'
                    }}
                  >
                    <span>#{tag}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {recentSearches.length === 0 && popularTags.length === 0 && (
            <div style={{ textAlign: 'center', padding: '48px 16px', color: 'var(--text-tertiary)', fontSize: '13.5px', lineHeight: 1.5 }}>
              물건 이름, 초성(예: ㅇㅍ), 태그로<br />빠르게 찾아보세요.
            </div>
          )}
        </div>
      )}

      {/* 등록된 물건이 하나도 없을 때 (초기 비포커스 상태) */}
      {!isSearching && !isSearchFocused && items.length === 0 && (
        <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--text-tertiary)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
          <Archive size={34} strokeWidth={1.5} />
          <span style={{ fontSize: '14px' }}>아직 등록된 물건이 없어요.</span>
        </div>
      )}

      {/* 물건 목록 (검색 결과 또는 초기 전체 물건 자동 무한 스크롤) */}
      {(isSearching || (!isSearchFocused && items.length > 0)) && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {/* 결과/전체 개수 + 리스트/2열 사진 보기 전환 */}
          <div ref={listTopRef} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '2px', scrollMarginTop: '115px' }}>
            <div style={{ fontSize: '14px', color: 'var(--text-secondary)', fontWeight: '700' }}>
              {isSearching ? '검색 결과 ' : '전체 물건 '}
              <strong style={{ color: 'var(--toss-blue)' }}>{displayedResults.length}</strong>개
              {selectedFilterSpaceId && (
                <span style={{ color: 'var(--text-tertiary)', fontWeight: '500', fontSize: '13px' }}> / 전체 {baseList.length}</span>
              )}
            </div>
            {baseList.length >= 2 && (
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  background: 'var(--bg-subtle)',
                  border: '1px solid var(--border-medium)',
                  borderRadius: '9px',
                  padding: '2px',
                  height: '32px',
                  boxSizing: 'border-box',
                  flexShrink: 0
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('tickWeak');
                    setSearchViewMode('list');
                    try { localStorage.setItem('wii_search_view_mode', 'list'); } catch {}
                  }}
                  aria-label="리스트 보기"
                  title="리스트 보기"
                  style={{
                    width: '28px',
                    height: '26px',
                    borderRadius: '6px',
                    border: 'none',
                    background: searchViewMode === 'list' ? '#fff' : 'transparent',
                    color: searchViewMode === 'list' ? 'var(--toss-blue)' : 'var(--text-tertiary)',
                    boxShadow: searchViewMode === 'list' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    padding: 0
                  }}
                >
                  <List size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('tickWeak');
                    setSearchViewMode('grid');
                    try { localStorage.setItem('wii_search_view_mode', 'grid'); } catch {}
                  }}
                  aria-label="2열 사진 보기"
                  title="2열 사진 보기"
                  style={{
                    width: '28px',
                    height: '26px',
                    borderRadius: '6px',
                    border: 'none',
                    background: searchViewMode === 'grid' ? '#fff' : 'transparent',
                    color: searchViewMode === 'grid' ? 'var(--toss-blue)' : 'var(--text-tertiary)',
                    boxShadow: searchViewMode === 'grid' ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    padding: 0
                  }}
                >
                  <LayoutGrid size={15} />
                </button>
              </div>
            )}
          </div>

          {displayedResults.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--text-tertiary)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px' }}>
              <Archive size={36} strokeWidth={1.5} />
              <span>일치하는 물건을 찾지 못했습니다.<br />초성이나 태그를 다시 확인해 보세요.</span>
            </div>
          ) : searchViewMode === 'grid' ? (
            /* 2열 사진 보기 (Grid View) */
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '8px' }}>
              {visibleItems.map(item => (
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
                  onClick={() => {
                    if (isSearching) handleSearchSubmit(query);
                    setViewItemId(item.id);
                    setIsDetailOpen(true);
                  }}
                >
                  <div style={{ position: 'relative', width: '100%', height: '112px', borderRadius: '8px', overflow: 'hidden', background: '#f8f9fa', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    {item.image_url ? (
                      <img src={item.image_url} alt={item.name} loading="lazy" decoding="async" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                    ) : (
                      <div style={{ width: '100%', height: '100%', background: 'var(--toss-blue-light)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '34px' }}>
                        📦
                      </div>
                    )}
                    {item.quantity > 1 && (
                      <span style={{ position: 'absolute', top: '6px', right: '6px', fontSize: '11px', fontWeight: '700', color: '#fff', background: 'rgba(0, 0, 0, 0.62)', padding: '2px 6px', borderRadius: '8px' }}>
                        x{item.quantity}
                      </span>
                    )}
                    {item.is_private && (
                      <span style={{ position: 'absolute', top: '6px', left: '6px', fontSize: '10.5px', fontWeight: '700', color: 'var(--toss-blue)', background: 'rgba(255, 255, 255, 0.92)', padding: '2px 5px', borderRadius: '6px' }}>
                        🔒
                      </span>
                    )}
                    {item.is_checked_out && (
                      <span style={{ position: 'absolute', bottom: '6px', left: '6px', fontSize: '10px', fontWeight: '700', color: '#c2410c', background: 'rgba(255, 237, 213, 0.95)', border: '1px solid #fed7aa', padding: '2px 6px', borderRadius: '6px' }}>
                        📤 꺼냄
                      </span>
                    )}
                  </div>
                  <div style={{ minWidth: 0, padding: '0 2px' }}>
                    <h4 style={{ fontSize: '14px', fontWeight: '600', margin: 0, textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap', color: 'var(--text-primary)' }}>
                      {isSearching ? highlightText(item.name, query) : item.name}
                    </h4>
                    <p style={{ fontSize: '11.5px', color: 'var(--text-tertiary)', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap', margin: '3px 0 0 0' }}>
                      {getItemPath(item.section_id)}
                    </p>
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
            /* 컴팩트 리스트 보기 (위치 탐색과 통일 + 검색어 하이라이트) */
            <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
              {visibleItems.map(item => (
                <div
                  key={item.id}
                  className="toss-card toss-card-interactive"
                  style={{ margin: 0, padding: '9px 12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}
                  onClick={() => {
                    if (isSearching) handleSearchSubmit(query);
                    setViewItemId(item.id);
                    setIsDetailOpen(true);
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: 1 }}>
                    {item.image_url ? (
                      <img src={item.image_url} alt={item.name} loading="lazy" decoding="async" style={{ width: '44px', height: '44px', borderRadius: '8px', objectFit: 'contain', background: '#f8f9fa', flexShrink: 0 }} />
                    ) : (
                      <div style={{ width: '44px', height: '44px', borderRadius: '8px', background: 'var(--toss-blue-light)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '22px', flexShrink: 0 }}>
                        📦
                      </div>
                    )}
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
                        <h4 style={{ fontSize: '15.5px', fontWeight: '600', margin: 0, textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>
                          {isSearching ? highlightText(item.name, query) : item.name}
                        </h4>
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
                        <p style={{ 
                          fontSize: '12.5px', 
                          color: 'var(--text-secondary)', 
                          textOverflow: 'ellipsis', 
                          overflow: 'hidden', 
                          whiteSpace: 'nowrap',
                          margin: '2px 0 0 0'
                        }}>
                          {isSearching ? highlightText(item.description, query) : item.description}
                        </p>
                      )}
                      <p style={{ fontSize: '12.5px', color: 'var(--text-tertiary)', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap', margin: '2px 0 0 0' }}>
                        {getItemPath(item.section_id)}
                      </p>
                    </div>
                  </div>
                  <ChevronRight size={16} color="var(--text-tertiary)" style={{ flexShrink: 0 }} />
                </div>
              ))}
            </div>
          )}

          {/* 자동 무한 스크롤 감지 영역 */}
          {hasMoreItems && (
            <div
              ref={loadMoreSentinelRef}
              style={{
                padding: '14px 0 6px 0',
                textAlign: 'center',
                fontSize: '12px',
                color: 'var(--text-tertiary)',
                fontWeight: '500'
              }}
            >
              스크롤하여 더 보기 ({visibleItems.length} / {displayedResults.length})
            </div>
          )}
        </div>
      )}

      {/* 물건 상세 바텀시트 */}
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
              <PinToggleButton item={currentItem} />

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
      <QuickMoveItemSheet
        item={isQuickMoveOpen ? currentItem || null : null}
        onClose={() => setIsQuickMoveOpen(false)}
      />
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
