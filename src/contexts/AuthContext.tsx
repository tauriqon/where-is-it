import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { dbService } from '../services/db';
import { nativeStorage, NATIVE_STORAGE_KEYS, getTossAnonymousKey } from '../services/nativeStorage';
import type { UserSession, Group, GroupJoinRequest, GroupMember, GroupInvitation } from '../types';
import { supabase, isSupabaseConfigured } from '../supabase';
import { showCustomAlert } from '../utils/toast';


interface AuthContextType {
  user: UserSession | null;
  loading: boolean;
  authError: string | null;
  activeGroup: Group | null;
  myGroups: Group[];
  myRequests: GroupJoinRequest[];
  incomingRequests: GroupJoinRequest[];
  activeGroupMembers: GroupMember[];
  activeInviteCode: GroupInvitation | null;
  generateInviteCode: () => Promise<GroupInvitation>;
  loadActiveInviteCode: (groupId?: string) => Promise<GroupInvitation | null>;
  submitJoinRequest: (code: string, name: string) => Promise<void>;
  cancelJoinRequest: (requestId: string) => Promise<void>;
  approveRequest: (requestId: string) => Promise<void>;
  rejectRequest: (requestId: string) => Promise<void>;
  switchActiveGroup: (groupId: string, providedGroup?: Group) => Promise<void>;
  leaveGroup: (groupId: string) => Promise<void>;
  refreshRequests: () => Promise<void>;
  refreshGroups: () => Promise<Group[]>;
  updateMyNickname: (name: string) => Promise<void>;
  updateMemberRole: (groupId: string, targetUserId: string, role: 'editor' | 'viewer') => Promise<void>;
  removeMember: (groupId: string, targetUserId: string) => Promise<void>;
  familyShareUnlockedUntil: string | null;
  unlockFamilyShare: () => Promise<void>;
  disableFamilyShare: () => Promise<void>;
  isOwner: boolean;
  myRole: 'owner' | 'editor' | 'viewer';
  canEditItems: boolean;
  canManageStructure: boolean;
  restoreByRecoveryCode: (code: string, explicitNickname?: string) => Promise<Group>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const generateGroupCode = (): string => {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let result = 'wii-';
  for (let i = 0; i < 6; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [activeGroup, setActiveGroup] = useState<Group | null>(null);
  const activeGroupRef = useRef<Group | null>(activeGroup);
  const userRef = useRef<UserSession | null>(user);
  useEffect(() => {
    activeGroupRef.current = activeGroup;
  }, [activeGroup]);
  useEffect(() => {
    userRef.current = user;
  }, [user]);
  const isLeavingGroupRef = useRef(false);
  // [v1.2.3] StrictMode 이중 마운트 및 웹뷰 재진입 시 loadUserSession 동시 2회 실행 원천 차단
  const hasStartedSessionInitRef = useRef(false);
  const sessionLoadInFlightRef = useRef(false);
  const [myGroups, setMyGroups] = useState<Group[]>([]);
  const [myRequests, setMyRequests] = useState<GroupJoinRequest[]>([]);
  const [incomingRequests, setIncomingRequests] = useState<GroupJoinRequest[]>([]);
  const [activeGroupMembers, setActiveGroupMembers] = useState<GroupMember[]>([]);
  const [familyShareUnlockedUntil, setFamilyShareUnlockedUntil] = useState<string | null>(null);
  const [activeInviteCode, setActiveInviteCode] = useState<GroupInvitation | null>(null);

  const loadActiveInviteCode = async (groupId?: string): Promise<GroupInvitation | null> => {
    const targetGroupId = groupId || activeGroupRef.current?.id;
    if (!targetGroupId) return null;
    try {
      const invite = await dbService.invitations.getActive(targetGroupId);
      setActiveInviteCode(invite);
      return invite;
    } catch (e) {
      console.warn('Failed to load active invite code:', e);
      return null;
    }
  };

  const generateInviteCode = async (): Promise<GroupInvitation> => {
    const targetGroupId = activeGroupRef.current?.id;
    if (!targetGroupId) throw new Error('활성화된 보관소가 없습니다.');
    const newInvite = await dbService.invitations.create(targetGroupId);
    setActiveInviteCode(newInvite);
    return newInvite;
  };

  useEffect(() => {
    if (activeGroup?.id) {
      loadActiveInviteCode(activeGroup.id);
    } else {
      setActiveInviteCode(null);
    }
  }, [activeGroup?.id]);

  const refreshActiveGroupMembers = async (groupId: string) => {
    try {
      const members = await dbService.groups.listMembers(groupId);
      setActiveGroupMembers(members);

      const currentUser = userRef.current;

      // 소유자 호칭이 멤버 목록에 있으면 activeGroup 및 myGroups의 owner_name 동기화
      const ownerMem = members.find(m => m.role === 'owner' || (activeGroupRef.current && m.user_id === activeGroupRef.current.owner_id));
      if (ownerMem && ownerMem.user_name) {
        setActiveGroup(prev => (prev && prev.id === groupId ? { ...prev, owner_name: ownerMem.user_name } : prev));
        setMyGroups(prev => prev.map(g => (g.id === groupId ? { ...g, owner_name: ownerMem.user_name } : g)));
      }

      // [v1.2.2] 내 유효한 호칭을 토스 네이티브 Storage에 자동 백업 (앱 업데이트 시 호칭 리셋 방지)
      if (currentUser) {
        const myCurrentMem = members.find(m => m.user_id === currentUser.id);
        const myCleanName = myCurrentMem?.user_name?.trim();
        if (myCleanName && myCleanName !== '소유자' && myCleanName !== '가족') {
          const otherNames = new Set(
            members
              .filter(m => m.user_id !== currentUser.id && m.user_name)
              .map(m => m.user_name!.trim().toLowerCase())
          );
          // 다른 멤버와 겹치지 않는 정상 호칭일 때만 백업
          if (!otherNames.has(myCleanName.toLowerCase())) {
            void nativeStorage.setItem(NATIVE_STORAGE_KEYS.MY_NICKNAME, myCleanName);
          }
        }
      }
    } catch (err) {
      console.warn('Failed to load group members:', err);
    }
  };

  const refreshRequests = async () => {
    if (!user) return;
    try {
      const [myReqs, incReqs] = await Promise.all([
        dbService.joinRequests.getMyRequests(),
        dbService.joinRequests.listForOwner()
      ]);
      setMyRequests(myReqs);
      setIncomingRequests(incReqs);
    } catch (err) {
      console.warn('Failed to refresh requests:', err);
    }
  };

  const loadUserSession = async (forceRetry = false) => {
    if (!forceRetry && sessionLoadInFlightRef.current) {
      return;
    }
    sessionLoadInFlightRef.current = true;
    try {
      setLoading(true);
      setAuthError(null);
      
      // 타임아웃 래퍼 헬퍼 함수 (20초 내 미응답 시 예외 발생시켜 무한로딩 방지)
      const withTimeout = <T,>(promise: Promise<T>, timeoutMs = 20000, errorMsg = '서버 응답 시간이 초과되었습니다.'): Promise<T> => {
        return Promise.race([
          promise,
          new Promise<T>((_, reject) => setTimeout(() => reject(new Error(errorMsg)), timeoutMs))
        ]);
      };

      // [v1.2.2] v1.2.1 → v1.2.2 첫 업데이트 시 이전 오리진 앱 설정(활성 보관소, 호칭, 온보딩, 핀 등) 자동 이관
      try {
        await nativeStorage.migratePreviousOriginAppKeys();
      } catch (migErr) {
        console.warn('[Auth] Previous origin app keys migration skipped:', migErr);
      }

      // 1. Get or create anonymous session (캐시 우선 확인 + 타임아웃 시 익명 로그인 자동 폴백)
      let currentUser: UserSession | null = null;
      try {
        currentUser = await withTimeout(dbService.auth.getCurrentUser(), 15000, '사용자 세션을 불러오는 중 응답이 지연되었습니다.');
      } catch (e) {
        console.warn('getCurrentUser timed out or failed, attempting anonymous sign in fallback:', e);
      }

      if (!currentUser) {
        currentUser = await withTimeout(dbService.auth.signInAnonymously(), 20000, '익명 로그인 진행 중 응답이 지연되었습니다. 네트워크 연결 상태를 확인해 주세요.');
      }
      setUser(currentUser);

      // Load user profile ad status
      if (currentUser) {
        try {
          const profile = await dbService.userProfile.get(currentUser.id);
          if (profile) {
            setFamilyShareUnlockedUntil(profile.family_share_unlocked_until);
          }
        } catch (profileErr) {
          console.warn('Failed to load user profile ad status:', profileErr);
        }
      }

      // [v1.2.2] 토스 영구 익명 고유키(User.getAnonymousKey) 기반 서버 자동 재연결
      // 앱 업데이트/캐시 삭제/재설치/기기 변경으로 새 auth.uid()가 발급되었더라도
      // 토스 계정 해시로 기존 소유자 보관소 + 가족 공유 보관소 + 실제 호칭을 100% 자동 복원
      const tossAnonymousKey = await getTossAnonymousKey();
      if (tossAnonymousKey && isSupabaseConfigured && supabase && currentUser) {
        try {
          const { data: relinkData, error: relinkErr } = await supabase.rpc('relink_memberships_by_toss_key', {
            p_toss_key: tossAnonymousKey,
          });
          if (relinkErr) {
            console.warn('[Auth] Toss key relink skipped:', relinkErr.message);
          } else if (relinkData && relinkData.success && relinkData.relinked_count > 0) {
            console.log(`[Auth] Relinked ${relinkData.relinked_count} vault(s) automatically via Toss Anonymous Key`);
            try {
              localStorage.setItem('wii_onboarding_seen_v1', '1');
            } catch {}
            void nativeStorage.setItem(NATIVE_STORAGE_KEYS.ONBOARDING_SEEN, '1');
            if (typeof relinkData.restored_nickname === 'string' && relinkData.restored_nickname.trim()) {
              const restoredNick = relinkData.restored_nickname.trim();
              try {
                localStorage.setItem('wii_my_nickname', restoredNick);
              } catch {}
              void nativeStorage.setItem(NATIVE_STORAGE_KEYS.MY_NICKNAME, restoredNick);
            }
          }
        } catch (relinkCatchErr) {
          console.warn('[Auth] Toss key relink error:', relinkCatchErr);
        }
      }

      // 2. Load user's groups
      let groups = await dbService.groups.getMyGroups();

      // [v1.2.2] 토스 네이티브 Storage 무인 자동 복원:
      // 새 버전 출시/오리진 변경으로 WebView localStorage가 초기화되어 새 익명 세션이 발급된 경우,
      // 토스 네이티브 Storage에 영구 백업된 마스터 복구 코드로 기존 보관소와 내 호칭을 자동 복구
      try {
        const [savedNativeMasterCode, savedNativeNickname, savedNativeOnboarding] = await Promise.all([
          nativeStorage.getItem(NATIVE_STORAGE_KEYS.MASTER_CODE),
          nativeStorage.getItem(NATIVE_STORAGE_KEYS.MY_NICKNAME),
          nativeStorage.getItem(NATIVE_STORAGE_KEYS.ONBOARDING_SEEN),
        ]);

        if (savedNativeNickname && !localStorage.getItem('wii_my_nickname')) {
          localStorage.setItem('wii_my_nickname', savedNativeNickname);
        }
        if (savedNativeOnboarding === '1') {
          localStorage.setItem('wii_onboarding_seen_v1', '1');
        }

        if (savedNativeMasterCode) {
          const alreadyHasMaster = groups.some(
            (g) => g.code.toLowerCase() === savedNativeMasterCode.toLowerCase()
          );
          if (!alreadyHasMaster) {
            console.log('[Auth] Restoring vault automatically from Toss Native Storage...');
            try {
              await dbService.groups.restoreByCode(savedNativeMasterCode, savedNativeNickname || undefined);
              groups = await dbService.groups.getMyGroups();
              localStorage.setItem('wii_onboarding_seen_v1', '1');
            } catch (autoRecoverErr) {
              console.warn('[Auth] Auto-recover from native storage failed:', autoRecoverErr);
            }
          }
        }
      } catch (nativeErr) {
        console.warn('[Auth] Native storage check failed:', nativeErr);
      }
      
      // 3. If no groups exist, create a default private workspace group
      if (groups.length === 0) {
        let defaultGroup: Group | null = null;
        let retryCount = 0;
        while (!defaultGroup && retryCount < 5) {
          try {
            const code = generateGroupCode();
            defaultGroup = await dbService.groups.create(code);
          } catch (err) {
            console.warn('Failed to create default group, retrying...', err);
            retryCount++;
          }
        }
        if (!defaultGroup) {
          throw new Error('기본 공유 보관소를 생성하는 데 실패했습니다.');
        }

        // Migrate any legacy user data (where group_id IS NULL) to the new default group
        try {
          if (dbService.auth.migrateLegacyData) {
            await dbService.auth.migrateLegacyData(defaultGroup.id);
          }
        } catch (migErr) {
          console.warn('Legacy data migration failed:', migErr);
        }

        groups = await dbService.groups.getMyGroups();
      }

      setMyGroups(groups);

      // [v1.2.2] 현재 사용자의 모든 소속 보관소(소유자 + 가족 공유)에 토스 영구 고유키 자동 바인딩
      if (tossAnonymousKey && isSupabaseConfigured && supabase && currentUser) {
        void (async () => {
          try {
            await supabase.rpc('bind_toss_key_to_current_user', { p_toss_key: tossAnonymousKey });
          } catch (bindErr) {
            console.warn('[Auth] Toss key binding skipped:', bindErr);
          }
        })();
      }

      // [v1.2.2] 자동 호칭 동기화 및 네이티브 백업 복구
      // - '소유자'와 '가족'은 임시 기본값이므로 절대 실제 사용자 호칭을 덮어쓰지 못하도록 차단
      // - DB에 실제 호칭이 있으면 모든 내 보관소 행에 일관 동기화하고 네이티브 Storage에 백업
      // - DB가 임시 기본값('소유자'/'가족')뿐이지만 네이티브/로컬에 실제 호칭이 남아있다면 DB로 자동 복원
      if (isSupabaseConfigured && supabase && currentUser) {
        try {
          const isPlaceholderName = (name?: string | null): boolean => {
            const trimmed = name?.trim();
            return !trimmed || trimmed === '소유자' || trimmed === '가족';
          };

          const { data: userMemberRows } = await supabase
            .from('group_members')
            .select('user_name')
            .eq('user_id', currentUser.id);

          if (userMemberRows && userMemberRows.length > 0) {
            const realDbRow = userMemberRows.find(m => !isPlaceholderName(m.user_name));
            const savedNativeNick = (await nativeStorage.getItem(NATIVE_STORAGE_KEYS.MY_NICKNAME))?.trim();
            const savedLocalNick = localStorage.getItem('wii_my_nickname')?.trim();
            const savedRealNick = !isPlaceholderName(savedNativeNick)
              ? savedNativeNick!
              : (!isPlaceholderName(savedLocalNick) ? savedLocalNick! : null);

            const targetName = realDbRow?.user_name?.trim() || savedRealNick;
            if (targetName) {
              if (userMemberRows.some(m => m.user_name?.trim() !== targetName)) {
                await supabase
                  .from('group_members')
                  .update({ user_name: targetName })
                  .eq('user_id', currentUser.id);
              }
              try {
                localStorage.setItem('wii_my_nickname', targetName);
              } catch {}
              void nativeStorage.setItem(NATIVE_STORAGE_KEYS.MY_NICKNAME, targetName);
            }
          }
        } catch (syncErr) {
          console.warn('Auto nickname sync failed:', syncErr);
        }
      }

      // 4. Resolve active group
      const savedActiveGroupId =
        localStorage.getItem('wii_active_group_id') ||
        (await nativeStorage.getItem(NATIVE_STORAGE_KEYS.ACTIVE_GROUP_ID));
      let savedGroup = groups.find(g => g.id === savedActiveGroupId);

      // 자가 치유(Self-Healing): 무손실 합치기 완료 후 구 워크스페이스(아이템 0개)에 고립된 기기 자동 구제
      if (localStorage.getItem('wii_healed_merge_b00241') !== 'true' && savedGroup && currentUser && savedGroup.owner_id === currentUser.id && groups.length > 1) {
        try {
          const ownedItems = await dbService.items.listAll(savedGroup.id);
          if (ownedItems.length === 0) {
            const sharedGroup = groups.find(g => g.id !== savedGroup!.id);
            if (sharedGroup) {
              const sharedItems = await dbService.items.listAll(sharedGroup.id);
              if (sharedItems.length > 0) {
                console.log(`[Auth] Auto-healing: Switching from empty private vault ${savedGroup.id} to populated shared vault ${sharedGroup.id}`);
                savedGroup = sharedGroup;
                localStorage.setItem('wii_active_group_id', sharedGroup.id);
              }
            }
          }
          localStorage.setItem('wii_healed_merge_b00241', 'true');
        } catch (healErr) {
          console.warn('[Auth] Auto-healing check failed:', healErr);
        }
      }

      let resolvedGroup = savedGroup;
      if (savedGroup) {
        setActiveGroup(savedGroup);
      } else {
        const ownerGroup = groups.find(g => g.owner_id === currentUser?.id) || groups[0];
        if (ownerGroup) {
          setActiveGroup(ownerGroup);
          localStorage.setItem('wii_active_group_id', ownerGroup.id);
          resolvedGroup = ownerGroup;
        }
      }

      if (resolvedGroup) {
        // [v1.2.2] 내 소유 보관소의 마스터 복구 코드 및 활성 보관소 ID를 토스 네이티브 Storage에 영구 백업
        const myOwnedGroup =
          groups.find((g) => g.my_role === 'owner' || g.owner_id === currentUser?.id) ||
          (resolvedGroup.my_role === 'owner' || resolvedGroup.owner_id === currentUser?.id ? resolvedGroup : null);
        if (myOwnedGroup?.code) {
          void nativeStorage.setItem(NATIVE_STORAGE_KEYS.MASTER_CODE, myOwnedGroup.code);
        }
        void nativeStorage.setItem(NATIVE_STORAGE_KEYS.ACTIVE_GROUP_ID, resolvedGroup.id);
        void nativeStorage.setItem(NATIVE_STORAGE_KEYS.ONBOARDING_SEEN, '1');

        await refreshActiveGroupMembers(resolvedGroup.id);
      }

      // 5. Load initial requests
      const [myReqs, incReqs] = await Promise.all([
        dbService.joinRequests.getMyRequests(),
        dbService.joinRequests.listForOwner()
      ]);
      setMyRequests(myReqs);
      setIncomingRequests(incReqs);

    } catch (error: any) {
      console.error('Failed to load auth session:', error);
      setAuthError(error.message || String(error));
    } finally {
      sessionLoadInFlightRef.current = false;
      setLoading(false);
    }
  };

  useEffect(() => {
    if (hasStartedSessionInitRef.current) return;
    hasStartedSessionInitRef.current = true;
    void loadUserSession();
  }, []);

  // Polling effect for request approval and incoming requests updates
  useEffect(() => {
    if (!user) return;
    
    const interval = setInterval(async () => {
      try {
        const currentActiveGroup = activeGroupRef.current;
        const [myReqs, incReqs, groups, members] = await Promise.all([
          dbService.joinRequests.getMyRequests(),
          dbService.joinRequests.listForOwner(),
          dbService.groups.getMyGroups(),
          currentActiveGroup ? dbService.groups.listMembers(currentActiveGroup.id) : Promise.resolve([])
        ]);
        setMyRequests(myReqs);
        setIncomingRequests(incReqs);
        setMyGroups(groups);

        if (currentActiveGroup) {
          setActiveGroupMembers(members);

          // Detect if user was kicked from their active group (자발적 퇴장 중이 아닐 때만 감지)
          if (!isLeavingGroupRef.current && groups.length > 0 && !groups.some(g => g.id === currentActiveGroup.id)) {
            const fallbackGroup = groups.find(g => g.owner_id === user.id) || groups[0];
            if (fallbackGroup) {
              activeGroupRef.current = fallbackGroup;
              setActiveGroup(fallbackGroup);
              localStorage.setItem('wii_active_group_id', fallbackGroup.id);
              await showCustomAlert(
                '보관소 소유자에 의해 공유 접근 권한이 해제되었습니다.\n내 개인 보관소로 복귀합니다.',
                { title: '공유 해제 안내' }
              );
              window.location.reload();
              return;
            }
          }
        }

        // Detect approved status changes to switch active group immediately
        const approvedReq = myReqs.find(r => r.status === 'approved');
        if (approvedReq) {
          let joinedGroup = groups.find(g => g.id === approvedReq.group_id);
          if (!joinedGroup) {
            try {
              const freshGroups = await dbService.groups.getMyGroups();
              setMyGroups(freshGroups);
              joinedGroup = freshGroups.find(g => g.id === approvedReq.group_id);
            } catch (freshErr) {
              console.warn('Failed to fetch fresh groups for approved request:', freshErr);
            }
          }
          if (joinedGroup) {
            // Delete approved request record to clean up db
            await dbService.joinRequests.reject(approvedReq.id);
            
            // Switch active group and reload
            setActiveGroup(joinedGroup);
            localStorage.setItem('wii_active_group_id', joinedGroup.id);
            const storageTitle = (joinedGroup.owner_name && joinedGroup.owner_name !== '소유자') 
              ? (joinedGroup.owner_name.endsWith('님') ? `${joinedGroup.owner_name}의 보관소` : `${joinedGroup.owner_name}님의 보관소`) 
              : '가족 보관소';
            await showCustomAlert(
              `🎉 "${storageTitle}" 공유 승인이 완료되었습니다!\n\n(기존 내 개인 보관소 데이터는 안전하게 보존되어 상단 보관소 전환기에서 언제든 전환할 수 있습니다)`,
              { title: '보관소 공유 완료' }
            );
            window.location.reload();
          }
        }
      } catch (err) {
        console.warn('Silent refresh of requests/groups failed:', err);
      }
    }, 3000);

    return () => clearInterval(interval);
  }, [user]);

  const submitJoinRequest = async (code: string, name: string) => {
    try {
      setLoading(true);
      setAuthError(null);
      await dbService.joinRequests.create(code, name);
      await refreshRequests();
    } catch (error: any) {
      console.error('Failed to submit join request:', error);
      setAuthError(error.message || String(error));
      throw error;
    } finally {
      setLoading(false);
    }
  };

  const cancelJoinRequest = async (requestId: string) => {
    try {
      setLoading(true);
      setAuthError(null);
      await dbService.joinRequests.reject(requestId);
      await refreshRequests();
    } catch (error: any) {
      console.error('Failed to cancel join request:', error);
      setAuthError(error.message || String(error));
      throw error;
    } finally {
      setLoading(false);
    }
  };

  const approveRequest = async (requestId: string) => {
    try {
      setLoading(true);
      setAuthError(null);
      await dbService.joinRequests.approve(requestId);
      
      // Refresh requests and groups lists, and update invite code
      const [groups] = await Promise.all([
        dbService.groups.getMyGroups(),
        refreshRequests(),
        loadActiveInviteCode()
      ]);
      setMyGroups(groups);
      if (activeGroup) {
        await refreshActiveGroupMembers(activeGroup.id);
      }
    } catch (error: any) {
      console.error('Failed to approve request:', error);
      setAuthError(error.message || String(error));
      throw error;
    } finally {
      setLoading(false);
    }
  };

  const rejectRequest = async (requestId: string) => {
    try {
      setLoading(true);
      setAuthError(null);
      await dbService.joinRequests.reject(requestId);
      await refreshRequests();
    } catch (error: any) {
      console.error('Failed to reject request:', error);
      setAuthError(error.message || String(error));
      throw error;
    } finally {
      setLoading(false);
    }
  };

  const refreshGroups = async (): Promise<Group[]> => {
    try {
      const groups = await dbService.groups.getMyGroups();
      setMyGroups(groups);
      // 신규 가족 공유 승인/참여 직후에도 토스 영구 고유키 자동 바인딩
      if (isSupabaseConfigured && supabase) {
        void (async () => {
          try {
            const tossKey = await getTossAnonymousKey();
            if (tossKey) {
              await supabase.rpc('bind_toss_key_to_current_user', { p_toss_key: tossKey });
            }
          } catch {}
        })();
      }
      return groups;
    } catch (err) {
      console.warn('Failed to refresh groups:', err);
      return myGroups;
    }
  };

  const switchActiveGroup = async (groupId: string, providedGroup?: Group) => {
    let targetGroup = providedGroup || myGroups.find(g => g.id === groupId);
    if (!targetGroup) {
      // Stale state fallback: fetch fresh groups from DB
      const freshGroups = await dbService.groups.getMyGroups();
      setMyGroups(freshGroups);
      targetGroup = freshGroups.find(g => g.id === groupId);
    }
    if (!targetGroup) {
      // Final fallback: fetch group directly by ID
      try {
        const directGroup = await dbService.groups.get(groupId);
        if (directGroup) {
          targetGroup = directGroup;
          const freshGroups = await dbService.groups.getMyGroups();
          setMyGroups(freshGroups.some(g => g.id === directGroup.id) ? freshGroups : [...freshGroups, directGroup]);
        }
      } catch (e) {
        console.warn('Failed to direct fetch group:', e);
      }
    }
    if (!targetGroup) {
      throw new Error('존재하지 않는 워크스페이스입니다.');
    }
    setActiveGroup(targetGroup);
    localStorage.setItem('wii_active_group_id', targetGroup.id);
    void nativeStorage.setItem(NATIVE_STORAGE_KEYS.ACTIVE_GROUP_ID, targetGroup.id);
    await refreshActiveGroupMembers(targetGroup.id);
  };

  const leaveGroup = async (groupId: string) => {
    if (!user) return;
    try {
      isLeavingGroupRef.current = true;
      setLoading(true);
      setAuthError(null);
      await dbService.groups.leave(groupId);

      // Refresh groups list
      const groups = await dbService.groups.getMyGroups();
      setMyGroups(groups);

      // If we left the active group, switch active group to user's default/private group
      if (activeGroup?.id === groupId) {
        const fallbackGroup = groups.find(g => g.owner_id === user.id) || groups[0];
        if (fallbackGroup) {
          activeGroupRef.current = fallbackGroup;
          setActiveGroup(fallbackGroup);
          localStorage.setItem('wii_active_group_id', fallbackGroup.id);

          // 만약 개인 보관소에 공간이 없다면 기본 공간 자동 시딩 복구
          try {
            const existingSpaces = await dbService.spaces.list(fallbackGroup.id);
            if (existingSpaces.length === 0) {
              console.log('[Auth] Fallback group has 0 spaces. Seeding default spaces...');
              await dbService.groups.seedDefaultData(fallbackGroup.id, user.id);
            }
          } catch (seedErr) {
            console.warn('[Auth] Seeding default spaces for fallback group failed:', seedErr);
          }

          await refreshActiveGroupMembers(fallbackGroup.id);
        } else {
          activeGroupRef.current = null;
          setActiveGroup(null);
          localStorage.removeItem('wii_active_group_id');
          setActiveGroupMembers([]);
        }
      }
    } catch (error: any) {
      console.error('Failed to leave group:', error);
      setAuthError(error.message || String(error));
      throw error;
    } finally {
      setLoading(false);
      setTimeout(() => {
        isLeavingGroupRef.current = false;
      }, 5000);
    }
  };

  const updateMyNickname = async (name: string) => {
    if (!user || !activeGroup) return;
    try {
      setLoading(true);
      const cleanName = name.trim();
      if (!cleanName) return;

      localStorage.setItem('wii_my_nickname', cleanName);
      if (cleanName !== '소유자' && cleanName !== '가족') {
        void nativeStorage.setItem(NATIVE_STORAGE_KEYS.MY_NICKNAME, cleanName);
      }

      // Optimistically update the UI members state
      setActiveGroupMembers(prev => 
        prev.map(m => m.user_id === user.id ? { ...m, user_name: cleanName } : m)
      );
      const amCurrentOwner =
        activeGroup.owner_id === user.id ||
        activeGroup.my_role === 'owner' ||
        activeGroupMembers.some(m => m.user_id === user.id && m.role === 'owner');
      if (amCurrentOwner) {
        setActiveGroup(prev => (prev ? { ...prev, owner_name: cleanName } : prev));
      }
      await dbService.groups.updateMemberName(activeGroup.id, user.id, cleanName);
      await refreshActiveGroupMembers(activeGroup.id);
      const groups = await dbService.groups.getMyGroups();
      setMyGroups(groups);
      const refreshedActive = groups.find(g => g.id === activeGroup.id);
      if (refreshedActive) {
        setActiveGroup(refreshedActive);
      }
    } catch (error: any) {
      console.error('Failed to update nickname:', error);
      setAuthError(error.message || String(error));
      throw error;
    } finally {
      setLoading(false);
    }
  };

  // Supabase 실시간 동기화 채널 설정 (그룹 멤버 및 신청서 변경 감지)
  useEffect(() => {
    if (!user) return;
    
    // Supabase가 구성되어 있고 실제 사용 중일 때만
    if (isSupabaseConfigured && supabase) {
      console.log("Subscribing to Realtime auth channels (group_members & requests)...");
      const channel = supabase
        .channel('realtime-auth-sync')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'group_members' },
          async (payload) => {
            console.log('Realtime group_members change detected:', payload);
            const currentActiveGroup = activeGroupRef.current;
            try {
              const groups = await dbService.groups.getMyGroups();
              setMyGroups(groups);

              if (currentActiveGroup) {
                const isStillMember = groups.some(g => g.id === currentActiveGroup.id);
                if (!isLeavingGroupRef.current && !isStillMember) {
                  const fallbackGroup = groups.find(g => g.owner_id === user.id) || groups[0];
                  if (fallbackGroup) {
                    setActiveGroup(fallbackGroup);
                    localStorage.setItem('wii_active_group_id', fallbackGroup.id);
                    await showCustomAlert(
                      '보관소 소유자에 의해 공유 접근 권한이 해제되었습니다.\n내 개인 보관소로 복귀합니다.',
                      { title: '공유 해제 안내' }
                    );
                    window.location.reload();
                    return;
                  }
                }
                const members = await dbService.groups.listMembers(currentActiveGroup.id);
                setActiveGroupMembers(members);
              }
            } catch (err) {
              console.warn('Failed to process group_members realtime update:', err);
            }
          }
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'group_join_requests' },
          async (payload) => {
            console.log('Realtime group_join_requests change detected:', payload);
            await refreshRequests();
          }
        )
        .subscribe((status) => {
          console.log(`Auth Realtime subscription status: ${status}`);
        });

      return () => {
        console.log("Unsubscribing from Realtime auth channels...");
        if (supabase) {
          supabase.removeChannel(channel);
        }
      };
    }
  }, [user]);

  // 3안 적용: 가족 공유 100% 완전 무료화 (제약 및 자동 튕김 이펙트 전면 제거)

  const unlockFamilyShare = async () => {
    // 3안: 가족 공유는 조건 없이 항시 무료 제공
    return;
  };

  const disableFamilyShare = async () => {
    return;
  };

  const removeMember = async (groupId: string, targetUserId: string) => {
    if (!user) return;
    try {
      setLoading(true);
      setAuthError(null);
      await dbService.groups.removeMember(groupId, targetUserId);
      await refreshActiveGroupMembers(groupId);
    } catch (error: any) {
      console.error('Failed to remove member:', error);
      setAuthError(error.message || String(error));
      throw error;
    } finally {
      setLoading(false);
    }
  };

  const updateMemberRole = async (groupId: string, targetUserId: string, role: 'editor' | 'viewer') => {
    try {
      setAuthError(null);
      await dbService.groups.updateMemberRole(groupId, targetUserId, role);
      if (activeGroupRef.current?.id === groupId) {
        await refreshActiveGroupMembers(groupId);
      }
    } catch (error: any) {
      console.error('Failed to update member role:', error);
      setAuthError(error.message || String(error));
      throw error;
    }
  };

  const myMembership = activeGroupMembers.find(m => m.user_id === user?.id);
  const isOwner = !!(activeGroup && user && (activeGroup.owner_id === user.id || activeGroup.my_role === 'owner' || myMembership?.role === 'owner'));
  const resolvedRole = myMembership?.role || activeGroup?.my_role;
  const myRole: 'owner' | 'editor' | 'viewer' = isOwner
    ? 'owner'
    : (resolvedRole === 'viewer' ? 'viewer' : 'editor');
  const canEditItems = myRole === 'owner' || myRole === 'editor';
  const canManageStructure = myRole === 'owner';

  const restoreByRecoveryCode = async (code: string, explicitNickname?: string): Promise<Group> => {
    try {
      setLoading(true);
      setAuthError(null);
      const currentActive = activeGroupRef.current;
      const restored = await dbService.groups.restoreByCode(code, explicitNickname);

      // Clean up temporary empty group if current active group is different and has no items
      if (currentActive && currentActive.id !== restored.id && user) {
        try {
          const currentItems = await dbService.items.listAll(currentActive.id);
          if (currentItems.length === 0 && isSupabaseConfigured && supabase) {
            await supabase.from('group_members').delete().eq('group_id', currentActive.id).eq('user_id', user.id);
          }
        } catch (cleanErr) {
          console.warn('Failed to clean up temporary empty group:', cleanErr);
        }
      }

      localStorage.setItem('wii_active_group_id', restored.id);
      setActiveGroup(restored);
      await refreshActiveGroupMembers(restored.id);
      const groups = await dbService.groups.getMyGroups();
      setMyGroups(groups);
      return restored;
    } catch (err: any) {
      console.error('Failed to restore by recovery code:', err);
      setAuthError(err.message || String(err));
      throw err;
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        authError,
        activeGroup,
        myGroups,
        myRequests,
        incomingRequests,
        activeGroupMembers,
        activeInviteCode,
        generateInviteCode,
        loadActiveInviteCode,
        isOwner,
        myRole,
        canEditItems,
        canManageStructure,
        restoreByRecoveryCode,
        submitJoinRequest,
        cancelJoinRequest,
        approveRequest,
        rejectRequest,
        switchActiveGroup,
        leaveGroup,
        refreshRequests,
        refreshGroups,
        updateMyNickname,
        updateMemberRole,
        removeMember,
        familyShareUnlockedUntil,
        unlockFamilyShare,
        disableFamilyShare,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
