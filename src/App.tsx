import React, { useEffect, useState } from 'react';
import {
  CalendarDays,
  CheckSquare,
  Clock,
  Cloud,
  CloudOff,
  Gift,
  Lock,
  Maximize2,
  Minimize2,
  RefreshCw,
  Users,
} from 'lucide-react';
import { useDashboardStore } from './hooks/useDashboardStore';
import { CHILD_COLOR_THEMES } from './types/dashboard';
import { formatClock, formatKoreanDate, toDateKey } from './utils/date';
import { TodayDashboard } from './components/TodayDashboard';
import { ScheduleView } from './components/ScheduleView';
import { TimetableView } from './components/TimetableView';
import { RewardsView } from './components/RewardsView';
import { PinModal } from './components/PinModal';
import { ParentPanel } from './components/ParentPanel';
import { StickerPickerModal } from './components/StickerPickerModal';
import { ChildAvatar } from './components/ChildAvatar';
import { decodeSetupCode } from './services/gistSync';
import { getDailyItemsForChild, getRoutineCompletionKey } from './utils/points';
import { RoutineTemplate } from './types/dashboard';

type MainTab = 'today' | 'schedule' | 'timetable' | 'rewards';

const SELECTED_CHILD_STORAGE_KEY = 'kids_dashboard_selected_child_v1';

export default function App() {
  const store = useDashboardStore();
  const { data, syncConfig, syncStatus } = store;

  const [now, setNow] = useState<Date>(() => new Date());
  const todayKey = toDateKey(now);

  const [activeTab, setActiveTab] = useState<MainTab>('today');
  const [selectedChildId, setSelectedChildId] = useState<string | 'both'>(() => {
    try {
      const saved = localStorage.getItem(SELECTED_CHILD_STORAGE_KEY);
      if (saved) return saved;
    } catch {
      // ignore
    }
    // Default to 'both' on tablet/desktop wide screens, first child on phone
    return typeof window !== 'undefined' && window.innerWidth >= 768
      ? 'both'
      : 'child_1';
  });

  const [showPinModal, setShowPinModal] = useState(false);
  const [parentMode, setParentMode] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [pendingSetupCode, setPendingSetupCode] = useState<string | null>(null);
  const [completionStickerTarget, setCompletionStickerTarget] = useState<{
    childId: string;
    dateKey: string;
  } | null>(null);

  const maybeOpenStickerOnComplete = (childId: string, dateKey: string) => {
    if (data.stickers.length === 0) return;
    const alreadyHas = data.placedStickers.some(
      (p) => p.childId === childId && p.date === dateKey
    );
    if (!alreadyHas) {
      setCompletionStickerTarget({ childId, dateKey });
    }
  };

  const handleToggleRoutine = (
    childId: string,
    dateKey: string,
    routine: RoutineTemplate
  ) => {
    const key = getRoutineCompletionKey(dateKey, childId, routine.id);
    const wasCompleted = Boolean(data.routineCompletions[key]?.completed);
    const dailyBefore = getDailyItemsForChild(data, childId, dateKey);
    store.toggleRoutine(childId, dateKey, routine);
    if (
      !wasCompleted &&
      dailyBefore.totalCount > 0 &&
      dailyBefore.completedCount + 1 === dailyBefore.totalCount
    ) {
      maybeOpenStickerOnComplete(childId, dateKey);
    }
  };

  const handleToggleTask = (taskId: string) => {
    const target = data.tasks.find((t) => t.id === taskId);
    const wasCompleted = Boolean(target?.completed);
    const dailyBefore = target
      ? getDailyItemsForChild(data, target.childId, target.date)
      : null;
    store.toggleTask(taskId);
    if (
      target &&
      !wasCompleted &&
      dailyBefore &&
      dailyBefore.totalCount > 0 &&
      dailyBefore.completedCount + 1 === dailyBefore.totalCount
    ) {
      maybeOpenStickerOnComplete(target.childId, target.date);
    }
  };

  // Live clock & automatic midnight rollover for SM-T380 always-on display
  useEffect(() => {
    const id = window.setInterval(() => {
      setNow(new Date());
    }, 15_000);
    return () => window.clearInterval(id);
  }, []);

  // Persist selected child per device (SM-T380 = 'both', iPhone XS = child_1 or child_2)
  useEffect(() => {
    try {
      localStorage.setItem(SELECTED_CHILD_STORAGE_KEY, selectedChildId);
    } catch {
      // ignore
    }
  }, [selectedChildId]);

  // Ensure selectedChildId is valid when children list changes
  useEffect(() => {
    if (selectedChildId === 'both') return;
    const exists = data.children.some((c) => c.id === selectedChildId);
    if (!exists && data.children[0]) {
      setSelectedChildId(data.children[0].id);
    }
  }, [data.children, selectedChildId]);

  // Detect one-click #setup=... hash link for easy setup on SM-T380 / iPhone XS
  useEffect(() => {
    const hash = window.location.hash;
    if (hash && hash.startsWith('#setup=')) {
      const raw = decodeURIComponent(hash.slice('#setup='.length));
      if (decodeSetupCode(raw)) {
        setPendingSetupCode(raw);
      }
      // Clean hash from URL immediately so token doesn't stay in address bar
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  }, []);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Some mobile browsers (iOS Safari) do not support Fullscreen API
    }
  };

  const applyPendingSetup = async () => {
    if (!pendingSetupCode) return;
    const cfg = decodeSetupCode(pendingSetupCode);
    if (!cfg) {
      setPendingSetupCode(null);
      return;
    }
    try {
      await store.applySyncConfig(cfg, 'pull-remote');
    } catch {
      // error is shown in sync status
    } finally {
      setPendingSetupCode(null);
    }
  };

  const pendingRewardCount = data.pointLogs.filter(
    (l) => l.type === 'redeem' && l.status === 'pending'
  ).length;

  if (parentMode) {
    return (
      <ParentPanel
        data={data}
        todayKey={todayKey}
        syncConfig={syncConfig}
        syncStatus={syncStatus}
        syncError={store.syncError}
        onExit={() => setParentMode(false)}
        onManualSync={store.manualSync}
        onApplySyncConfig={store.applySyncConfig}
        onAddTask={store.addTask}
        onUpdateTask={store.updateTask}
        onDeleteTask={store.deleteTask}
        onAddRoutine={store.addRoutine}
        onUpdateRoutine={store.updateRoutine}
        onDeleteRoutine={store.deleteRoutine}
        onAddTimetableSlot={store.addTimetableSlot}
        onUpdateTimetableSlot={store.updateTimetableSlot}
        onUpdateTimetableSlots={store.updateTimetableSlots}
        onDeleteTimetableSlot={store.deleteTimetableSlot}
        onToggleRoutine={store.toggleRoutine}
        onToggleTask={store.toggleTask}
        onAddEvent={store.addEvent}
        onUpdateEvent={store.updateEvent}
        onDeleteEvent={store.deleteEvent}
        onAddReward={store.addReward}
        onDeleteReward={store.deleteReward}
        onResolveRewardRequest={store.resolveRewardRequest}
        onAddManualPointLog={store.addManualPointLog}
        onUpdateChildProfile={store.updateChildProfile}
        onUpdateSettings={store.updateSettings}
        onAddStickerFolder={store.addStickerFolder}
        onRenameStickerFolder={store.renameStickerFolder}
        onDeleteStickerFolder={store.deleteStickerFolder}
        onAddStickers={store.addStickers}
        onMoveStickerToFolder={store.moveStickerToFolder}
        onDeleteSticker={store.deleteSticker}
        onResetSampleData={store.resetToSampleData}
        onReplaceAllData={store.replaceAllData}
      />
    );
  }

  const navItems: { id: MainTab; label: string; icon: React.ReactNode }[] = [
    { id: 'today', label: '오늘', icon: <CheckSquare className="w-4 h-4" /> },
    { id: 'schedule', label: '일정', icon: <CalendarDays className="w-4 h-4" /> },
    { id: 'timetable', label: '시간표', icon: <Clock className="w-4 h-4" /> },
    { id: 'rewards', label: '포인트', icon: <Gift className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col pb-20 md:pb-6">
      {/* Top Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200 safe-top">
        <div className="max-w-7xl mx-auto px-3 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2">
          {/* Brand + Live Date/Time */}
          <div className="flex items-center gap-3">
            <div>
              <h1 className="text-sm sm:text-base font-extrabold text-slate-900 leading-tight">
                {data.settings.familyTitle}
              </h1>
              <div className="text-[11px] sm:text-xs font-medium text-slate-500 flex items-center gap-1.5">
                <span>{formatKoreanDate(todayKey)}</span>
                <span className="text-slate-300">·</span>
                <span className="font-bold text-slate-700 tabular-nums">
                  {formatClock(now)}
                </span>
              </div>
            </div>
          </div>

          {/* Desktop / Tablet Nav Tabs */}
          <nav className="hidden md:flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
                  activeTab === item.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {item.icon}
                {item.label}
              </button>
            ))}
          </nav>

          {/* Right Controls: Sync, Fullscreen (tablet/desktop), Parent Mode */}
          <div className="flex items-center gap-1.5">
            {syncConfig.enabled ? (
              <button
                type="button"
                onClick={() => void store.manualSync()}
                title={store.syncError || 'GitHub Gist 동기화'}
                className={`px-2.5 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 transition-colors ${
                  syncStatus === 'error'
                    ? 'bg-rose-50 border-rose-200 text-rose-700'
                    : syncStatus === 'offline'
                      ? 'bg-amber-50 border-amber-200 text-amber-700'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                }`}
              >
                {syncStatus === 'syncing' ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : syncStatus === 'offline' || syncStatus === 'error' ? (
                  <CloudOff className="w-3.5 h-3.5" />
                ) : (
                  <Cloud className="w-3.5 h-3.5" />
                )}
                <span className="hidden sm:inline">
                  {syncStatus === 'syncing'
                    ? '동기화'
                    : syncStatus === 'error'
                      ? '오류'
                      : syncStatus === 'offline'
                        ? '오프라인'
                        : '동기화됨'}
                </span>
              </button>
            ) : (
              <span className="hidden sm:inline-flex items-center px-2.5 py-1.5 rounded-xl bg-slate-100 text-slate-500 text-[11px] font-semibold">
                로컬 모드
              </span>
            )}

            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              className="hidden md:inline-flex p-2 rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-50"
              title="전체화면 전환 (SM-T380 거치용)"
              aria-label="전체화면 전환"
            >
              {isFullscreen ? (
                <Minimize2 className="w-4 h-4" />
              ) : (
                <Maximize2 className="w-4 h-4" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setShowPinModal(true)}
              className="relative px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>부모 모드</span>
              {pendingRewardCount > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">
                  {pendingRewardCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Child Switcher Bar */}
        <div className="max-w-7xl mx-auto px-3 sm:px-5 pb-2.5 flex items-center gap-1.5 overflow-x-auto">
          {data.children.map((child) => {
            const active = selectedChildId === child.id;
            const theme = CHILD_COLOR_THEMES[child.color];
            return (
              <button
                key={child.id}
                type="button"
                onClick={() => setSelectedChildId(child.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 border shrink-0 transition-colors ${
                  active
                    ? `${theme.pillActive} border-transparent`
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <ChildAvatar child={child} size="sm" />
                <span>{child.name}</span>
              </button>
            );
          })}

          {data.children.length > 1 && (
            <button
              type="button"
              onClick={() => setSelectedChildId('both')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 border shrink-0 transition-colors ${
                selectedChildId === 'both'
                  ? 'bg-slate-800 text-white border-transparent shadow-sm'
                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>둘 다 보기</span>
            </button>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-5 pt-4">
        {activeTab === 'today' && (
          <TodayDashboard
            data={data}
            todayKey={todayKey}
            now={now}
            selectedChildId={selectedChildId}
            onToggleRoutine={handleToggleRoutine}
            onToggleTask={handleToggleTask}
            onOpenRewards={(childId) => {
              setSelectedChildId(childId);
              setActiveTab('rewards');
            }}
            onOpenCompletionSticker={(childId, dateKey) =>
              setCompletionStickerTarget({ childId, dateKey })
            }
          />
        )}

        {activeTab === 'schedule' && (
          <ScheduleView
            data={data}
            todayKey={todayKey}
            selectedChildId={selectedChildId}
            onToggleRoutine={handleToggleRoutine}
            onToggleTask={handleToggleTask}
            onOpenCompletionSticker={(childId, dateKey) =>
              setCompletionStickerTarget({ childId, dateKey })
            }
          />
        )}

        {activeTab === 'timetable' && (
          <TimetableView
            data={data}
            todayKey={todayKey}
            selectedChildId={selectedChildId}
          />
        )}

        {activeTab === 'rewards' && (
          <RewardsView
            data={data}
            todayKey={todayKey}
            selectedChildId={selectedChildId}
            onSelectChild={(cid) => setSelectedChildId(cid)}
            onRequestReward={store.requestReward}
          />
        )}
      </main>

      {/* Mobile Bottom Tab Navigation (iPhone XS) */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur border-t border-slate-200 safe-bottom">
        <div className="grid grid-cols-4 px-2 py-1.5">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[11px] font-bold transition-colors ${
                  active ? 'text-indigo-600 bg-indigo-50/70' : 'text-slate-500'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Completion Sticker Picker Modal (Kids choose when 100% done!) */}
      {completionStickerTarget && (
        <StickerPickerModal
          title={`${
            data.children.find((c) => c.id === completionStickerTarget.childId)?.name ||
            '아이'
          }의 완료 스티커`}
          folders={data.stickerFolders}
          stickers={data.stickers}
          selectedStickerId={
            data.placedStickers.find(
              (p) =>
                p.childId === completionStickerTarget.childId &&
                p.date === completionStickerTarget.dateKey
            )?.stickerId
          }
          onSelect={(stickerId) =>
            store.setCompletionSticker(
              completionStickerTarget.childId,
              completionStickerTarget.dateKey,
              stickerId
            )
          }
          onClose={() => setCompletionStickerTarget(null)}
        />
      )}

      {/* Parent PIN Modal */}
      {showPinModal && (
        <PinModal
          expectedPin={data.settings.parentPin}
          onSuccess={() => {
            setShowPinModal(false);
            setParentMode(true);
          }}
          onClose={() => setShowPinModal(false)}
        />
      )}

      {/* One-Click Setup Link Confirmation Modal */}
      {pendingSetupCode && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-xl space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              가족 플래너 동기화 연결
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              공유된 설정 링크가 감지되었습니다. 이 기기를 가족 GitHub Gist에 연결하고
              최신 데이터를 불러올까요?
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setPendingSetupCode(null)}
                className="flex-1 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600"
              >
                취소
              </button>
              <button
                type="button"
                onClick={() => void applyPendingSetup()}
                className="flex-1 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-bold"
              >
                연결하기
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
