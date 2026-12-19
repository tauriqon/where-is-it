import React, { useState, useRef, useEffect } from 'react';
import { useData } from '../contexts/DataContext';
import { ChevronDown, ChevronUp, ChevronRight, Check, Plus, X, Camera, Loader2, Sparkles, AlertCircle } from 'lucide-react';
import EmojiIcon from './EmojiIcon';
import { ImagePickerBottomSheet } from './ImagePickerBottomSheet';
import { DEFAULT_SPACE_ICONS } from '../utils/iconLoader';
import { compressImage } from '../utils/imageCompressor';
import { recognizeStorageName, isAiVisionConfigured } from '../services/aiVision';
import { showToast } from '../utils/toast';
import { generateHapticFeedback } from '@apps-in-toss/web-framework';

const triggerHaptic = (type: 'tickWeak' | 'tap' | 'basicMedium' | 'success' | 'error' = 'tickWeak') => {
  try {
    generateHapticFeedback({ type });
  } catch {
    // 일반 브라우저 대응용 예외 처리
  }
};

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

interface EditLocationPickerProps {
  spaceId: string;
  storageId: string;
  sectionId: string;
  onChangeSpaceId: (id: string) => void;
  onChangeStorageId: (id: string) => void;
  onChangeSectionId: (id: string) => void;
  isExpanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
  initialAddingType?: 'space' | 'storage' | 'section' | null;
  alwaysExpanded?: boolean;
  maxLevel?: 'space' | 'storage' | 'section';
}

export const EditLocationPicker: React.FC<EditLocationPickerProps> = ({
  spaceId,
  storageId,
  sectionId,
  onChangeSpaceId,
  onChangeStorageId,
  onChangeSectionId,
  isExpanded,
  onExpandedChange,
  initialAddingType = null,
  alwaysExpanded = false,
  maxLevel = 'section',
}) => {
  const { spaces, storages, sections, createSpace, createStorage, createSection, uploadImage } = useData();

  const [openDropdown, setOpenDropdown] = useState<'space' | 'storage' | 'section' | null>(null);
  const [addingType, setAddingType] = useState<'space' | 'storage' | 'section' | null>(initialAddingType);
  const [isCreating, setIsCreating] = useState(false);

  // 새 공간 추가 상태
  const [newSpaceName, setNewSpaceName] = useState('');
  const [newSpaceIcon, setNewSpaceIcon] = useState<string>(() => DEFAULT_SPACE_ICONS[0] || '🏠');
  const [showSpaceIconPicker, setShowSpaceIconPicker] = useState(false);
  const [isSpacePresetsOpen, setIsSpacePresetsOpen] = useState(false);

  // 새 수납처 추가 상태
  const [newStorageName, setNewStorageName] = useState('');
  const [newStorageIcon, setNewStorageIcon] = useState('📦');
  const newStorageNameRef = useRef(newStorageName);
  useEffect(() => {
    newStorageNameRef.current = newStorageName;
  }, [newStorageName]);
  const [newStorageImageFile, setNewStorageImageFile] = useState<File | null>(null);
  const [newStorageImagePreview, setNewStorageImagePreview] = useState<string | null>(null);
  const [isAnalyzingStorage, setIsAnalyzingStorage] = useState(false);
  const [isStoragePresetsOpen, setIsStoragePresetsOpen] = useState(false);

  // 새 세부위치 추가 상태
  const [newSectionName, setNewSectionName] = useState('');
  const [newSectionImageFile, setNewSectionImageFile] = useState<File | null>(null);
  const [newSectionImagePreview, setNewSectionImagePreview] = useState<string | null>(null);
  const [isSectionPresetsOpen, setIsSectionPresetsOpen] = useState(false);

  // 사진 선택 바텀시트 타겟
  const [imagePickerTarget, setImagePickerTarget] = useState<'storage' | 'section' | null>(null);
  const activeDropdownRef = useRef<HTMLDivElement>(null);
  const expandedBoxRef = useRef<HTMLDivElement>(null);
  const prevExpandedRef = useRef(isExpanded);

  // ⌄ 눌러서 위치 선택기 펼칠 때 3단계 전체가 화면 안에 보이도록 자동 스크롤
  useEffect(() => {
    const wasExpanded = prevExpandedRef.current;
    prevExpandedRef.current = isExpanded;
    if (!wasExpanded && isExpanded) {
      const rafId = requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          expandedBoxRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
      });
      return () => cancelAnimationFrame(rafId);
    }
  }, [isExpanded]);

  // 드롭다운 오픈 시 고정 푸터 위로 목록 전체가 보이도록 자동 스크롤
  useEffect(() => {
    if (!openDropdown) return;
    const rafId = requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        activeDropdownRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    });
    return () => cancelAnimationFrame(rafId);
  }, [openDropdown]);

  const selectedSpace = spaces.find(s => s.id === spaceId);
  const sameNameSpaceIds = selectedSpace
    ? spaces
        .filter(s => (s.name || '').trim().toLowerCase() === (selectedSpace.name || '').trim().toLowerCase())
        .map(s => s.id)
    : spaceId
      ? [spaceId]
      : [];
  const availableStorages = storages.filter(st => sameNameSpaceIds.includes(st.space_id));
  const selectedStorage = availableStorages.find(st => st.id === storageId);
  const availableSections = sections.filter(se => se.storage_id === storageId);
  const selectedSection = availableSections.find(se => se.id === sectionId);
  const isAddingAny = addingType !== null;

  const resetAddForms = () => {
    setAddingType(null);
    setNewSpaceName('');
    setNewSpaceIcon(DEFAULT_SPACE_ICONS[0] || '🏠');
    setShowSpaceIconPicker(false);
    setIsSpacePresetsOpen(false);
    setNewStorageName('');
    setNewStorageIcon('📦');
    setNewStorageImageFile(null);
    setNewStorageImagePreview(null);
    setIsAnalyzingStorage(false);
    setIsStoragePresetsOpen(false);
    setNewSectionName('');
    setNewSectionImageFile(null);
    setNewSectionImagePreview(null);
    setIsSectionPresetsOpen(false);
  };

  useEffect(() => {
    if (!isExpanded) {
      setOpenDropdown(null);
      resetAddForms();
    }
  }, [isExpanded]);

  const handleImageSelected = async (file: File) => {
    const target = imagePickerTarget;
    let optimized = file;
    if (file.size > 250 * 1024) {
      try {
        optimized = await compressImage(file, 1024, 1024, 0.8);
      } catch {
        // ignore compression failure
      }
    }
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result as string;
      if (target === 'storage') {
        setNewStorageImageFile(optimized);
        setNewStorageImagePreview(result);
      } else if (target === 'section') {
        setNewSectionImageFile(optimized);
        setNewSectionImagePreview(result);
      }
    };
    reader.readAsDataURL(optimized);

    // 2단계 수납처 사진 첨부 시 이름이 비어 있으면 AI로 수납처 이름 자동 인식
    if (target === 'storage' && !newStorageNameRef.current.trim() && isAiVisionConfigured()) {
      setIsAnalyzingStorage(true);
      try {
        const aiResult = await recognizeStorageName(optimized);
        if (aiResult?.name && !newStorageNameRef.current.trim()) {
          setNewStorageName(aiResult.name);
          triggerHaptic('success');
        }
      } catch (err) {
        console.warn('[EditLocationPicker] Storage AI recognition failed:', err);
      } finally {
        setIsAnalyzingStorage(false);
      }
    }
  };

  const handleCreateSpace = async () => {
    if (!newSpaceName.trim()) return;
    try {
      setIsCreating(true);
      const created = await createSpace(newSpaceName.trim(), newSpaceIcon);
      triggerHaptic('success');
      showToast(`"${newSpaceName.trim()}" 공간이 추가되었어요`, 2000, 'success');
      onChangeSpaceId(created.id);
      onChangeStorageId('');
      onChangeSectionId('');
      resetAddForms();
    } catch (err: any) {
      alert(err.message || '공간 추가 실패');
    } finally {
      setIsCreating(false);
    }
  };

  const handleCreateStorage = async () => {
    if (!newStorageName.trim() || !spaceId) return;
    try {
      setIsCreating(true);
      let imageUrl: string | undefined = undefined;
      if (newStorageImageFile) {
        imageUrl = await uploadImage(newStorageImageFile);
      }
      const created = await createStorage(spaceId, newStorageName.trim(), newStorageIcon, imageUrl);
      triggerHaptic('success');
      showToast(`"${newStorageName.trim()}" 수납처가 추가되었어요`, 2000, 'success');
      onChangeStorageId(created.id);
      onChangeSectionId('');
      resetAddForms();
    } catch (err: any) {
      alert(err.message || '수납처 추가 실패');
    } finally {
      setIsCreating(false);
    }
  };

  const handleCreateSection = async () => {
    if (!newSectionName.trim() || !storageId) return;
    try {
      setIsCreating(true);
      let imageUrl: string | undefined = undefined;
      if (newSectionImageFile) {
        imageUrl = await uploadImage(newSectionImageFile);
      }
      const created = await createSection(storageId, newSectionName.trim(), undefined, imageUrl);
      triggerHaptic('success');
      showToast(`"${newSectionName.trim()}" 세부 위치가 추가되었어요`, 2000, 'success');
      onChangeSectionId(created.id);
      resetAddForms();
      if (!alwaysExpanded) {
        onExpandedChange(false);
      }
    } catch (err: any) {
      alert(err.message || '세부 위치 추가 실패');
    } finally {
      setIsCreating(false);
    }
  };

  // 3단계 모두 선택된 상태이고 접힘 상태이면 1줄 요약 카드 표시
  if (!alwaysExpanded && selectedSpace && selectedStorage && selectedSection && !isExpanded) {
    return (
      <div
        onClick={() => {
          triggerHaptic('tickWeak');
          onExpandedChange(true);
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
            aria-label="보관 위치 펼치기"
            onClick={(e) => {
              e.stopPropagation();
              triggerHaptic('tickWeak');
              onExpandedChange(true);
            }}
            style={{
              border: 'none',
              background: 'none',
              color: 'var(--text-tertiary)',
              padding: '2px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer'
            }}
          >
            <ChevronDown size={18} />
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
    );
  }

  return (
    <>
      <div
        ref={expandedBoxRef}
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
          padding: '14px',
          background: 'var(--bg-subtle)',
          borderRadius: '12px',
          border: '1px solid var(--border-medium)',
          scrollMarginTop: '14px',
          scrollMarginBottom: '20px'
        }}
      >
        <div
          onClick={() => {
            if (!alwaysExpanded && !isAddingAny && selectedSpace && selectedStorage && selectedSection) {
              triggerHaptic('tickWeak');
              onExpandedChange(false);
            }
          }}
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            cursor: !alwaysExpanded && !isAddingAny && selectedSpace && selectedStorage && selectedSection ? 'pointer' : 'default'
          }}
        >
          <span style={{ fontSize: '14.5px', fontWeight: 'bold', color: 'var(--text-primary)' }}>📍 보관 위치</span>
          {!alwaysExpanded && !isAddingAny && selectedSpace && selectedStorage && selectedSection && (
            <button
              type="button"
              aria-label="보관 위치 접기"
              onClick={(e) => {
                e.stopPropagation();
                triggerHaptic('tickWeak');
                onExpandedChange(false);
              }}
              style={{
                border: 'none',
                background: 'none',
                color: 'var(--text-tertiary)',
                padding: '2px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer'
              }}
            >
              <ChevronUp size={18} />
            </button>
          )}
        </div>

        {/* 1단계: 공간 */}
        <div>
          <label className="form-label" style={{ fontSize: '13.5px', marginBottom: '6px' }}>1단계: 공간 *</label>
          <div style={{ position: 'relative' }}>
            <div
              onClick={() => {
                if (isAddingAny) return;
                setOpenDropdown(prev => (prev === 'space' ? null : 'space'));
              }}
              style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                width: '100%', minHeight: '42px', padding: '0 12px',
                background: isAddingAny ? 'var(--bg-subtle)' : '#fff',
                border: openDropdown === 'space' ? '1.5px solid var(--toss-blue)' : '1px solid var(--border-medium)',
                borderRadius: 'var(--radius-sm)', cursor: isAddingAny ? 'not-allowed' : 'pointer',
                opacity: isAddingAny ? 0.55 : 1, fontSize: '14px',
                boxShadow: openDropdown === 'space' ? '0 0 0 3px rgba(49, 130, 246, 0.15)' : 'none',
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
              <ChevronDown size={18} color="var(--text-tertiary)" style={{ transform: openDropdown === 'space' ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s ease' }} />
            </div>

            {openDropdown === 'space' && (
              <div
                ref={activeDropdownRef}
                style={{
                  marginTop: '6px',
                  scrollMarginBottom: '20px',
                  background: '#fff',
                  border: '1px solid var(--border-medium)',
                  borderRadius: '10px',
                  boxShadow: '0 4px 14px rgba(0,0,0,0.06)',
                  maxHeight: '210px',
                  overflowY: 'auto',
                  WebkitOverflowScrolling: 'touch'
                }}
              >
                {spaces.length === 0 ? (
                  <div style={{ padding: '12px', fontSize: '13px', color: 'var(--text-tertiary)', textAlign: 'center' }}>등록된 공간이 없습니다.</div>
                ) : (
                  spaces.map(s => {
                    const isSelected = spaceId === s.id;
                    return (
                      <div
                        key={s.id}
                        onClick={() => {
                          onChangeSpaceId(s.id);
                          onChangeStorageId('');
                          onChangeSectionId('');
                          setOpenDropdown(null);
                          if (addingType === 'space') resetAddForms();
                        }}
                        style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 12px', cursor: 'pointer', fontSize: '14px', background: isSelected ? 'var(--toss-blue-light)' : '#fff', borderBottom: '1px solid var(--border-subtle)' }}
                      >
                        <EmojiIcon icon={s.icon} size={18} />
                        <span style={{ fontWeight: isSelected ? '700' : '500', color: isSelected ? 'var(--toss-blue)' : 'var(--text-primary)' }}>{s.name}</span>
                        {isSelected && <Check size={16} color="var(--toss-blue)" style={{ marginLeft: 'auto' }} />}
                      </div>
                    );
                  })
                )}
                <div
                  onClick={() => {
                    triggerHaptic('tickWeak');
                    setOpenDropdown(null);
                    resetAddForms();
                    setAddingType('space');
                  }}
                  style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', padding: '11px', cursor: 'pointer', fontSize: '13.5px', fontWeight: '700', color: 'var(--toss-blue)', background: '#f8faff', borderTop: '1px solid var(--border-subtle)' }}
                >
                  <Plus size={15} /> 새 공간 추가하기
                </div>
              </div>
            )}
          </div>

          {/* 1단계 새 공간 인라인 추가 카드 */}
          {addingType === 'space' && (
            <div style={{ marginTop: '8px', padding: '12px', background: '#fff', borderRadius: '10px', border: '1.5px solid rgba(49, 130, 246, 0.35)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '13px', fontWeight: '700', color: 'var(--toss-blue)' }}>새 공간 추가</span>
                <button type="button" onClick={resetAddForms} style={{ border: 'none', background: 'none', cursor: 'pointer', padding: '2px', display: 'flex' }}>
                  <X size={15} color="var(--text-tertiary)" />
                </button>
              </div>
              <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                <button
                  type="button"
                  onClick={() => setShowSpaceIconPicker(prev => !prev)}
                  style={{ display: 'flex', alignItems: 'center', gap: '2px', height: '40px', padding: '0 8px', background: 'var(--bg-subtle)', border: showSpaceIconPicker ? '1.5px solid var(--toss-blue)' : '1px solid var(--border-medium)', borderRadius: '8px', cursor: 'pointer', flexShrink: 0 }}
                  title="아이콘 선택"
                >
                  <EmojiIcon icon={newSpaceIcon} size={20} />
                  <ChevronDown size={12} color="var(--text-tertiary)" />
                </button>
                <input
                  type="text"
                  className="input-text"
                  style={{ flex: 1, minWidth: 0, minHeight: '40px', height: '40px', fontSize: '14px', padding: '0 12px', background: '#fff' }}
                  placeholder="예: 드레스룸, 베란다, 서재"
                  value={newSpaceName}
                  onChange={(e) => setNewSpaceName(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleCreateSpace(); } }}
                  autoFocus
                />
              </div>
              {showSpaceIconPicker && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: '6px', maxHeight: '120px', overflowY: 'auto', padding: '6px', background: 'var(--bg-subtle)', borderRadius: '8px' }}>
                  {DEFAULT_SPACE_ICONS.map(ic => (
                    <button
                      key={ic}
                      type="button"
                      onClick={() => { setNewSpaceIcon(ic); setShowSpaceIconPicker(false); }}
                      style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '34px', borderRadius: '8px', border: newSpaceIcon === ic ? '2px solid var(--toss-blue)' : '1px solid var(--border-medium)', background: newSpaceIcon === ic ? 'var(--toss-blue-light)' : '#fff', cursor: 'pointer', padding: 0 }}
                    >
                      <EmojiIcon icon={ic} size={20} />
                    </button>
                  ))}
                </div>
              )}
              {/* 추천 공간 토글 */}
              <div>
                <button
                  type="button"
                  onClick={() => { triggerHaptic('tickWeak'); setIsSpacePresetsOpen(prev => !prev); }}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '4px 10px', borderRadius: '14px', border: '1px solid var(--border-medium)', background: isSpacePresetsOpen ? 'var(--toss-blue-light)' : 'var(--bg-subtle)', color: isSpacePresetsOpen ? 'var(--toss-blue)' : 'var(--text-secondary)', fontSize: '12px', fontWeight: '600', cursor: 'pointer' }}
                >
                  <span>추천 공간</span>
                  <ChevronDown size={13} style={{ transform: isSpacePresetsOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s ease' }} />
                </button>
                {isSpacePresetsOpen && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', marginTop: '7px' }}>
                    {SPACE_QUICK_PRESETS.filter(p => !spaces.some(s => s.name === p.name)).map(preset => {
                      const active = newSpaceName === preset.name;
                      return (
                        <button
                          key={preset.name}
                          type="button"
                          onClick={() => { triggerHaptic('tickWeak'); setNewSpaceName(preset.name); setNewSpaceIcon(preset.icon); }}
                          style={{ padding: '5px 9px', borderRadius: '16px', border: '1px solid', borderColor: active ? 'var(--toss-blue)' : 'var(--border-medium)', background: active ? 'var(--toss-blue-light)' : '#fff', color: active ? 'var(--toss-blue)' : 'var(--text-secondary)', fontSize: '12.5px', fontWeight: active ? '700' : '600', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                        >
                          <span>{preset.icon}</span>
                          <span>{preset.name}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
              <div style={{ display: 'flex', gap: '6px' }}>
                <button type="button" onClick={handleCreateSpace} disabled={isCreating || !newSpaceName.trim()} className="btn-primary" style={{ flex: 2, minHeight: '38px', height: '38px', fontSize: '13.5px', fontWeight: '700', padding: 0 }}>
                  {isCreating ? '추가 중...' : '공간 추가'}
                </button>
                <button type="button" onClick={resetAddForms} className="btn-secondary" style={{ flex: 1, minHeight: '38px', height: '38px', fontSize: '13.5px', padding: 0 }}>
                  취소
                </button>
              </div>
            </div>
          )}
        </div>

        {/* 2단계: 수납처 */}
        {maxLevel !== 'space' && (
        <div>
          <label className="form-label" style={{ fontSize: '13.5px', marginBottom: '6px' }}>2단계: 수납처 *</label>
          <div style={{ position: 'relative' }}>
            <div
              onClick={() => {
                if (!spaceId || isAddingAny) return;
                setOpenDropdown(prev => (prev === 'storage' ? null : 'storage'));
              }}
              style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                width: '100%', minHeight: '42px', padding: '0 12px',
                background: spaceId && !isAddingAny ? '#fff' : 'var(--bg-subtle)',
                border: openDropdown === 'storage' ? '1.5px solid var(--toss-blue)' : '1px solid var(--border-medium)',
                borderRadius: 'var(--radius-sm)', cursor: spaceId && !isAddingAny ? 'pointer' : 'not-allowed',
                opacity: spaceId && !isAddingAny ? 1 : 0.55, fontSize: '14px',
                boxShadow: openDropdown === 'storage' ? '0 0 0 3px rgba(49, 130, 246, 0.15)' : 'none',
                transition: 'all 0.15s ease'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                {selectedStorage ? (
                  <>
                    {selectedStorage.image_url ? (
                      <img src={selectedStorage.image_url} alt={selectedStorage.name} style={{ width: '20px', height: '20px', borderRadius: '4px', objectFit: 'contain', background: '#f8f9fa', flexShrink: 0 }} />
                    ) : (
                      <EmojiIcon icon={selectedStorage.icon || '📦'} size={18} />
                    )}
                    <span style={{ color: 'var(--text-primary)', fontWeight: '600' }}>{selectedStorage.name}</span>
                  </>
                ) : (
                  <span style={{ color: 'var(--text-tertiary)' }}>{!spaceId ? '먼저 공간을 선택해 주세요' : '수납처를 선택하세요'}</span>
                )}
              </div>
              <ChevronDown size={18} color="var(--text-tertiary)" style={{ transform: openDropdown === 'storage' ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s ease' }} />
            </div>

            {openDropdown === 'storage' && spaceId && (
              <div
                ref={activeDropdownRef}
                style={{
                  marginTop: '6px',
                  scrollMarginBottom: '20px',
                  background: '#fff',
                  border: '1px solid var(--border-medium)',
                  borderRadius: '10px',
                  boxShadow: '0 4px 14px rgba(0,0,0,0.06)',
                  maxHeight: '210px',
                  overflowY: 'auto',
                  WebkitOverflowScrolling: 'touch'
                }}
              >
                {availableStorages.length === 0 ? (
                  <div style={{ padding: '12px', fontSize: '13px', color: 'var(--text-tertiary)', textAlign: 'center' }}>이 공간에 등록된 수납처가 없습니다.</div>
                ) : (
                  availableStorages.map(st => {
                    const isSelected = storageId === st.id;
                    return (
                      <div
                        key={st.id}
                        onClick={() => {
                          onChangeStorageId(st.id);
                          onChangeSectionId('');
                          setOpenDropdown(null);
                          if (addingType === 'storage') resetAddForms();
                        }}
                        style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 12px', cursor: 'pointer', fontSize: '14px', background: isSelected ? 'var(--toss-blue-light)' : '#fff', borderBottom: '1px solid var(--border-subtle)' }}
                      >
                        {st.image_url ? (
                          <img src={st.image_url} alt={st.name} style={{ width: '20px', height: '20px', borderRadius: '4px', objectFit: 'contain', background: '#f8f9fa', flexShrink: 0 }} />
                        ) : (
                          <EmojiIcon icon={st.icon || '📦'} size={18} />
                        )}
                        <span style={{ fontWeight: isSelected ? '700' : '500', color: isSelected ? 'var(--toss-blue)' : 'var(--text-primary)' }}>{st.name}</span>
                        {isSelected && <Check size={16} color="var(--toss-blue)" style={{ marginLeft: 'auto' }} />}
                      </div>
                    );
                  })
                )}
                <div
                  onClick={() => {
                    triggerHaptic('tickWeak');
                    setOpenDropdown(null);
                    resetAddForms();
                    setAddingType('storage');
                  }}
                  style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', padding: '11px', cursor: 'pointer', fontSize: '13.5px', fontWeight: '700', color: 'var(--toss-blue)', background: '#f8faff', borderTop: '1px solid var(--border-subtle)' }}
                >
                  <Plus size={15} /> 새 수납처 추가하기
                </div>
              </div>
            )}
          </div>

          {/* 2단계 새 수납처 인라인 추가 카드 */}
          {addingType === 'storage' && (
            <div style={{ marginTop: '8px', padding: '12px', background: '#fff', borderRadius: '10px', border: '1.5px solid rgba(49, 130, 246, 0.35)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '13px', fontWeight: '700', color: 'var(--toss-blue)' }}>
                  새 수납처 추가{selectedSpace ? ` · ${selectedSpace.name}` : ''}
                </span>
                <button type="button" onClick={resetAddForms} style={{ border: 'none', background: 'none', cursor: 'pointer', padding: '2px', display: 'flex' }}>
                  <X size={15} color="var(--text-tertiary)" />
                </button>
              </div>
              <div style={{ position: 'relative' }}>
                <input
                  type="text"
                  className="input-text"
                  style={{ width: '100%', minHeight: '40px', height: '40px', fontSize: '14px', padding: isAnalyzingStorage ? '0 36px 0 12px' : '0 12px', background: '#fff' }}
                  placeholder={isAnalyzingStorage ? '🤖 AI가 수납처 이름을 분석하고 있어요...' : '예: 서랍장, 옷장, 리빙박스'}
                  value={newStorageName}
                  onChange={(e) => setNewStorageName(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleCreateStorage(); } }}
                  autoFocus
                />
                {isAnalyzingStorage && (
                  <div style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', display: 'flex' }}>
                    <Loader2 size={16} className="animate-spin" color="var(--toss-blue)" />
                  </div>
                )}
              </div>
              {/* 추천 수납처 토글 */}
              <div>
                <button
                  type="button"
                  onClick={() => { triggerHaptic('tickWeak'); setIsStoragePresetsOpen(prev => !prev); }}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '4px 10px', borderRadius: '14px', border: '1px solid var(--border-medium)', background: isStoragePresetsOpen ? 'var(--toss-blue-light)' : 'var(--bg-subtle)', color: isStoragePresetsOpen ? 'var(--toss-blue)' : 'var(--text-secondary)', fontSize: '12px', fontWeight: '600', cursor: 'pointer' }}
                >
                  <span>추천 수납처</span>
                  <ChevronDown size={13} style={{ transform: isStoragePresetsOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s ease' }} />
                </button>
                {isStoragePresetsOpen && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', marginTop: '7px' }}>
                    {STORAGE_QUICK_PRESETS.map(preset => {
                      const active = newStorageName === preset.name;
                      return (
                        <button
                          key={preset.name}
                          type="button"
                          onClick={() => { triggerHaptic('tickWeak'); setNewStorageName(preset.name); setNewStorageIcon(preset.icon); }}
                          style={{ padding: '5px 9px', borderRadius: '16px', border: '1px solid', borderColor: active ? 'var(--toss-blue)' : 'var(--border-medium)', background: active ? 'var(--toss-blue-light)' : '#fff', color: active ? 'var(--toss-blue)' : 'var(--text-secondary)', fontSize: '12.5px', fontWeight: active ? '700' : '600', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                        >
                          <span>{preset.icon}</span>
                          <span>{preset.name}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
              {/* 수납처 사진 첨부 (AI 자동 이름 입력 지원) */}
              {newStorageImagePreview ? (
                <div style={{ position: 'relative', width: '100%', height: '84px', borderRadius: '8px', overflow: 'hidden', background: '#f8f9fa', border: '1px solid var(--border-medium)' }}>
                  <img src={newStorageImagePreview} alt="preview" onClick={() => setImagePickerTarget('storage')} style={{ width: '100%', height: '100%', objectFit: 'contain', cursor: 'pointer' }} />
                  <button type="button" onClick={() => { setNewStorageImageFile(null); setNewStorageImagePreview(null); }} style={{ position: 'absolute', top: '6px', right: '6px', background: 'rgba(0,0,0,0.6)', border: 'none', borderRadius: '50%', width: '24px', height: '24px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                    <X size={12} color="#fff" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setImagePickerTarget('storage')}
                  style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', padding: '9px', borderRadius: '8px', border: '1.5px dashed var(--border-medium)', background: 'var(--bg-subtle)', color: 'var(--text-secondary)', fontSize: '12px', fontWeight: '600', cursor: 'pointer' }}
                >
                  <Camera size={14} color="var(--text-tertiary)" />
                  <span>사진 첨부 (선택)</span>
                  <span style={{ color: 'var(--toss-blue)', display: 'inline-flex', alignItems: 'center', gap: '2px', fontWeight: '600' }}>
                    <Sparkles size={11} /> AI 이름 자동 입력
                  </span>
                </button>
              )}
              <div style={{ display: 'flex', gap: '6px' }}>
                <button type="button" onClick={handleCreateStorage} disabled={isCreating || !newStorageName.trim()} className="btn-primary" style={{ flex: 2, minHeight: '38px', height: '38px', fontSize: '13.5px', fontWeight: '700', padding: 0 }}>
                  {isCreating ? '추가 중...' : '수납처 추가'}
                </button>
                <button type="button" onClick={resetAddForms} className="btn-secondary" style={{ flex: 1, minHeight: '38px', height: '38px', fontSize: '13.5px', padding: 0 }}>
                  취소
                </button>
              </div>
            </div>
          )}
        </div>
        )}

        {/* 3단계: 세부위치 */}
        {maxLevel === 'section' && (
        <div>
          <label className="form-label" style={{ fontSize: '13.5px', marginBottom: '6px' }}>3단계: 세부 위치 *</label>
          <div style={{ position: 'relative' }}>
            <div
              onClick={() => {
                if (!storageId || isAddingAny) return;
                setOpenDropdown(prev => (prev === 'section' ? null : 'section'));
              }}
              style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                width: '100%', minHeight: '42px', padding: '0 12px',
                background: storageId && !isAddingAny ? '#fff' : 'var(--bg-subtle)',
                border: openDropdown === 'section' ? '1.5px solid var(--toss-blue)' : '1px solid var(--border-medium)',
                borderRadius: 'var(--radius-sm)', cursor: storageId && !isAddingAny ? 'pointer' : 'not-allowed',
                opacity: storageId && !isAddingAny ? 1 : 0.55, fontSize: '14px',
                boxShadow: openDropdown === 'section' ? '0 0 0 3px rgba(49, 130, 246, 0.15)' : 'none',
                transition: 'all 0.15s ease'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                {selectedSection ? (
                  <>
                    {selectedSection.image_url ? (
                      <img src={selectedSection.image_url} alt={selectedSection.name} style={{ width: '20px', height: '20px', borderRadius: '4px', objectFit: 'contain', background: '#f8f9fa', flexShrink: 0 }} />
                    ) : (
                      <EmojiIcon icon={selectedSection.icon || '📍'} size={18} />
                    )}
                    <span style={{ color: 'var(--text-primary)', fontWeight: '600' }}>{selectedSection.name}</span>
                  </>
                ) : (
                  <span style={{ color: 'var(--text-tertiary)' }}>{!storageId ? '먼저 수납처를 선택해 주세요' : '세부위치를 선택하세요'}</span>
                )}
              </div>
              <ChevronDown size={18} color="var(--text-tertiary)" style={{ transform: openDropdown === 'section' ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s ease' }} />
            </div>

            {openDropdown === 'section' && storageId && (
              <div
                ref={activeDropdownRef}
                style={{
                  marginTop: '6px',
                  scrollMarginBottom: '20px',
                  background: '#fff',
                  border: '1px solid var(--border-medium)',
                  borderRadius: '10px',
                  boxShadow: '0 4px 14px rgba(0,0,0,0.06)',
                  maxHeight: '210px',
                  overflowY: 'auto',
                  WebkitOverflowScrolling: 'touch'
                }}
              >
                {availableSections.length === 0 ? (
                  <div style={{ padding: '12px', fontSize: '13px', color: 'var(--text-tertiary)', textAlign: 'center' }}>이 수납처에 등록된 세부위치가 없습니다.</div>
                ) : (
                  availableSections.map(se => {
                    const isSelected = sectionId === se.id;
                    return (
                      <div
                        key={se.id}
                        onClick={() => {
                          onChangeSectionId(se.id);
                          setOpenDropdown(null);
                          if (addingType === 'section') resetAddForms();
                          if (!alwaysExpanded) {
                            onExpandedChange(false);
                          }
                        }}
                        style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 12px', cursor: 'pointer', fontSize: '14px', background: isSelected ? 'var(--toss-blue-light)' : '#fff', borderBottom: '1px solid var(--border-subtle)' }}
                      >
                        {se.image_url ? (
                          <img src={se.image_url} alt={se.name} style={{ width: '20px', height: '20px', borderRadius: '4px', objectFit: 'contain', background: '#f8f9fa', flexShrink: 0 }} />
                        ) : (
                          <EmojiIcon icon={se.icon || '📍'} size={18} />
                        )}
                        <span style={{ fontWeight: isSelected ? '700' : '500', color: isSelected ? 'var(--toss-blue)' : 'var(--text-primary)' }}>{se.name}</span>
                        {isSelected && <Check size={16} color="var(--toss-blue)" style={{ marginLeft: 'auto' }} />}
                      </div>
                    );
                  })
                )}
                <div
                  onClick={() => {
                    triggerHaptic('tickWeak');
                    setOpenDropdown(null);
                    resetAddForms();
                    setAddingType('section');
                  }}
                  style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', padding: '11px', cursor: 'pointer', fontSize: '13.5px', fontWeight: '700', color: 'var(--toss-blue)', background: '#f8faff', borderTop: '1px solid var(--border-subtle)' }}
                >
                  <Plus size={15} /> 새 세부위치 추가하기
                </div>
              </div>
            )}
          </div>

          {/* 3단계 새 세부위치 인라인 추가 카드 */}
          {addingType === 'section' && (
            <div style={{ marginTop: '8px', padding: '12px', background: '#fff', borderRadius: '10px', border: '1.5px solid rgba(49, 130, 246, 0.35)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '13px', fontWeight: '700', color: 'var(--toss-blue)' }}>
                  새 세부위치 추가{selectedStorage ? ` · ${selectedStorage.name}` : ''}
                </span>
                <button type="button" onClick={resetAddForms} style={{ border: 'none', background: 'none', cursor: 'pointer', padding: '2px', display: 'flex' }}>
                  <X size={15} color="var(--text-tertiary)" />
                </button>
              </div>
              <input
                type="text"
                className="input-text"
                style={{ width: '100%', minHeight: '40px', height: '40px', fontSize: '14px', padding: '0 12px', background: '#fff' }}
                placeholder="예: 1단, 위 서랍, 왼쪽 칸"
                value={newSectionName}
                onChange={(e) => setNewSectionName(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleCreateSection(); } }}
                autoFocus
              />
              {/* 추천 세부 위치 토글 */}
              <div>
                <button
                  type="button"
                  onClick={() => { triggerHaptic('tickWeak'); setIsSectionPresetsOpen(prev => !prev); }}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '4px 10px', borderRadius: '14px', border: '1px solid var(--border-medium)', background: isSectionPresetsOpen ? 'var(--toss-blue-light)' : 'var(--bg-subtle)', color: isSectionPresetsOpen ? 'var(--toss-blue)' : 'var(--text-secondary)', fontSize: '12px', fontWeight: '600', cursor: 'pointer' }}
                >
                  <span>추천 세부 위치</span>
                  <ChevronDown size={13} style={{ transform: isSectionPresetsOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s ease' }} />
                </button>
                {isSectionPresetsOpen && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', marginTop: '7px' }}>
                    {SECTION_QUICK_PRESETS.map(preset => {
                      const active = newSectionName === preset;
                      return (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => { triggerHaptic('tickWeak'); setNewSectionName(preset); }}
                          style={{ padding: '5px 9px', borderRadius: '16px', border: '1px solid', borderColor: active ? 'var(--toss-blue)' : 'var(--border-medium)', background: active ? 'var(--toss-blue-light)' : '#fff', color: active ? 'var(--toss-blue)' : 'var(--text-secondary)', fontSize: '12.5px', fontWeight: active ? '700' : '600', cursor: 'pointer' }}
                        >
                          {preset}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
              {/* 세부위치 사진 첨부 */}
              {newSectionImagePreview ? (
                <div style={{ position: 'relative', width: '100%', height: '84px', borderRadius: '8px', overflow: 'hidden', background: '#f8f9fa', border: '1px solid var(--border-medium)' }}>
                  <img src={newSectionImagePreview} alt="preview" onClick={() => setImagePickerTarget('section')} style={{ width: '100%', height: '100%', objectFit: 'contain', cursor: 'pointer' }} />
                  <button type="button" onClick={() => { setNewSectionImageFile(null); setNewSectionImagePreview(null); }} style={{ position: 'absolute', top: '6px', right: '6px', background: 'rgba(0,0,0,0.6)', border: 'none', borderRadius: '50%', width: '24px', height: '24px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                    <X size={12} color="#fff" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setImagePickerTarget('section')}
                  style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', padding: '9px', borderRadius: '8px', border: '1.5px dashed var(--border-medium)', background: 'var(--bg-subtle)', color: 'var(--text-secondary)', fontSize: '12px', fontWeight: '600', cursor: 'pointer' }}
                >
                  <Camera size={14} color="var(--text-tertiary)" />
                  <span>세부위치 사진 첨부 (선택)</span>
                </button>
              )}
              <div style={{ display: 'flex', gap: '6px' }}>
                <button type="button" onClick={handleCreateSection} disabled={isCreating || !newSectionName.trim()} className="btn-primary" style={{ flex: 2, minHeight: '38px', height: '38px', fontSize: '13.5px', fontWeight: '700', padding: 0 }}>
                  {isCreating ? '추가 중...' : '세부위치 추가'}
                </button>
                <button type="button" onClick={resetAddForms} className="btn-secondary" style={{ flex: 1, minHeight: '38px', height: '38px', fontSize: '13.5px', padding: 0 }}>
                  취소
                </button>
              </div>
            </div>
          )}
        </div>
        )}

        {/* 미완료 안내 */}
        {((!spaceId) || (maxLevel !== 'space' && !storageId) || (maxLevel === 'section' && !sectionId)) && (
          <div style={{ padding: '9px 12px', background: '#fff9db', border: '1px solid #ffe066', borderRadius: '8px', fontSize: '12.5px', color: '#d9480f', display: 'flex', alignItems: 'center', gap: '7px', lineHeight: '1.4' }}>
            <AlertCircle size={15} style={{ flexShrink: 0 }} />
            <span>
              {!spaceId
                ? '1단계 공간을 선택하거나 드롭다운에서 새 공간을 추가해 주세요.'
                : !storageId
                  ? '2단계 수납처를 선택하거나 드롭다운에서 새 수납처를 추가해 주세요.'
                  : '3단계 세부위치를 선택하거나 드롭다운에서 새 세부위치를 추가해 주세요.'}
            </span>
          </div>
        )}
      </div>

      <ImagePickerBottomSheet
        isOpen={imagePickerTarget !== null}
        onClose={() => setImagePickerTarget(null)}
        onImageSelected={handleImageSelected}
        title={imagePickerTarget === 'storage' ? '수납처 사진 등록' : '세부위치 사진 등록'}
        subtitle={imagePickerTarget === 'storage' ? '사진을 등록하면 AI가 수납처 이름을 자동으로 채워줘요' : '카메라로 촬영하거나 사진 앨범에서 선택해 주세요'}
      />
    </>
  );
};

export default EditLocationPicker;
