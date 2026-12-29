import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CalendarEvent,
  ChildProfile,
  CustomSticker,
  DashboardData,
  DashboardSettings,
  GistSyncConfig,
  PlacedSticker,
  PointLog,
  RewardItem,
  RoutineTemplate,
  StickerFolder,
  SyncStatus,
  TimetableSlot,
  TodoTask,
  TuitionPayment,
} from '../types/dashboard';
import {
  loadLocalData,
  loadSyncConfig,
  saveLocalData,
  saveSyncConfig,
  syncWithGist,
  fetchFromGist,
  pushToGist,
  mergeDashboardData,
} from '../services/gistSync';
import { createId } from '../utils/date';
import { getRoutineCompletionKey } from '../utils/points';
import {
  createInitialSeedData,
  DEFAULT_EPOCH,
  LEGACY_SAMPLE_IDS,
} from '../data/seedData';
import {
  GateDeviceRole,
  GateDeviceStatus,
  UnauthorizedDeviceError,
  WORKER_GATE_URL,
  checkDeviceStatus,
  listManagedDevices,
  pushToWorker,
  syncWithWorker,
} from '../services/workerGate';

const GATE_APPROVED_CACHE_KEY = 'kids_dashboard_gate_approved_v1';
const GATE_ROLE_CACHE_KEY = 'kids_dashboard_gate_role_v1';

export function useDashboardStore() {
  const useWorkerGate = Boolean(WORKER_GATE_URL);
  const [data, setData] = useState<DashboardData>(() => loadLocalData());
  const [syncConfig, setSyncConfig] = useState<GistSyncConfig>(() => loadSyncConfig());
  const [gateStatus, setGateStatus] = useState<GateDeviceStatus | 'checking'>(() =>
    useWorkerGate ? 'checking' : 'approved'
  );
  const [gateRole, setGateRole] = useState<GateDeviceRole | null>(() => {
    try {
      const saved = localStorage.getItem(GATE_ROLE_CACHE_KEY);
      if (saved === 'parent' || saved === 'member') return saved;
    } catch {
      // ignore
    }
    return null;
  });
  const [gateDeviceName, setGateDeviceName] = useState<string>('');
  const [pendingDeviceCount, setPendingDeviceCount] = useState<number>(0);

  const [syncStatus, setSyncStatus] = useState<SyncStatus>(() =>
    useWorkerGate || loadSyncConfig().enabled ? 'syncing' : 'local'
  );
  const [lastSyncAt, setLastSyncAt] = useState<Date | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  const dataRef = useRef(data);
  dataRef.current = data;
  const configRef = useRef(syncConfig);
  configRef.current = syncConfig;
  const gateStatusRef = useRef(gateStatus);
  gateStatusRef.current = gateStatus;
  const gateRoleRef = useRef(gateRole);
  gateRoleRef.current = gateRole;
  const isSyncingRef = useRef(false);
  const pushTimerRef = useRef<number | null>(null);
  const pendingPushRef = useRef(false);
  const mutationSeqRef = useRef(0);

  const clearCachedFamilyDataOnRevoke = useCallback(() => {
    try {
      localStorage.removeItem(GATE_APPROVED_CACHE_KEY);
      localStorage.removeItem(GATE_ROLE_CACHE_KEY);
      localStorage.removeItem('kids_dashboard_data_v1');
    } catch {
      // ignore
    }
    const empty = createInitialSeedData();
    dataRef.current = empty;
    setData(empty);
  }, []);

  const refreshPendingDeviceCount = useCallback(async () => {
    if (!useWorkerGate || gateRoleRef.current !== 'parent') return;
    try {
      const { devices } = await listManagedDevices();
      setPendingDeviceCount(devices.filter((d) => d.status === 'pending').length);
    } catch {
      // ignore non-critical badge error
    }
  }, [useWorkerGate]);

  const runSync = useCallback(async (pushLocalChanges: boolean) => {
    if (useWorkerGate) {
      if (gateStatusRef.current !== 'approved') return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setSyncStatus('offline');
        return;
      }
      if (isSyncingRef.current) {
        if (pushLocalChanges) pendingPushRef.current = true;
        return;
      }

      isSyncingRef.current = true;
      setSyncStatus('syncing');
      setSyncError(null);

      try {
        const seqBefore = mutationSeqRef.current;
        const { merged } = await syncWithWorker(
          () => dataRef.current,
          pushLocalChanges
        );

        if (mutationSeqRef.current !== seqBefore) {
          const reconciled = mergeDashboardData(dataRef.current, merged);
          dataRef.current = reconciled;
          setData(reconciled);
          saveLocalData(reconciled);
          pendingPushRef.current = true;
        } else {
          dataRef.current = merged;
          setData(merged);
          saveLocalData(merged);
        }

        setSyncStatus('synced');
        setLastSyncAt(new Date());
        void refreshPendingDeviceCount();
      } catch (err) {
        if (err instanceof UnauthorizedDeviceError) {
          clearCachedFamilyDataOnRevoke();
          gateStatusRef.current = err.status;
          setGateStatus(err.status);
          setGateRole(null);
          setSyncStatus('local');
          return;
        }
        setSyncStatus('error');
        setSyncError(err instanceof Error ? err.message : '동기화 오류');
      } finally {
        isSyncingRef.current = false;
        if (pendingPushRef.current && gateStatusRef.current === 'approved') {
          pendingPushRef.current = false;
          void runSync(true);
        }
      }
      return;
    }

    const cfg = configRef.current;
    if (!cfg.enabled || !cfg.token || !cfg.gistId) {
      setSyncStatus('local');
      return;
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setSyncStatus('offline');
      return;
    }
    if (isSyncingRef.current) {
      if (pushLocalChanges) pendingPushRef.current = true;
      return;
    }

    isSyncingRef.current = true;
    setSyncStatus('syncing');
    setSyncError(null);

    try {
      const seqBefore = mutationSeqRef.current;
      const { merged } = await syncWithGist(
        cfg,
        () => dataRef.current,
        pushLocalChanges
      );

      if (mutationSeqRef.current !== seqBefore) {
        // Local mutations happened while sync/push was in flight:
        // preserve them by merging with latest local data and scheduling a follow-up push!
        const reconciled = mergeDashboardData(dataRef.current, merged);
        dataRef.current = reconciled;
        setData(reconciled);
        saveLocalData(reconciled);
        pendingPushRef.current = true;
      } else {
        dataRef.current = merged;
        setData(merged);
        saveLocalData(merged);
      }

      setSyncStatus('synced');
      setLastSyncAt(new Date());
    } catch (err) {
      setSyncStatus('error');
      setSyncError(err instanceof Error ? err.message : '동기화 오류');
    } finally {
      isSyncingRef.current = false;
      if (pendingPushRef.current) {
        pendingPushRef.current = false;
        void runSync(true);
      }
    }
  }, [useWorkerGate, clearCachedFamilyDataOnRevoke, refreshPendingDeviceCount]);

  const schedulePush = useCallback(() => {
    const canPush = useWorkerGate
      ? gateStatusRef.current === 'approved'
      : configRef.current.enabled;
    if (!canPush) return;
    if (pushTimerRef.current !== null) {
      window.clearTimeout(pushTimerRef.current);
    }
    pushTimerRef.current = window.setTimeout(() => {
      pushTimerRef.current = null;
      void runSync(true);
    }, 800);
  }, [runSync, useWorkerGate]);

  // Initial Worker gate status verification on mount
  useEffect(() => {
    if (!useWorkerGate) return;
    let active = true;

    const verify = async () => {
      try {
        const res = await checkDeviceStatus();
        if (!active) return;
        if (res.status === 'approved') {
          try {
            localStorage.setItem(GATE_APPROVED_CACHE_KEY, '1');
            if (res.role) localStorage.setItem(GATE_ROLE_CACHE_KEY, res.role);
          } catch {
            // ignore
          }
          gateStatusRef.current = 'approved';
          gateRoleRef.current = res.role || 'member';
          setGateStatus('approved');
          setGateRole(res.role || 'member');
          if (res.name) setGateDeviceName(res.name);
        } else {
          if (res.status === 'revoked') {
            clearCachedFamilyDataOnRevoke();
          }
          gateStatusRef.current = res.status;
          gateRoleRef.current = null;
          setGateStatus(res.status);
          setGateRole(null);
          if (res.name) setGateDeviceName(res.name);
        }
      } catch {
        if (!active) return;
        const wasApproved =
          typeof localStorage !== 'undefined' &&
          localStorage.getItem(GATE_APPROVED_CACHE_KEY) === '1';
        if (wasApproved) {
          gateStatusRef.current = 'approved';
          setGateStatus('approved');
          setSyncStatus('offline');
        } else {
          gateStatusRef.current = 'unknown';
          setGateStatus('unknown');
        }
      }
    };

    void verify();
    return () => {
      active = false;
    };
  }, [useWorkerGate, clearCachedFamilyDataOnRevoke]);

  const handleGateApproved = useCallback(
    (role: GateDeviceRole, name?: string) => {
      try {
        localStorage.setItem(GATE_APPROVED_CACHE_KEY, '1');
        localStorage.setItem(GATE_ROLE_CACHE_KEY, role);
      } catch {
        // ignore
      }
      gateStatusRef.current = 'approved';
      gateRoleRef.current = role;
      setGateStatus('approved');
      setGateRole(role);
      if (name) setGateDeviceName(name);
      void runSync(false);
    },
    [runSync]
  );

  const handleGateStatusChange = useCallback(
    (next: GateDeviceStatus, name?: string) => {
      if (next === 'revoked') {
        clearCachedFamilyDataOnRevoke();
      }
      gateStatusRef.current = next;
      setGateStatus(next);
      if (name) setGateDeviceName(name);
    },
    [clearCachedFamilyDataOnRevoke]
  );

  const mutate = useCallback(
    (updater: (prev: DashboardData, nowIso: string) => DashboardData) => {
      const nowIso = new Date().toISOString();
      mutationSeqRef.current += 1;
      setData((prev) => {
        const next = updater(prev, nowIso);
        const stamped: DashboardData = { ...next, updatedAt: nowIso };
        dataRef.current = stamped;
        saveLocalData(stamped);
        return stamped;
      });
      schedulePush();
    },
    [schedulePush]
  );

  // Initial sync + periodic polling + visibility wakeup (great for SM-T380 & iPhone XS)
  useEffect(() => {
    const syncActive = useWorkerGate
      ? gateStatus === 'approved'
      : syncConfig.enabled;
    if (!syncActive) {
      if (!useWorkerGate) setSyncStatus('local');
      return;
    }

    void runSync(false);

    const intervalMs = Math.max(15, data.settings.syncIntervalSec || 30) * 1000;
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void runSync(false);
      }
    }, intervalMs);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void runSync(false);
      }
    };
    const handleOnline = () => {
      void runSync(true);
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('online', handleOnline);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('online', handleOnline);
    };
  }, [
    useWorkerGate,
    gateStatus,
    syncConfig.enabled,
    syncConfig.gistId,
    syncConfig.token,
    data.settings.syncIntervalSec,
    runSync,
  ]);

  // Actions
  const toggleRoutine = useCallback(
    (childId: string, dateKey: string, routine: RoutineTemplate) => {
      mutate((prev, nowIso) => {
        const key = getRoutineCompletionKey(dateKey, childId, routine.id);
        const existing = prev.routineCompletions[key];
        const nextCompleted = !existing?.completed;
        return {
          ...prev,
          routineCompletions: {
            ...prev.routineCompletions,
            [key]: {
              key,
              date: dateKey,
              childId,
              routineId: routine.id,
              completed: nextCompleted,
              pointsAwarded: nextCompleted ? routine.points : 0,
              completedAt: nextCompleted ? nowIso : undefined,
              updatedAt: nowIso,
            },
          },
        };
      });
    },
    [mutate]
  );

  const toggleTask = useCallback(
    (taskId: string) => {
      mutate((prev, nowIso) => ({
        ...prev,
        tasks: prev.tasks.map((t) =>
          t.id === taskId
            ? {
                ...t,
                completed: !t.completed,
                completedAt: !t.completed ? nowIso : undefined,
                updatedAt: nowIso,
              }
            : t
        ),
      }));
    },
    [mutate]
  );

  const addTask = useCallback(
    (input: Omit<TodoTask, 'id' | 'completed' | 'completedAt' | 'updatedAt'>) => {
      mutate((prev, nowIso) => ({
        ...prev,
        tasks: [
          ...prev.tasks,
          { ...input, id: createId('tk'), completed: false, updatedAt: nowIso },
        ],
      }));
    },
    [mutate]
  );

  const updateTask = useCallback(
    (task: TodoTask) => {
      mutate((prev, nowIso) => ({
        ...prev,
        tasks: prev.tasks.map((t) => (t.id === task.id ? { ...task, updatedAt: nowIso } : t)),
      }));
    },
    [mutate]
  );

  const deleteTask = useCallback(
    (taskId: string) => {
      mutate((prev, nowIso) => ({
        ...prev,
        tasks: prev.tasks.filter((t) => t.id !== taskId),
        deletedIds: { ...prev.deletedIds, [taskId]: nowIso },
      }));
    },
    [mutate]
  );

  const addRoutine = useCallback(
    (input: Omit<RoutineTemplate, 'id' | 'updatedAt'>) => {
      mutate((prev, nowIso) => ({
        ...prev,
        routines: [...prev.routines, { ...input, id: createId('rt'), updatedAt: nowIso }],
      }));
    },
    [mutate]
  );

  const updateRoutine = useCallback(
    (routine: RoutineTemplate) => {
      mutate((prev, nowIso) => ({
        ...prev,
        routines: prev.routines.map((r) =>
          r.id === routine.id ? { ...routine, updatedAt: nowIso } : r
        ),
      }));
    },
    [mutate]
  );

  const deleteRoutine = useCallback(
    (routineId: string) => {
      mutate((prev, nowIso) => ({
        ...prev,
        routines: prev.routines.filter((r) => r.id !== routineId),
        deletedIds: { ...prev.deletedIds, [routineId]: nowIso },
      }));
    },
    [mutate]
  );

  const addTimetableSlot = useCallback(
    (input: Omit<TimetableSlot, 'id' | 'updatedAt'>) => {
      mutate((prev, nowIso) => ({
        ...prev,
        timetable: [...prev.timetable, { ...input, id: createId('tt'), updatedAt: nowIso }],
      }));
    },
    [mutate]
  );

  const updateTimetableSlot = useCallback(
    (slot: TimetableSlot) => {
      mutate((prev, nowIso) => ({
        ...prev,
        timetable: prev.timetable.map((s) =>
          s.id === slot.id ? { ...slot, updatedAt: nowIso } : s
        ),
      }));
    },
    [mutate]
  );

  const updateTimetableSlots = useCallback(
    (slots: TimetableSlot[]) => {
      if (slots.length === 0) return;
      const map = new Map(slots.map((s) => [s.id, s]));
      mutate((prev, nowIso) => ({
        ...prev,
        timetable: prev.timetable.map((s) => {
          const updated = map.get(s.id);
          return updated ? { ...updated, updatedAt: nowIso } : s;
        }),
      }));
    },
    [mutate]
  );

  const deleteTimetableSlot = useCallback(
    (slotId: string) => {
      mutate((prev, nowIso) => ({
        ...prev,
        timetable: prev.timetable.filter((s) => s.id !== slotId),
        deletedIds: { ...prev.deletedIds, [slotId]: nowIso },
      }));
    },
    [mutate]
  );

  const deleteTimetableSlots = useCallback(
    (slotIds: string[]) => {
      if (slotIds.length === 0) return;
      const idSet = new Set(slotIds);
      mutate((prev, nowIso) => {
        const nextDeleted = { ...prev.deletedIds };
        for (const id of slotIds) nextDeleted[id] = nowIso;
        return {
          ...prev,
          timetable: prev.timetable.filter((s) => !idSet.has(s.id)),
          deletedIds: nextDeleted,
        };
      });
    },
    [mutate]
  );

  const saveTimetableGroup = useCallback(
    (
      existingSlotIds: string[],
      entries: Omit<TimetableSlot, 'id' | 'updatedAt'>[]
    ) => {
      mutate((prev, nowIso) => {
        const existingIdSet = new Set(existingSlotIds);
        const existingSlots = prev.timetable.filter((s) => existingIdSet.has(s.id));
        const untouched = prev.timetable.filter((s) => !existingIdSet.has(s.id));

        const reusedIds = new Set<string>();
        const nextGroupSlots: TimetableSlot[] = entries.map((entry, idx) => {
          const match = existingSlots.find(
            (s) => s.dayOfWeek === entry.dayOfWeek && !reusedIds.has(s.id)
          );
          if (match) {
            reusedIds.add(match.id);
            return { ...match, ...entry, updatedAt: nowIso };
          }
          return {
            ...entry,
            id: `${createId('tt')}_${idx}`,
            updatedAt: nowIso,
          };
        });

        const nextDeleted = { ...prev.deletedIds };
        for (const old of existingSlots) {
          if (!reusedIds.has(old.id)) {
            nextDeleted[old.id] = nowIso;
          }
        }

        return {
          ...prev,
          timetable: [...untouched, ...nextGroupSlots],
          deletedIds: nextDeleted,
        };
      });
    },
    [mutate]
  );

  const addEvent = useCallback(
    (input: Omit<CalendarEvent, 'id' | 'updatedAt'>) => {
      mutate((prev, nowIso) => ({
        ...prev,
        events: [...prev.events, { ...input, id: createId('ev'), updatedAt: nowIso }],
      }));
    },
    [mutate]
  );

  const updateEvent = useCallback(
    (event: CalendarEvent) => {
      mutate((prev, nowIso) => ({
        ...prev,
        events: prev.events.map((e) =>
          e.id === event.id ? { ...event, updatedAt: nowIso } : e
        ),
      }));
    },
    [mutate]
  );

  const deleteEvent = useCallback(
    (eventId: string) => {
      mutate((prev, nowIso) => ({
        ...prev,
        events: prev.events.filter((e) => e.id !== eventId),
        deletedIds: { ...prev.deletedIds, [eventId]: nowIso },
      }));
    },
    [mutate]
  );

  const bulkDeleteScheduleItems = useCallback(
    (ids: {
      timetableIds: string[];
      eventIds: string[];
      routineIds: string[];
      taskIds: string[];
    }) => {
      const ttSet = new Set(ids.timetableIds);
      const evSet = new Set(ids.eventIds);
      const rtSet = new Set(ids.routineIds);
      const tkSet = new Set(ids.taskIds);
      if (ttSet.size + evSet.size + rtSet.size + tkSet.size === 0) return;

      mutate((prev, nowIso) => {
        const nextDeleted = { ...prev.deletedIds };
        for (const id of ttSet) nextDeleted[id] = nowIso;
        for (const id of evSet) nextDeleted[id] = nowIso;
        for (const id of rtSet) nextDeleted[id] = nowIso;
        for (const id of tkSet) nextDeleted[id] = nowIso;
        return {
          ...prev,
          timetable: prev.timetable.filter((s) => !ttSet.has(s.id)),
          events: prev.events.filter((e) => !evSet.has(e.id)),
          routines: prev.routines.filter((r) => !rtSet.has(r.id)),
          tasks: prev.tasks.filter((t) => !tkSet.has(t.id)),
          deletedIds: nextDeleted,
        };
      });
    },
    [mutate]
  );

  const addReward = useCallback(
    (input: Omit<RewardItem, 'id' | 'updatedAt'>) => {
      mutate((prev, nowIso) => ({
        ...prev,
        rewards: [...prev.rewards, { ...input, id: createId('rw'), updatedAt: nowIso }],
      }));
    },
    [mutate]
  );

  const updateReward = useCallback(
    (reward: RewardItem) => {
      mutate((prev, nowIso) => ({
        ...prev,
        rewards: prev.rewards.map((r) =>
          r.id === reward.id ? { ...reward, updatedAt: nowIso } : r
        ),
      }));
    },
    [mutate]
  );

  const deleteReward = useCallback(
    (rewardId: string) => {
      mutate((prev, nowIso) => ({
        ...prev,
        rewards: prev.rewards.filter((r) => r.id !== rewardId),
        deletedIds: { ...prev.deletedIds, [rewardId]: nowIso },
      }));
    },
    [mutate]
  );

  const requestReward = useCallback(
    (childId: string, reward: RewardItem) => {
      mutate((prev, nowIso) => {
        const log: PointLog = {
          id: createId('pl'),
          childId,
          delta: -Math.abs(reward.cost),
          reason: `보상 신청: ${reward.emoji} ${reward.title}`,
          type: 'redeem',
          status: 'pending',
          rewardId: reward.id,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        return {
          ...prev,
          pointLogs: [log, ...prev.pointLogs],
        };
      });
    },
    [mutate]
  );

  const resolveRewardRequest = useCallback(
    (logId: string, approved: boolean) => {
      mutate((prev, nowIso) => ({
        ...prev,
        pointLogs: prev.pointLogs.map((l) =>
          l.id === logId
            ? { ...l, status: approved ? 'approved' : 'rejected', updatedAt: nowIso }
            : l
        ),
      }));
    },
    [mutate]
  );

  const addManualPointLog = useCallback(
    (childId: string, delta: number, reason: string) => {
      mutate((prev, nowIso) => {
        const log: PointLog = {
          id: createId('pl'),
          childId,
          delta,
          reason,
          type: delta >= 0 ? 'bonus' : 'deduct',
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        return {
          ...prev,
          pointLogs: [log, ...prev.pointLogs],
        };
      });
    },
    [mutate]
  );

  const updateChildProfile = useCallback(
    (child: ChildProfile) => {
      mutate((prev, nowIso) => ({
        ...prev,
        settings: { ...prev.settings, updatedAt: nowIso },
        children: prev.children.map((c) => (c.id === child.id ? child : c)),
      }));
    },
    [mutate]
  );

  const updateSettings = useCallback(
    (partial: Partial<DashboardSettings>) => {
      mutate((prev, nowIso) => ({
        ...prev,
        settings: { ...prev.settings, ...partial, updatedAt: nowIso },
      }));
    },
    [mutate]
  );

  const addStickerFolder = useCallback(
    (name: string, emoji?: string): string => {
      const id = createId('sf');
      mutate((prev, nowIso) => {
        const folder: StickerFolder = {
          id,
          name: name.trim(),
          emoji: emoji?.trim() || '📁',
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        return {
          ...prev,
          stickerFolders: [...prev.stickerFolders, folder],
        };
      });
      return id;
    },
    [mutate]
  );

  const renameStickerFolder = useCallback(
    (folderId: string, name: string, emoji?: string) => {
      mutate((prev, nowIso) => ({
        ...prev,
        stickerFolders: prev.stickerFolders.map((f) =>
          f.id === folderId
            ? {
                ...f,
                name: name.trim() || f.name,
                emoji: emoji !== undefined ? emoji.trim() || '📁' : f.emoji,
                updatedAt: nowIso,
              }
            : f
        ),
      }));
    },
    [mutate]
  );

  const deleteStickerFolder = useCallback(
    (folderId: string) => {
      mutate((prev, nowIso) => ({
        ...prev,
        stickerFolders: prev.stickerFolders.filter((f) => f.id !== folderId),
        // Safely move stickers inside deleted folder to uncategorized
        stickers: prev.stickers.map((s) =>
          s.folderId === folderId
            ? { ...s, folderId: undefined, updatedAt: nowIso }
            : s
        ),
        deletedIds: { ...prev.deletedIds, [folderId]: nowIso },
      }));
    },
    [mutate]
  );

  const addStickers = useCallback(
    (items: { name: string; dataUrl: string }[], folderId?: string) => {
      if (items.length === 0) return;
      mutate((prev, nowIso) => {
        const added: CustomSticker[] = items.map((item, idx) => ({
          id: `${createId('st')}_${idx}`,
          name: item.name,
          folderId: folderId || undefined,
          dataUrl: item.dataUrl,
          createdAt: nowIso,
          updatedAt: nowIso,
        }));
        return {
          ...prev,
          stickers: [...prev.stickers, ...added],
        };
      });
    },
    [mutate]
  );

  const moveStickerToFolder = useCallback(
    (stickerId: string, folderId?: string) => {
      mutate((prev, nowIso) => ({
        ...prev,
        stickers: prev.stickers.map((s) =>
          s.id === stickerId
            ? { ...s, folderId: folderId || undefined, updatedAt: nowIso }
            : s
        ),
      }));
    },
    [mutate]
  );

  const deleteSticker = useCallback(
    (stickerId: string) => {
      mutate((prev, nowIso) => {
        const nextDeleted = { ...prev.deletedIds, [stickerId]: nowIso };
        const remainingPlaced: PlacedSticker[] = [];
        for (const p of prev.placedStickers) {
          if (p.stickerId === stickerId) {
            nextDeleted[p.id] = nowIso;
          } else {
            remainingPlaced.push(p);
          }
        }
        return {
          ...prev,
          stickers: prev.stickers.filter((s) => s.id !== stickerId),
          placedStickers: remainingPlaced,
          routines: prev.routines.map((r) =>
            r.stickerId === stickerId ? { ...r, stickerId: undefined, updatedAt: nowIso } : r
          ),
          tasks: prev.tasks.map((t) =>
            t.stickerId === stickerId ? { ...t, stickerId: undefined, updatedAt: nowIso } : t
          ),
          timetable: prev.timetable.map((s) =>
            s.stickerId === stickerId ? { ...s, stickerId: undefined, updatedAt: nowIso } : s
          ),
          events: prev.events.map((e) =>
            e.stickerId === stickerId ? { ...e, stickerId: undefined, updatedAt: nowIso } : e
          ),
          deletedIds: nextDeleted,
        };
      });
    },
    [mutate]
  );

  const setCompletionSticker = useCallback(
    (childId: string, date: string, stickerId: string | undefined) => {
      mutate((prev, nowIso) => {
        const deterministicId = `cs_${date}_${childId}`;
        const existingMatches = prev.placedStickers.filter(
          (p) => p.childId === childId && p.date === date
        );
        const nextDeleted = { ...prev.deletedIds };

        if (!stickerId) {
          for (const m of existingMatches) {
            nextDeleted[m.id] = nowIso;
          }
          return {
            ...prev,
            placedStickers: prev.placedStickers.filter(
              (p) => !(p.childId === childId && p.date === date)
            ),
            deletedIds: nextDeleted,
          };
        }

        // Remove any legacy duplicate ids for this (childId, date)
        for (const m of existingMatches) {
          if (m.id !== deterministicId) {
            nextDeleted[m.id] = nowIso;
          }
        }

        const entry: PlacedSticker = {
          id: deterministicId,
          childId,
          date,
          stickerId,
          createdAt: existingMatches[0]?.createdAt || nowIso,
          updatedAt: nowIso,
        };

        const withoutCurrent = prev.placedStickers.filter(
          (p) => !(p.childId === childId && p.date === date)
        );
        return {
          ...prev,
          placedStickers: [...withoutCurrent, entry],
          deletedIds: nextDeleted,
        };
      });
    },
    [mutate]
  );

  const placeSticker = useCallback(
    (childId: string, date: string, stickerId: string) => {
      mutate((prev, nowIso) => {
        const entry: PlacedSticker = {
          id: createId('ps'),
          childId,
          date,
          stickerId,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        return {
          ...prev,
          placedStickers: [...prev.placedStickers, entry],
        };
      });
    },
    [mutate]
  );

  const removePlacedSticker = useCallback(
    (placedId: string) => {
      mutate((prev, nowIso) => ({
        ...prev,
        placedStickers: prev.placedStickers.filter((p) => p.id !== placedId),
        deletedIds: { ...prev.deletedIds, [placedId]: nowIso },
      }));
    },
    [mutate]
  );

  const addTuitionPayment = useCallback(
    (input: Omit<TuitionPayment, 'id' | 'createdAt' | 'updatedAt'>) => {
      mutate((prev, nowIso) => ({
        ...prev,
        tuitionPayments: [
          ...(prev.tuitionPayments || []),
          {
            ...input,
            id: createId('tu'),
            createdAt: nowIso,
            updatedAt: nowIso,
          },
        ],
      }));
    },
    [mutate]
  );

  const updateTuitionPayment = useCallback(
    (payment: TuitionPayment) => {
      mutate((prev, nowIso) => ({
        ...prev,
        tuitionPayments: (prev.tuitionPayments || []).map((p) =>
          p.id === payment.id ? { ...payment, updatedAt: nowIso } : p
        ),
      }));
    },
    [mutate]
  );

  const deleteTuitionPayment = useCallback(
    (paymentId: string) => {
      mutate((prev, nowIso) => ({
        ...prev,
        tuitionPayments: (prev.tuitionPayments || []).filter((p) => p.id !== paymentId),
        deletedIds: { ...prev.deletedIds, [paymentId]: nowIso },
      }));
    },
    [mutate]
  );

  const purgeLegacySampleData = useCallback((): number => {
    const sampleSet = new Set(LEGACY_SAMPLE_IDS);
    const cur = dataRef.current;
    const count =
      cur.timetable.filter((s) => sampleSet.has(s.id)).length +
      cur.routines.filter((r) => sampleSet.has(r.id)).length +
      cur.tasks.filter((t) => sampleSet.has(t.id)).length +
      cur.events.filter((e) => sampleSet.has(e.id)).length +
      cur.rewards.filter((r) => sampleSet.has(r.id)).length +
      cur.pointLogs.filter((p) => sampleSet.has(p.id)).length;

    mutate((prev, nowIso) => {
      const nextDeleted = { ...prev.deletedIds };
      for (const id of LEGACY_SAMPLE_IDS) {
        nextDeleted[id] = nowIso;
      }
      return {
        ...prev,
        timetable: prev.timetable.filter((s) => !sampleSet.has(s.id)),
        routines: prev.routines.filter((r) => !sampleSet.has(r.id)),
        tasks: prev.tasks.filter((t) => !sampleSet.has(t.id)),
        events: prev.events.filter((e) => !sampleSet.has(e.id)),
        rewards: prev.rewards.filter((r) => !sampleSet.has(r.id)),
        pointLogs: prev.pointLogs.filter((p) => !sampleSet.has(p.id)),
        deletedIds: nextDeleted,
      };
    });
    return count;
  }, [mutate]);

  const resetToSampleData = useCallback(() => {
    const nowIso = new Date().toISOString();
    const prev = dataRef.current;
    const nextDeleted: Record<string, string> = { ...prev.deletedIds };
    for (const id of [
      ...prev.timetable.map((x) => x.id),
      ...prev.routines.map((x) => x.id),
      ...prev.tasks.map((x) => x.id),
      ...prev.events.map((x) => x.id),
      ...prev.rewards.map((x) => x.id),
      ...prev.pointLogs.map((x) => x.id),
      ...prev.placedStickers.map((x) => x.id),
      ...(prev.tuitionPayments || []).map((x) => x.id),
      ...LEGACY_SAMPLE_IDS,
    ]) {
      nextDeleted[id] = nowIso;
    }

    const base = createInitialSeedData();
    const fresh: DashboardData = {
      ...base,
      updatedAt: nowIso,
      settings: { ...prev.settings, updatedAt: nowIso },
      children: prev.children,
      stickerFolders: prev.stickerFolders,
      stickers: prev.stickers,
      deletedIds: nextDeleted,
    };
    mutationSeqRef.current += 1;
    dataRef.current = fresh;
    setData(fresh);
    saveLocalData(fresh);
    if (useWorkerGate && gateStatusRef.current === 'approved') {
      void pushToWorker(fresh).catch(() => {});
    } else if (configRef.current.enabled) {
      void pushToGist(configRef.current, fresh).catch(() => {});
    }
  }, [useWorkerGate]);

  const replaceAllData = useCallback(
    (nextData: DashboardData) => {
      const stamped = { ...nextData, updatedAt: new Date().toISOString() };
      mutationSeqRef.current += 1;
      dataRef.current = stamped;
      setData(stamped);
      saveLocalData(stamped);
      if (useWorkerGate && gateStatusRef.current === 'approved') {
        void pushToWorker(stamped).catch(() => {});
      } else if (configRef.current.enabled) {
        void pushToGist(configRef.current, stamped).catch(() => {});
      }
    },
    [useWorkerGate]
  );

  const applySyncConfig = useCallback(
    async (
      nextConfig: GistSyncConfig,
      strategy: 'pull-remote' | 'push-local' | 'merge' = 'pull-remote'
    ) => {
      configRef.current = nextConfig;
      setSyncConfig(nextConfig);
      saveSyncConfig(nextConfig);

      if (!nextConfig.enabled) {
        setSyncStatus('local');
        setSyncError(null);
        return;
      }

      setSyncStatus('syncing');
      setSyncError(null);
      try {
        if (strategy === 'push-local') {
          await pushToGist(nextConfig, dataRef.current);
        } else if (strategy === 'pull-remote') {
          const { data: remote } = await fetchFromGist(nextConfig);
          if (remote) {
            dataRef.current = remote;
            setData(remote);
            saveLocalData(remote);
          } else {
            await pushToGist(nextConfig, dataRef.current);
          }
        } else {
          const { data: remote } = await fetchFromGist(nextConfig);
          const localCur = dataRef.current;
          const merged =
            remote && localCur.updatedAt === DEFAULT_EPOCH
              ? remote
              : remote
                ? mergeDashboardData(localCur, remote)
                : localCur;
          dataRef.current = merged;
          setData(merged);
          saveLocalData(merged);
          if (!remote || JSON.stringify(remote) !== JSON.stringify(merged)) {
            await pushToGist(nextConfig, merged);
          }
        }
        setSyncStatus('synced');
        setLastSyncAt(new Date());
      } catch (err) {
        setSyncStatus('error');
        setSyncError(err instanceof Error ? err.message : '동기화 연결 실패');
        throw err;
      }
    },
    []
  );

  return {
    data,
    syncConfig,
    syncStatus,
    lastSyncAt,
    syncError,
    useWorkerGate,
    gateStatus,
    gateRole,
    gateDeviceName,
    pendingDeviceCount,
    setPendingDeviceCount,
    handleGateApproved,
    handleGateStatusChange,
    manualSync: () => runSync(true),
    applySyncConfig,
    toggleRoutine,
    toggleTask,
    addTask,
    updateTask,
    deleteTask,
    addRoutine,
    updateRoutine,
    deleteRoutine,
    addTimetableSlot,
    updateTimetableSlot,
    updateTimetableSlots,
    deleteTimetableSlot,
    deleteTimetableSlots,
    saveTimetableGroup,
    addEvent,
    updateEvent,
    deleteEvent,
    bulkDeleteScheduleItems,
    addReward,
    updateReward,
    deleteReward,
    requestReward,
    resolveRewardRequest,
    addManualPointLog,
    updateChildProfile,
    updateSettings,
    addStickerFolder,
    renameStickerFolder,
    deleteStickerFolder,
    addStickers,
    moveStickerToFolder,
    deleteSticker,
    setCompletionSticker,
    placeSticker,
    removePlacedSticker,
    addTuitionPayment,
    updateTuitionPayment,
    deleteTuitionPayment,
    purgeLegacySampleData,
    resetToSampleData,
    replaceAllData,
  };
}
