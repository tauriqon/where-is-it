import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { dbService } from '../services/db';
import { useAuth } from './AuthContext';
import { supabase, isSupabaseConfigured } from '../supabase';
import type { Space, StorageUnit, Section, Item } from '../types';
import { MIN_ITEMS_FOR_ADS, preloadInterstitialAd, triggerSaveEditAd } from '../services/ads';
import { trackItemCreated } from '../services/analytics';
import { showUndoToast } from '../utils/toast';

interface DataContextType {
  spaces: Space[];
  storages: StorageUnit[];
  sections: Section[];
  items: Item[];
  trashedItems: Item[];
  loading: boolean;
  dbError: string | null;
  refreshData: (silent?: boolean) => Promise<void>;
  
  createSpace: (name: string, icon: string) => Promise<Space>;
  updateSpace: (id: string, updates: Partial<Omit<Space, 'id' | 'user_id' | 'created_at'>>) => Promise<Space>;
  deleteSpace: (id: string, withUndo?: boolean) => Promise<void>;
  
  createStorage: (spaceId: string, name: string, icon: string, imageUrl?: string) => Promise<StorageUnit>;
  updateStorage: (id: string, updates: Partial<Omit<StorageUnit, 'id' | 'user_id' | 'created_at'>>) => Promise<StorageUnit>;
  deleteStorage: (id: string, withUndo?: boolean) => Promise<void>;
  
  createSection: (storageId: string, name: string, icon?: string, imageUrl?: string) => Promise<Section>;
  updateSection: (id: string, updates: Partial<Omit<Section, 'id' | 'user_id' | 'created_at'>>) => Promise<Section>;
  deleteSection: (id: string, withUndo?: boolean) => Promise<void>;
  deleteLocationWithGuard: (
    type: 'space' | 'storage' | 'section',
    id: string,
    mode: 'move' | 'trash' | 'empty',
    targetSectionId?: string
  ) => Promise<{ movedCount: number; trashedCount: number }>;
  moveItemsToSection: (itemIds: string[], targetSectionId: string) => Promise<number>;
  softDeleteItems: (itemIds: string[]) => Promise<number>;
  moveStorageToSpace: (storageId: string, targetSpaceId: string) => Promise<StorageUnit>;
  moveSectionToStorage: (sectionId: string, targetStorageId: string) => Promise<Section>;
  
  createItem: (
    sectionId: string,
    name: string,
    description?: string,
    imageUrl?: string,
    quantity?: number,
    tags?: string[],
    expirationDate?: string | null,
    isPrivate?: boolean
  ) => Promise<Item>;
  updateItem: (id: string, updates: Partial<Omit<Item, 'id' | 'user_id' | 'created_at' | 'updated_at'>>) => Promise<Item>;
  toggleItemCheckOut: (id: string, actorName?: string | null) => Promise<Item>;
  deleteItem: (id: string, withUndo?: boolean) => Promise<void>;
  restoreItem: (id: string) => Promise<{ item: Item; relocated: boolean }>;
  permanentlyDeleteItem: (id: string) => Promise<void>;
  emptyTrash: () => Promise<void>;
  uploadImage: (file: File) => Promise<string>;
  allTags: string[];
  pinnedItemIds: string[];
  isItemPinned: (itemId: string) => boolean;
  togglePinItem: (itemId: string) => boolean;
}

const DataContext = createContext<DataContextType | undefined>(undefined);

/**
 * 한국어 명사 뒤에 붙는 주격 조사(이/가)를 받침 유무에 따라 판별
 */
const getSubjectMarker = (name: string): string => {
  if (!name) return '이';
  const clean = name.trim();
  if (!clean) return '이';
  const lastChar = clean[clean.length - 1];
  const code = lastChar.charCodeAt(0);
  
  // 한글 음절 (가 ~ 힣): 종성(받침) 여부 확인
  if (code >= 0xac00 && code <= 0xd7a3) {
    return (code - 0xac00) % 28 > 0 ? '이' : '가';
  }
  
  // 숫자 받침 대응 (0, 1, 3, 6, 7, 8: 받침 있음 / 2, 4, 5, 9: 받침 없음)
  if (/[013678]/.test(lastChar)) return '이';
  if (/[2459]/.test(lastChar)) return '가';

  return '이';
};

export const DataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, activeGroup, isOwner: authIsOwner, loading: authLoading } = useAuth();
  const [spaces, setSpaces] = useState<Space[]>([]);
  const [storages, setStorages] = useState<StorageUnit[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [trashedItems, setTrashedItems] = useState<Item[]>([]);
  const [pinnedItemIds, setPinnedItemIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [dbError, setDbError] = useState<string | null>(null);

  // [Phase 3 Step 9] 보관소별 기기 로컬 핀(자주 찾는 물건) 로드
  useEffect(() => {
    if (!activeGroup?.id) {
      setPinnedItemIds([]);
      return;
    }
    try {
      const raw = localStorage.getItem(`wii_pinned_items_${activeGroup.id}`);
      const parsed = raw ? JSON.parse(raw) : [];
      setPinnedItemIds(Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : []);
    } catch {
      setPinnedItemIds([]);
    }
  }, [activeGroup?.id]);

  const isItemPinned = useCallback(
    (itemId: string) => pinnedItemIds.includes(itemId),
    [pinnedItemIds]
  );

  const togglePinItem = useCallback(
    (itemId: string): boolean => {
      let nextPinned = false;
      setPinnedItemIds((prev) => {
        const exists = prev.includes(itemId);
        nextPinned = !exists;
        const nextList = exists
          ? prev.filter((id) => id !== itemId)
          : [itemId, ...prev].slice(0, 20);
        if (activeGroup?.id) {
          try {
            localStorage.setItem(`wii_pinned_items_${activeGroup.id}`, JSON.stringify(nextList));
          } catch {
            // ignore storage quota errors
          }
        }
        return nextList;
      });
      return nextPinned;
    },
    [activeGroup?.id]
  );

  // [Phase 3 Step 9 보완] 삭제(휴지통 이동)된 물건의 핀 정보 제거 헬퍼
  const unpinItems = useCallback(
    (idsToRemove: string[]) => {
      if (idsToRemove.length === 0) return;
      const removeSet = new Set(idsToRemove);
      setPinnedItemIds((prev) => {
        const nextList = prev.filter((id) => !removeSet.has(id));
        if (nextList.length === prev.length) return prev;
        if (activeGroup?.id) {
          try {
            localStorage.setItem(`wii_pinned_items_${activeGroup.id}`, JSON.stringify(nextList));
          } catch {
            // ignore storage quota errors
          }
        }
        return nextList;
      });
    },
    [activeGroup?.id]
  );

  // [Phase 3 Step 9 보완] 다른 기기에서 삭제된 물건이 동기화되면 로컬 핀에서도 자동 정리(Prune)
  // 복원 시 예전 핀이 의도치 않게 다시 살아나는 현상 방지
  useEffect(() => {
    if (loading || dbError || !activeGroup?.id) return;
    const activeIds = new Set(items.map((it) => it.id));
    setPinnedItemIds((prev) => {
      const pruned = prev.filter((id) => activeIds.has(id));
      if (pruned.length === prev.length) return prev;
      try {
        localStorage.setItem(`wii_pinned_items_${activeGroup.id}`, JSON.stringify(pruned));
      } catch {
        // ignore storage quota errors
      }
      return pruned;
    });
  }, [items, loading, dbError, activeGroup?.id]);

  // 워크스페이스 내 전체 등록된 유니크 태그 목록 자동 추출 (자주 쓰는 빈도순 우선 정렬)
  const allTags = React.useMemo(() => {
    const counts = new Map<string, number>();
    items.forEach(it => {
      it.tags?.forEach(t => {
        const trimmed = t?.trim();
        if (trimmed) counts.set(trimmed, (counts.get(trimmed) || 0) + 1);
      });
    });
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ko'))
      .map(([tag]) => tag);
  }, [items]);

  const refreshData = useCallback(async (silent = false) => {
    if (!user || !activeGroup) {
      if (!silent) setLoading(false);
      return;
    }
    try {
      if (!silent) setLoading(true);
      setDbError(null);
      
      let [fetchedSpaces, fetchedStorages, fetchedSections, fetchedItems] = await Promise.all([
        dbService.spaces.list(activeGroup.id),
        dbService.storages.list(activeGroup.id),
        dbService.sections.list(activeGroup.id),
        dbService.items.listAll(activeGroup.id),
      ]);

      const isOwner = authIsOwner || user.id === activeGroup.owner_id;

      // 만약 내 개인 보관소(소유자)인데 공간이 0개라면 기본 6대 공간(거실, 주방 등) 자동 복구 시딩
      if (isOwner && fetchedSpaces.length === 0) {
        console.log('[DataContext] 소유 보관소의 공간이 0개입니다. 기본 필수 공간을 자동 복구 시딩합니다...');
        try {
          await dbService.groups.seedDefaultData(activeGroup.id, user.id);
          [fetchedSpaces, fetchedStorages, fetchedSections, fetchedItems] = await Promise.all([
            dbService.spaces.list(activeGroup.id),
            dbService.storages.list(activeGroup.id),
            dbService.sections.list(activeGroup.id),
            dbService.items.listAll(activeGroup.id),
          ]);
        } catch (seedErr) {
          console.warn('[DataContext] 기본 공간 자동 복구 실패:', seedErr);
        }
      }

      // 중복 공간(동일 이름의 공간이 2개 이상) 자동 감지 및 스마트 계층 통합 정리
      const spaceNamesSet = new Set<string>();
      let hasDuplicateSpaces = false;
      for (const sp of fetchedSpaces) {
        const key = (sp.name || '').trim().toLowerCase();
        if (key) {
          if (spaceNamesSet.has(key)) {
            hasDuplicateSpaces = true;
            break;
          }
          spaceNamesSet.add(key);
        }
      }

      if (hasDuplicateSpaces) {
        console.log('[DataContext] 중복 공간 감지됨. 무손실 계층 자동 통합(deduplicateVault)을 실행합니다...');
        await dbService.spaces.deduplicateVault(activeGroup.id);
        [fetchedSpaces, fetchedStorages, fetchedSections, fetchedItems] = await Promise.all([
          dbService.spaces.list(activeGroup.id),
          dbService.storages.list(activeGroup.id),
          dbService.sections.list(activeGroup.id),
          dbService.items.listAll(activeGroup.id),
        ]);
      }
      
      const visibleItems = isOwner ? fetchedItems : fetchedItems.filter(it => !it.is_private);
      const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
      const nowMs = Date.now();

      const activeItems: Item[] = [];
      const validTrashed: Item[] = [];
      let hasExpiredTrash = false;

      for (const it of visibleItems) {
        if (!it.deleted_at) {
          activeItems.push(it);
        } else {
          const deletedMs = new Date(it.deleted_at).getTime();
          if (!Number.isNaN(deletedMs) && nowMs - deletedMs >= THIRTY_DAYS_MS) {
            hasExpiredTrash = true;
          } else {
            validTrashed.push(it);
          }
        }
      }

      validTrashed.sort((a, b) => {
        const aTime = a.deleted_at ? new Date(a.deleted_at).getTime() : 0;
        const bTime = b.deleted_at ? new Date(b.deleted_at).getTime() : 0;
        return bTime - aTime;
      });

      if (hasExpiredTrash) {
        dbService.items.purgeExpired(activeGroup.id, 30).catch(err => {
          console.warn('[Trash] Background expired purge failed:', err);
        });
      }

      setSpaces(fetchedSpaces);
      setStorages(fetchedStorages);
      setSections(fetchedSections);
      setItems(activeItems);
      setTrashedItems(validTrashed);
    } catch (error: any) {
      console.error('Failed to load data:', error);
      setDbError(error.message || String(error));
    } finally {
      if (!silent) setLoading(false);
    }
  }, [user, activeGroup, authIsOwner]);

  useEffect(() => {
    if (!authLoading) {
      if (user && activeGroup) {
        refreshData();

        // Supabase 실시간 동기화 채널 설정
        if (isSupabaseConfigured && supabase) {
          console.log("Subscribing to Supabase Realtime changes silently...");
          
          const channel = supabase
            .channel('realtime-data-sync')
            .on(
              'postgres_changes',
              { event: '*', schema: 'public' }, // spaces, storages, sections, items 변경 전체 구독
              (payload) => {
                console.log('Realtime Postgres change detected:', payload);
                // 실시간 데이터 변경 감지 시 화면 깜빡임 없이 무소음 새로고침 수행
                refreshData(true);
              }
            )
            .subscribe((status) => {
              console.log(`Realtime subscription status: ${status}`);
            });
            
          return () => {
            console.log("Unsubscribing from Supabase Realtime...");
            if (supabase) {
              supabase.removeChannel(channel);
            }
          };
        }
      } else {
        setSpaces([]);
        setStorages([]);
        setSections([]);
        setItems([]);
        setTrashedItems([]);
        setLoading(false);
      }
    }
  }, [user, activeGroup, authLoading, refreshData]);

  // 보관 물건이 광고 노출 기준(10개) 이상이면 전면 광고를 백그라운드에서 미리 로드
  useEffect(() => {
    if (items.length >= MIN_ITEMS_FOR_ADS) {
      preloadInterstitialAd();
    }
  }, [items.length >= MIN_ITEMS_FOR_ADS]);

  // --- Spaces CRUD ---
  const createSpace = async (name: string, icon: string) => {
    if (!activeGroup) throw new Error('선택된 워크스페이스가 없습니다.');
    const trimmedName = name.trim();
    const isDuplicate = spaces.some(
      s => s.name.toLowerCase() === trimmedName.toLowerCase()
    );
    if (isDuplicate) {
      throw new Error(`이미 "${trimmedName}"(이)라는 이름의 공간이 존재합니다.`);
    }

    const newSpace = await dbService.spaces.create(activeGroup.id, trimmedName, icon);
    setSpaces(prev => [...prev, newSpace].sort((a, b) => a.name.localeCompare(b.name)));
    return newSpace;
  };

  const updateSpace = async (id: string, updates: Partial<Omit<Space, 'id' | 'user_id' | 'created_at'>>) => {
    if (updates.name) {
      const trimmedName = updates.name.trim();
      const isDuplicate = spaces.some(
        s => s.id !== id && s.name.toLowerCase() === trimmedName.toLowerCase()
      );
      if (isDuplicate) {
        throw new Error(`이미 "${trimmedName}"(이)라는 이름의 공간이 존재합니다.`);
      }
    }
    const updated = await dbService.spaces.update(id, updates);
    setSpaces(prev => prev.map(s => s.id === id ? updated : s).sort((a, b) => a.name.localeCompare(b.name)));
    return updated;
  };

  const deleteSpace = async (id: string, withUndo: boolean = true) => {
    const targetSpace = spaces.find(s => s.id === id);
    if (!targetSpace || !withUndo) {
      await dbService.spaces.delete(id);
      setSpaces(prev => prev.filter(s => s.id !== id));
      setStorages(prev => prev.filter(st => st.space_id !== id));
      const storageIds = storages.filter(st => st.space_id === id).map(st => st.id);
      setSections(prev => prev.filter(se => !storageIds.includes(se.storage_id)));
      const sectionIds = sections.filter(se => storageIds.includes(se.storage_id)).map(se => se.id);
      setItems(prev => prev.filter(it => !sectionIds.includes(it.section_id)));
      return;
    }

    const childStorages = storages.filter(st => st.space_id === id);
    const childStorageIds = childStorages.map(st => st.id);
    const childSections = sections.filter(se => childStorageIds.includes(se.storage_id));
    const childSectionIds = childSections.map(se => se.id);
    const childItems = items.filter(it => childSectionIds.includes(it.section_id));

    // UI 즉각 제거
    setSpaces(prev => prev.filter(s => s.id !== id));
    setStorages(prev => prev.filter(st => st.space_id !== id));
    setSections(prev => prev.filter(se => !childStorageIds.includes(se.storage_id)));
    setItems(prev => prev.filter(it => !childSectionIds.includes(it.section_id)));

    showUndoToast({
      message: `"${targetSpace.name}" 공간이 삭제되었습니다.`,
      duration: 5000,
      onUndo: () => {
        setSpaces(prev => [...prev, targetSpace].sort((a, b) => a.name.localeCompare(b.name)));
        setStorages(prev => [...prev, ...childStorages].sort((a, b) => a.name.localeCompare(b.name)));
        setSections(prev => [...prev, ...childSections].sort((a, b) => a.name.localeCompare(b.name)));
        setItems(prev => [...prev, ...childItems].sort((a, b) => a.name.localeCompare(b.name)));
      },
      onCommit: async () => {
        await dbService.spaces.delete(id);
      }
    });
  };

  // --- Storages CRUD ---
  const createStorage = async (spaceId: string, name: string, icon: string, imageUrl?: string) => {
    if (!activeGroup) throw new Error('선택된 워크스페이스가 없습니다.');
    const trimmedName = name.trim();
    const isDuplicate = storages.some(
      st => st.space_id === spaceId && st.name.toLowerCase() === trimmedName.toLowerCase()
    );
    if (isDuplicate) {
      throw new Error(`이 공간 안에 이미 "${trimmedName}"(이)라는 이름의 수납처가 존재합니다.`);
    }

    const newStorage = await dbService.storages.create(activeGroup.id, spaceId, trimmedName, icon, imageUrl);
    setStorages(prev => [...prev, newStorage].sort((a, b) => a.name.localeCompare(b.name)));
    return newStorage;
  };

  const updateStorage = async (id: string, updates: Partial<Omit<StorageUnit, 'id' | 'user_id' | 'created_at'>>) => {
    if (updates.name) {
      const trimmedName = updates.name.trim();
      const currentStorage = storages.find(st => st.id === id);
      const spaceId = currentStorage?.space_id;
      if (spaceId) {
        const isDuplicate = storages.some(
          st => st.id !== id && st.space_id === spaceId && st.name.toLowerCase() === trimmedName.toLowerCase()
        );
        if (isDuplicate) {
          throw new Error(`이 공간 안에 이미 "${trimmedName}"(이)라는 이름의 수납처가 존재합니다.`);
        }
      }
    }
    const updated = await dbService.storages.update(id, updates);
    setStorages(prev => prev.map(st => st.id === id ? updated : st).sort((a, b) => a.name.localeCompare(b.name)));
    return updated;
  };

  const deleteStorage = async (id: string, withUndo: boolean = true) => {
    const targetStorage = storages.find(st => st.id === id);
    if (!targetStorage || !withUndo) {
      await dbService.storages.delete(id);
      setStorages(prev => prev.filter(st => st.id !== id));
      setSections(prev => prev.filter(se => se.storage_id !== id));
      const sectionIds = sections.filter(se => se.storage_id === id).map(se => se.id);
      setItems(prev => prev.filter(it => !sectionIds.includes(it.section_id)));
      return;
    }

    const childSections = sections.filter(se => se.storage_id === id);
    const childSectionIds = childSections.map(se => se.id);
    const childItems = items.filter(it => childSectionIds.includes(it.section_id));

    setStorages(prev => prev.filter(st => st.id !== id));
    setSections(prev => prev.filter(se => se.storage_id !== id));
    setItems(prev => prev.filter(it => !childSectionIds.includes(it.section_id)));

    showUndoToast({
      message: `"${targetStorage.name}" 수납처가 삭제되었습니다.`,
      duration: 5000,
      onUndo: () => {
        setStorages(prev => [...prev, targetStorage].sort((a, b) => a.name.localeCompare(b.name)));
        setSections(prev => [...prev, ...childSections].sort((a, b) => a.name.localeCompare(b.name)));
        setItems(prev => [...prev, ...childItems].sort((a, b) => a.name.localeCompare(b.name)));
      },
      onCommit: async () => {
        await dbService.storages.delete(id);
      }
    });
  };

  // --- Sections CRUD ---
  const createSection = async (storageId: string, name: string, icon?: string, imageUrl?: string) => {
    if (!activeGroup) throw new Error('선택된 워크스페이스가 없습니다.');
    const trimmedName = name.trim();
    const isDuplicate = sections.some(
      se => se.storage_id === storageId && se.name.toLowerCase() === trimmedName.toLowerCase()
    );
    if (isDuplicate) {
      throw new Error(`이 수납처 안에 이미 "${trimmedName}"(이)라는 이름의 세부 위치가 존재합니다.`);
    }

    const newSection = await dbService.sections.create(activeGroup.id, storageId, trimmedName, icon, imageUrl);
    setSections(prev => [...prev, newSection].sort((a, b) => a.name.localeCompare(b.name)));
    return newSection;
  };

  const updateSection = async (id: string, updates: Partial<Omit<Section, 'id' | 'user_id' | 'created_at'>>) => {
    if (updates.name) {
      const trimmedName = updates.name.trim();
      const currentSection = sections.find(se => se.id === id);
      const storageId = currentSection?.storage_id;
      if (storageId) {
        const isDuplicate = sections.some(
          se => se.id !== id && se.storage_id === storageId && se.name.toLowerCase() === trimmedName.toLowerCase()
        );
        if (isDuplicate) {
          throw new Error(`이 수납처 안에 이미 "${trimmedName}"(이)라는 이름의 세부 위치가 존재합니다.`);
        }
      }
    }
    const updated = await dbService.sections.update(id, updates);
    setSections(prev => prev.map(se => se.id === id ? updated : se).sort((a, b) => a.name.localeCompare(b.name)));
    return updated;
  };

  const deleteSection = async (id: string, withUndo: boolean = true) => {
    const targetSection = sections.find(se => se.id === id);
    if (!targetSection || !withUndo) {
      await dbService.sections.delete(id);
      setSections(prev => prev.filter(se => se.id !== id));
      setItems(prev => prev.filter(it => it.section_id !== id));
      return;
    }

    const childItems = items.filter(it => it.section_id === id);

    setSections(prev => prev.filter(se => se.id !== id));
    setItems(prev => prev.filter(it => it.section_id !== id));

    showUndoToast({
      message: `"${targetSection.name}" 세부 위치가 삭제되었습니다.`,
      duration: 5000,
      onUndo: () => {
        setSections(prev => [...prev, targetSection].sort((a, b) => a.name.localeCompare(b.name)));
        setItems(prev => [...prev, ...childItems].sort((a, b) => a.name.localeCompare(b.name)));
      },
      onCommit: async () => {
        await dbService.sections.delete(id);
      }
    });
  };

  // [Phase 3 Step 7 & 8 공용] 선택한 물건들을 목표 세부위치로 일괄 이동
  const moveItemsToSection = async (itemIds: string[], targetSectionId: string): Promise<number> => {
    if (!activeGroup) throw new Error('선택된 워크스페이스가 없습니다.');
    if (!targetSectionId) throw new Error('이동할 위치를 선택해 주세요.');
    if (itemIds.length === 0) return 0;

    let movedCount = 0;
    for (const itemId of itemIds) {
      await dbService.items.update(itemId, { section_id: targetSectionId });
      movedCount += 1;
    }
    await refreshData(true);
    return movedCount;
  };

  // [Phase 3 Step 8 UX 정리] 선택한 물건들을 30일 휴지통으로 일괄 이동 (Soft Delete)
  const softDeleteItems = async (itemIds: string[]): Promise<number> => {
    if (!activeGroup) throw new Error('선택된 워크스페이스가 없습니다.');
    if (itemIds.length === 0) return 0;

    let trashedCount = 0;
    for (const itemId of itemIds) {
      await dbService.items.softDelete(itemId);
      trashedCount += 1;
    }
    unpinItems(itemIds);
    await refreshData(true);
    return trashedCount;
  };

  // [Phase 3 Step 8] 수납처를 다른 공간으로 통째 이동 (하위 세부위치 및 물건 그대로 유지)
  const moveStorageToSpace = async (storageId: string, targetSpaceId: string): Promise<StorageUnit> => {
    const targetStorage = storages.find(st => st.id === storageId);
    if (!targetStorage) throw new Error('이동할 수납처를 찾을 수 없습니다.');
    if (targetStorage.space_id === targetSpaceId) {
      throw new Error('이미 해당 공간에 있는 수납처입니다.');
    }
    const isDuplicate = storages.some(
      st =>
        st.id !== storageId &&
        st.space_id === targetSpaceId &&
        st.name.trim().toLowerCase() === targetStorage.name.trim().toLowerCase()
    );
    if (isDuplicate) {
      throw new Error(`이동할 공간에 이미 "${targetStorage.name}" 이름의 수납처가 있어요. 이름을 바꾼 뒤 이동해 주세요.`);
    }

    const updated = await dbService.storages.update(storageId, { space_id: targetSpaceId });
    setStorages(prev => prev.map(st => st.id === storageId ? updated : st).sort((a, b) => a.name.localeCompare(b.name)));
    return updated;
  };

  // [Phase 3 Step 8] 세부위치를 다른 수납처로 통째 이동 (하위 물건 그대로 유지)
  const moveSectionToStorage = async (sectionId: string, targetStorageId: string): Promise<Section> => {
    const targetSection = sections.find(se => se.id === sectionId);
    if (!targetSection) throw new Error('이동할 세부 위치를 찾을 수 없습니다.');
    if (targetSection.storage_id === targetStorageId) {
      throw new Error('이미 해당 수납처에 있는 세부 위치입니다.');
    }
    const isDuplicate = sections.some(
      se =>
        se.id !== sectionId &&
        se.storage_id === targetStorageId &&
        se.name.trim().toLowerCase() === targetSection.name.trim().toLowerCase()
    );
    if (isDuplicate) {
      throw new Error(`이동할 수납처에 이미 "${targetSection.name}" 이름의 세부 위치가 있어요. 이름을 바꾼 뒤 이동해 주세요.`);
    }

    const updated = await dbService.sections.update(sectionId, { storage_id: targetStorageId });
    setSections(prev => prev.map(se => se.id === sectionId ? updated : se).sort((a, b) => a.name.localeCompare(b.name)));
    return updated;
  };

  // [Phase 3 Step 7] 상위 위치 삭제 시 하위 물건 보존 가드 (다른 위치로 이동 / 30일 휴지통 / 빈 위치 일괄 삭제)
  const deleteLocationWithGuard = async (
    type: 'space' | 'storage' | 'section',
    id: string,
    mode: 'move' | 'trash' | 'empty',
    targetSectionId?: string
  ): Promise<{ movedCount: number; trashedCount: number }> => {
    if (!activeGroup) throw new Error('선택된 워크스페이스가 없습니다.');

    // 1. 삭제 대상 하위의 모든 세부위치 ID 수집
    let affectedSectionIds: string[] = [];
    if (type === 'space') {
      const childStorageIds = storages.filter(st => st.space_id === id).map(st => st.id);
      affectedSectionIds = sections
        .filter(se => childStorageIds.includes(se.storage_id))
        .map(se => se.id);
    } else if (type === 'storage') {
      affectedSectionIds = sections.filter(se => se.storage_id === id).map(se => se.id);
    } else {
      affectedSectionIds = [id];
    }

    const affectedItems = items.filter(it => affectedSectionIds.includes(it.section_id));
    const affectedTrashedItems = trashedItems.filter(it => affectedSectionIds.includes(it.section_id));
    const remainingOtherSection = sections.find(se => !affectedSectionIds.includes(se.id));

    let movedCount = 0;
    let trashedCount = 0;

    // 2. 하위 물건 및 기존 휴지통 물건의 CASCADE 증발 방지
    if (mode === 'move') {
      if (!targetSectionId || affectedSectionIds.includes(targetSectionId)) {
        throw new Error('삭제하려는 위치 외의 다른 보관 위치를 선택해 주세요.');
      }
      for (const it of affectedItems) {
        await dbService.items.update(it.id, { section_id: targetSectionId });
        movedCount += 1;
      }
      for (const trashed of affectedTrashedItems) {
        await dbService.items.update(trashed.id, { section_id: targetSectionId });
      }
    } else if (mode === 'trash') {
      const safeSectionId = remainingOtherSection?.id || null;
      for (const it of affectedItems) {
        if (safeSectionId) {
          await dbService.items.update(it.id, { section_id: safeSectionId });
        }
        await dbService.items.softDelete(it.id);
        trashedCount += 1;
      }
      unpinItems(affectedItems.map((it) => it.id));
      if (safeSectionId) {
        for (const trashed of affectedTrashedItems) {
          await dbService.items.update(trashed.id, { section_id: safeSectionId });
        }
      }
    } else if (mode === 'empty' && affectedTrashedItems.length > 0 && remainingOtherSection) {
      // 빈 위치이지만 이미 휴지통에 들어가 있던 물건이 연결돼 있다면 보호 이동
      for (const trashed of affectedTrashedItems) {
        await dbService.items.update(trashed.id, { section_id: remainingOtherSection.id });
      }
    }

    // 3. 선택한 보관위치 삭제 실행
    if (type === 'space') {
      await dbService.spaces.delete(id);
    } else if (type === 'storage') {
      await dbService.storages.delete(id);
    } else {
      await dbService.sections.delete(id);
    }

    // 4. 최신 상태 동기화
    await refreshData(true);

    return { movedCount, trashedCount };
  };

  // --- Items CRUD ---
  const createItem = async (
    sectionId: string,
    name: string,
    description?: string,
    imageUrl?: string,
    quantity: number = 1,
    tags: string[] = [],
    expirationDate?: string | null,
    isPrivate?: boolean
  ) => {
    if (!activeGroup) throw new Error('선택된 워크스페이스가 없습니다.');
    const newItem = await dbService.items.create(
      activeGroup.id,
      sectionId,
      name,
      description,
      imageUrl,
      quantity,
      tags,
      expirationDate,
      isPrivate
    );
    setItems(prev => [...prev, newItem].sort((a, b) => a.name.localeCompare(b.name)));
    // 토스 핵심 전환 이벤트(item_created) 및 적정 시점 인앱 리뷰 유도
    trackItemCreated(name, Boolean(expirationDate)).catch(err => console.warn('Failed to track item creation:', err));

    const totalCount = items.length + 1;
    if (totalCount >= MIN_ITEMS_FOR_ADS) {
      setTimeout(() => {
        triggerSaveEditAd(totalCount).catch(err => console.warn('Failed to play save ad:', err));
      }, 700);
    }
    return newItem;
  };

  const updateItem = async (id: string, updates: Partial<Omit<Item, 'id' | 'user_id' | 'created_at' | 'updated_at'>>) => {
    const updated = await dbService.items.update(id, updates);
    setItems(prev => prev.map(it => it.id === id ? updated : it));
    if (items.length >= MIN_ITEMS_FOR_ADS) {
      setTimeout(() => {
        triggerSaveEditAd(items.length).catch(err => console.warn('Failed to play edit ad:', err));
      }, 700);
    }
    return updated;
  };

  // [Phase 3 Step 6] [보관 중 / 꺼냄] 원탭 상태 토글 (광고 트리거 제외)
  const toggleItemCheckOut = async (id: string, actorName?: string | null) => {
    const target = items.find(it => it.id === id);
    if (!target) throw new Error('물건을 찾을 수 없습니다.');
    const nextCheckedOut = !target.is_checked_out;
    const nextCheckedOutBy = nextCheckedOut ? (actorName?.trim() || null) : null;
    const nextCheckedOutAt = nextCheckedOut ? new Date().toISOString() : null;

    const updated = await dbService.items.update(id, {
      is_checked_out: nextCheckedOut,
      checked_out_by: nextCheckedOutBy,
      checked_out_at: nextCheckedOutAt,
    });
    setItems(prev => prev.map(it => it.id === id ? updated : it));
    return updated;
  };

  const deleteItem = async (id: string, withUndo: boolean = true) => {
    const targetItem = items.find(it => it.id === id);
    if (!targetItem || !withUndo) {
      const res = await dbService.items.softDelete(id);
      setItems(prev => prev.filter(it => it.id !== id));
      unpinItems([id]);
      if (targetItem && res.softDeleted) {
        setTrashedItems(prev => [
          { ...targetItem, deleted_at: res.deletedAt },
          ...prev.filter(it => it.id !== id)
        ]);
      }
      return;
    }

    // 1. UI에서 즉시 숨김 처리 (체감 속도 극대화)
    setItems(prev => prev.filter(it => it.id !== id));

    // 2. 5초 Undo 토스트 노출 (실행 취소 시 즉시 복구, 만료/바로 삭제 시 30일 휴지통으로 Soft Delete)
    const marker = getSubjectMarker(targetItem.name);
    showUndoToast({
      message: `"${targetItem.name}"${marker} 30일 휴지통으로 이동했어요.`,
      duration: 5000,
      onUndo: () => {
        setItems(prev => [...prev, targetItem].sort((a, b) => a.name.localeCompare(b.name)));
      },
      onCommit: async () => {
        const res = await dbService.items.softDelete(id);
        unpinItems([id]);
        if (res.softDeleted) {
          setTrashedItems(prev => [
            { ...targetItem, deleted_at: res.deletedAt },
            ...prev.filter(it => it.id !== id)
          ]);
        }
      }
    });
  };

  const restoreItem = async (id: string): Promise<{ item: Item; relocated: boolean }> => {
    const target = trashedItems.find(it => it.id === id);
    let fallbackSectionId: string | undefined;

    if (target) {
      const hasOriginalSection = sections.some(se => se.id === target.section_id);
      if (!hasOriginalSection) {
        const firstValidSection = sections[0];
        if (!firstValidSection) {
          throw new Error('복원할 보관 위치가 없습니다. 먼저 보관 위치를 만들어 주세요.');
        }
        fallbackSectionId = firstValidSection.id;
      }
    }

    const restored = await dbService.items.restore(id, fallbackSectionId);
    setTrashedItems(prev => prev.filter(it => it.id !== id));
    setItems(prev => [...prev.filter(it => it.id !== id), restored].sort((a, b) => a.name.localeCompare(b.name)));
    return { item: restored, relocated: Boolean(fallbackSectionId) };
  };

  const permanentlyDeleteItem = async (id: string): Promise<void> => {
    await dbService.items.delete(id);
    setTrashedItems(prev => prev.filter(it => it.id !== id));
  };

  const emptyTrash = async (): Promise<void> => {
    const targets = [...trashedItems];
    for (const item of targets) {
      await dbService.items.delete(item.id);
    }
    setTrashedItems([]);
  };

  const uploadImage = async (file: File) => {
    return await dbService.items.uploadImage(file);
  };

  return (
    <DataContext.Provider
      value={{
        spaces,
        storages,
        sections,
        items,
        trashedItems,
        loading,
        dbError,
        refreshData,
        createSpace,
        updateSpace,
        deleteSpace,
        createStorage,
        updateStorage,
        deleteStorage,
        createSection,
        updateSection,
        deleteSection,
        deleteLocationWithGuard,
        moveItemsToSection,
        softDeleteItems,
        moveStorageToSpace,
        moveSectionToStorage,
        createItem,
        updateItem,
        toggleItemCheckOut,
        deleteItem,
        restoreItem,
        permanentlyDeleteItem,
        emptyTrash,
        uploadImage,
        allTags,
        pinnedItemIds,
        isItemPinned,
        togglePinItem,
      }}
    >
      {children}
    </DataContext.Provider>
  );
};

export const useData = () => {
  const context = useContext(DataContext);
  if (context === undefined) {
    throw new Error('useData must be used within a DataProvider');
  }
  return context;
};
