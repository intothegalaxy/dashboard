import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Check,
  Clock,
  Cloud,
  Copy,
  Download,
  FolderPlus,
  Gift,
  ImagePlus,
  ListTodo,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  Settings,
  Smartphone,
  Sticker,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  CHILD_COLOR_THEMES,
  ChildColorKey,
  ChildProfile,
  DashboardData,
  EVENT_CATEGORY_META,
  EventCategory,
  GistSyncConfig,
  ITEM_COLOR_KEYS,
  ITEM_COLOR_THEMES,
  ItemColorKey,
  RewardItem,
  RoutineTemplate,
  SyncStatus,
  TASK_CATEGORY_META,
  TIMETABLE_CATEGORY_META,
  TaskCategory,
  TimetableCategory,
  TimetableSlot,
  TodoTask,
  CalendarEvent,
} from '../types/dashboard';
import { DAY_LABELS, WEEK_ORDER_MON_FIRST, timeToMinutes } from '../utils/date';
import {
  DEFAULT_GIST_FILENAME,
  createSecretGist,
  decodeSetupCode,
  encodeSetupCode,
  normalizeDashboardData,
} from '../services/gistSync';
import { calculateChildPoints } from '../utils/points';
import {
  convertFileToStaticSticker,
  estimateStickerBytes,
} from '../utils/stickerConverter';
import { TimetableView } from './TimetableView';
import { ScheduleView } from './ScheduleView';
import { ChildAvatar } from './ChildAvatar';

type AdminTab = 'tasks' | 'timetable' | 'events' | 'rewards' | 'stickers' | 'settings';

interface ParentPanelProps {
  data: DashboardData;
  todayKey: string;
  syncConfig: GistSyncConfig;
  syncStatus: SyncStatus;
  syncError: string | null;
  onExit: () => void;
  onManualSync: () => Promise<void>;
  onApplySyncConfig: (
    cfg: GistSyncConfig,
    strategy: 'pull-remote' | 'push-local' | 'merge'
  ) => Promise<void>;
  onAddTask: (input: Omit<TodoTask, 'id' | 'completed' | 'completedAt' | 'updatedAt'>) => void;
  onUpdateTask: (task: TodoTask) => void;
  onDeleteTask: (id: string) => void;
  onAddRoutine: (input: Omit<RoutineTemplate, 'id' | 'updatedAt'>) => void;
  onUpdateRoutine: (r: RoutineTemplate) => void;
  onDeleteRoutine: (id: string) => void;
  onAddTimetableSlot: (input: Omit<TimetableSlot, 'id' | 'updatedAt'>) => void;
  onUpdateTimetableSlot: (slot: TimetableSlot) => void;
  onUpdateTimetableSlots: (slots: TimetableSlot[]) => void;
  onDeleteTimetableSlot: (id: string) => void;
  onToggleRoutine: (childId: string, dateKey: string, routine: RoutineTemplate) => void;
  onToggleTask: (taskId: string) => void;
  onAddEvent: (input: Omit<CalendarEvent, 'id' | 'updatedAt'>) => void;
  onUpdateEvent: (event: CalendarEvent) => void;
  onDeleteEvent: (id: string) => void;
  onAddReward: (input: Omit<RewardItem, 'id' | 'updatedAt'>) => void;
  onDeleteReward: (id: string) => void;
  onResolveRewardRequest: (logId: string, approved: boolean) => void;
  onAddManualPointLog: (childId: string, delta: number, reason: string) => void;
  onUpdateChildProfile: (child: ChildProfile) => void;
  onUpdateSettings: (partial: Partial<DashboardData['settings']>) => void;
  onAddStickerFolder: (name: string, emoji?: string) => string;
  onRenameStickerFolder: (folderId: string, name: string, emoji?: string) => void;
  onDeleteStickerFolder: (folderId: string) => void;
  onAddStickers: (items: { name: string; dataUrl: string }[], folderId?: string) => void;
  onMoveStickerToFolder: (stickerId: string, folderId?: string) => void;
  onDeleteSticker: (id: string) => void;
  onResetSampleData: () => void;
  onReplaceAllData: (next: DashboardData) => void;
}

export const ParentPanel: React.FC<ParentPanelProps> = (props) => {
  const { data, todayKey, onExit } = props;
  const [tab, setTab] = useState<AdminTab>('tasks');

  // --- Tasks & Routines form state ---
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [taskChild, setTaskChild] = useState(data.children[0]?.id || 'child_1');
  const [taskDate, setTaskDate] = useState(todayKey);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskCat, setTaskCat] = useState<TaskCategory>('study');
  const [taskPoints, setTaskPoints] = useState(15);
  const [taskTime, setTaskTime] = useState('');
  const [taskColor, setTaskColor] = useState<ItemColorKey | undefined>(undefined);

  const [editingRoutineId, setEditingRoutineId] = useState<string | null>(null);
  const [rtChild, setRtChild] = useState<string>('all');
  const [rtTitle, setRtTitle] = useState('');
  const [rtCat, setRtCat] = useState<TaskCategory>('habit');
  const [rtPoints, setRtPoints] = useState(10);
  const [rtDays, setRtDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [rtTime, setRtTime] = useState('');
  const [rtColor, setRtColor] = useState<ItemColorKey | undefined>(undefined);

  // --- Timetable form state ---
  const [editingTimetableId, setEditingTimetableId] = useState<string | null>(null);
  const [ttBatchEdit, setTtBatchEdit] = useState(false);
  const [ttChild, setTtChild] = useState<string>(data.children[0]?.id || 'child_1');
  const [ttDays, setTtDays] = useState<number[]>([1, 3, 5]);
  const [ttStart, setTtStart] = useState('15:00');
  const [ttEnd, setTtEnd] = useState('16:30');
  const [ttTitle, setTtTitle] = useState('');
  const [ttLocation, setTtLocation] = useState('');
  const [ttCat, setTtCat] = useState<TimetableCategory>('academy');
  const [ttColor, setTtColor] = useState<ItemColorKey | undefined>(undefined);
  const [ttFilterChild, setTtFilterChild] = useState<string>('all');

  // --- Event form state ---
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [evPreviewChild, setEvPreviewChild] = useState<string>('all');
  const [evScope, setEvScope] = useState<string>('family');
  const [evTitle, setEvTitle] = useState('');
  const [evDate, setEvDate] = useState(todayKey);
  const [evEndDate, setEvEndDate] = useState('');
  const [evStart, setEvStart] = useState('');
  const [evEnd, setEvEnd] = useState('');
  const [evCat, setEvCat] = useState<EventCategory>('family');
  const [evMemo, setEvMemo] = useState('');
  const [evColor, setEvColor] = useState<ItemColorKey | undefined>(undefined);

  const resetTaskForm = () => {
    setEditingTaskId(null);
    setTaskTitle('');
    setTaskTime('');
    setTaskColor(undefined);
  };

  const resetRoutineForm = () => {
    setEditingRoutineId(null);
    setRtTitle('');
    setRtTime('');
    setRtColor(undefined);
  };

  const resetTimetableForm = () => {
    setEditingTimetableId(null);
    setTtBatchEdit(false);
    setTtTitle('');
    setTtLocation('');
    setTtColor(undefined);
  };

  // Sibling timetable slots with same childId + original title (for batch editing)
  const editingTimetableOrig = editingTimetableId
    ? data.timetable.find((s) => s.id === editingTimetableId)
    : undefined;
  const matchingSiblingSlots = editingTimetableOrig
    ? data.timetable
        .filter(
          (s) =>
            s.childId === editingTimetableOrig.childId &&
            s.title === editingTimetableOrig.title
        )
        .sort((a, b) => a.dayOfWeek - b.dayOfWeek)
    : [];

  // Live timetable overlap detection
  const ttStartMin = timeToMinutes(ttStart);
  const ttEndMin = timeToMinutes(ttEnd);
  const ttInvalidRange = ttStartMin >= ttEndMin;
  const ttTargetDays =
    editingTimetableId && ttBatchEdit && matchingSiblingSlots.length > 1
      ? matchingSiblingSlots.map((s) => s.dayOfWeek)
      : ttDays;
  const ttIgnoredIds = new Set(
    editingTimetableId
      ? ttBatchEdit && matchingSiblingSlots.length > 1
        ? matchingSiblingSlots.map((s) => s.id)
        : [editingTimetableId]
      : []
  );
  const timetableConflicts = ttInvalidRange
    ? []
    : data.timetable.filter((slot) => {
        if (ttIgnoredIds.has(slot.id)) return false;
        if (!ttTargetDays.includes(slot.dayOfWeek)) return false;
        const childOverlaps =
          ttChild === 'all' || slot.childId === 'all' || slot.childId === ttChild;
        if (!childOverlaps) return false;
        const sMin = timeToMinutes(slot.startTime);
        const eMin = timeToMinutes(slot.endTime);
        return ttStartMin < eMin && ttEndMin > sMin;
      });

  const resetEventForm = () => {
    setEditingEventId(null);
    setEvTitle('');
    setEvMemo('');
    setEvEndDate('');
    setEvStart('');
    setEvEnd('');
    setEvColor(undefined);
  };

  const renderColorPicker = (
    selected: ItemColorKey | undefined,
    onSelect: (c: ItemColorKey | undefined) => void
  ) => (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold text-slate-500">
          카드 색상 (10가지)
        </span>
        {selected && (
          <button
            type="button"
            onClick={() => onSelect(undefined)}
            className="text-[11px] font-semibold text-slate-400 hover:text-slate-600"
          >
            기본색으로
          </button>
        )}
      </div>
      <div className="flex items-center gap-1.5 flex-wrap">
        {ITEM_COLOR_KEYS.map((ck) => {
          const theme = ITEM_COLOR_THEMES[ck];
          const active = selected === ck;
          return (
            <button
              key={ck}
              type="button"
              onClick={() => onSelect(active ? undefined : ck)}
              title={theme.label}
              aria-label={theme.label}
              className={`w-6 h-6 rounded-full ${theme.swatch} transition-transform ${
                active
                  ? 'ring-2 ring-offset-2 ring-slate-900 scale-110'
                  : 'opacity-80 hover:opacity-100'
              }`}
            />
          );
        })}
      </div>
    </div>
  );

  // --- Rewards & Points form state ---
  const [ptChild, setPtChild] = useState(data.children[0]?.id || 'child_1');
  const [ptDelta, setPtDelta] = useState(20);
  const [ptReason, setPtReason] = useState('');

  const [rwTitle, setRwTitle] = useState('');
  const [rwDesc, setRwDesc] = useState('');
  const [rwCost, setRwCost] = useState(100);
  const [rwEmoji, setRwEmoji] = useState('🎁');

  // --- Settings & Gist Sync state ---
  const [familyTitle, setFamilyTitle] = useState(data.settings.familyTitle);
  const [newPin, setNewPin] = useState(data.settings.parentPin);
  const [syncInterval, setSyncInterval] = useState(data.settings.syncIntervalSec || 30);

  const [tokenInput, setTokenInput] = useState(props.syncConfig.token);
  const [gistIdInput, setGistIdInput] = useState(props.syncConfig.gistId);
  const [pasteCode, setPasteCode] = useState('');
  const [busyMsg, setBusyMsg] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isDraggingSticker, setIsDraggingSticker] = useState(false);

  // --- Sticker folder state ---
  const [selectedFolderFilter, setSelectedFolderFilter] = useState<string>('all'); // 'all' | 'uncategorized' | folderId
  const [uploadFolderId, setUploadFolderId] = useState<string>('');
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderEmoji, setNewFolderEmoji] = useState('📁');
  const [editingFolderId, setEditingFolderId] = useState<string | null>(null);
  const [editingFolderName, setEditingFolderName] = useState('');

  const effectiveUploadFolderId =
    selectedFolderFilter !== 'all' && selectedFolderFilter !== 'uncategorized'
      ? selectedFolderFilter
      : uploadFolderId || undefined;

  const handleStickerFiles = async (files: FileList | File[]) => {
    const fileArr = Array.from(files).filter((f) => f.type.startsWith('image/'));
    if (fileArr.length === 0) {
      showNotice('이미지 파일(GIF, WebP, PNG, JPG)을 선택해 주세요.');
      return;
    }
    setBusyMsg(`스티커 ${fileArr.length}개 정적 이미지로 변환 중...`);
    try {
      const converted: { name: string; dataUrl: string }[] = [];
      for (const file of fileArr) {
        try {
          const item = await convertFileToStaticSticker(file, 192);
          converted.push(item);
        } catch {
          // Skip unreadable files
        }
      }
      if (converted.length > 0) {
        props.onAddStickers(converted, effectiveUploadFolderId);
        const targetFolderName = effectiveUploadFolderId
          ? data.stickerFolders.find((f) => f.id === effectiveUploadFolderId)?.name
          : null;
        showNotice(
          targetFolderName
            ? `[${targetFolderName}] 폴더에 정적 스티커 ${converted.length}개가 추가되었습니다!`
            : `정적 스티커 ${converted.length}개가 추가되었습니다!`
        );
      } else {
        showNotice('변환할 수 있는 이미지가 없습니다.');
      }
    } finally {
      setBusyMsg(null);
    }
  };

  const showNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 3500);
  };

  const pendingRequests = data.pointLogs.filter(
    (l) => l.type === 'redeem' && l.status === 'pending'
  );

  const toggleDayInList = (list: number[], day: number) =>
    list.includes(day) ? list.filter((d) => d !== day) : [...list, day];

  const handleCreateGist = async () => {
    if (!tokenInput.trim()) {
      showNotice('먼저 GitHub Personal Access Token을 입력해 주세요.');
      return;
    }
    setBusyMsg('비밀 Gist 생성 중...');
    try {
      const { gistId } = await createSecretGist(
        tokenInput.trim(),
        data,
        DEFAULT_GIST_FILENAME
      );
      setGistIdInput(gistId);
      await props.onApplySyncConfig(
        {
          enabled: true,
          token: tokenInput.trim(),
          gistId,
          filename: DEFAULT_GIST_FILENAME,
        },
        'push-local'
      );
      showNotice('새 비밀 Gist가 생성되어 동기화가 시작되었습니다!');
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Gist 생성 실패');
    } finally {
      setBusyMsg(null);
    }
  };

  const handleConnectExistingGist = async (strategy: 'pull-remote' | 'merge') => {
    if (!tokenInput.trim() || !gistIdInput.trim()) {
      showNotice('GitHub 토큰과 Gist ID를 모두 입력해 주세요.');
      return;
    }
    setBusyMsg('Gist 연결 중...');
    try {
      await props.onApplySyncConfig(
        {
          enabled: true,
          token: tokenInput.trim(),
          gistId: gistIdInput.trim(),
          filename: DEFAULT_GIST_FILENAME,
        },
        strategy
      );
      showNotice('GitHub Gist와 성공적으로 연결되었습니다!');
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Gist 연결 실패');
    } finally {
      setBusyMsg(null);
    }
  };

  const handleApplyPastedCode = async () => {
    const decoded = decodeSetupCode(pasteCode);
    if (!decoded) {
      showNotice('올바른 기기 연결 코드가 아닙니다.');
      return;
    }
    setTokenInput(decoded.token);
    setGistIdInput(decoded.gistId);
    setBusyMsg('기기 연결 코드 적용 중...');
    try {
      await props.onApplySyncConfig(decoded, 'pull-remote');
      setPasteCode('');
      showNotice('연결 완료! 클라우드 데이터를 불러왔습니다.');
    } catch (err) {
      showNotice(err instanceof Error ? err.message : '연결 실패');
    } finally {
      setBusyMsg(null);
    }
  };

  const handleCopySetupCode = async (asLink: boolean) => {
    if (!props.syncConfig.enabled) return;
    const code = encodeSetupCode(props.syncConfig);
    const text = asLink
      ? `${window.location.origin}${window.location.pathname}#setup=${encodeURIComponent(code)}`
      : code;
    try {
      await navigator.clipboard.writeText(text);
      showNotice(
        asLink
          ? '원클릭 기기 연결 링크가 복사되었습니다. (토큰 포함 — 가족끼리만 공유하세요)'
          : '기기 연결 코드가 복사되었습니다.'
      );
    } catch {
      showNotice('복사에 실패했습니다. 직접 선택해 복사해 주세요.');
    }
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `family-planner-backup-${todayKey}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        props.onReplaceAllData(normalizeDashboardData(parsed));
        showNotice('백업 파일을 불러왔습니다.');
      } catch {
        showNotice('유효한 JSON 백업 파일이 아닙니다.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const tabs: { id: AdminTab; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'tasks', label: '할 일·루틴', icon: <ListTodo className="w-4 h-4" /> },
    { id: 'timetable', label: '시간표', icon: <Clock className="w-4 h-4" /> },
    { id: 'events', label: '일정', icon: <Calendar className="w-4 h-4" /> },
    {
      id: 'rewards',
      label: '포인트·보상',
      icon: <Gift className="w-4 h-4" />,
      badge: pendingRequests.length || undefined,
    },
    {
      id: 'stickers',
      label: '스티커',
      icon: <Sticker className="w-4 h-4" />,
    },
    { id: 'settings', label: '설정·동기화', icon: <Settings className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-screen bg-slate-50 pb-10">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-slate-900 text-white safe-top shadow no-print">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onExit}
              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold inline-flex items-center gap-1.5"
            >
              <ArrowLeft className="w-4 h-4" />
              아이 화면으로
            </button>
            <h1 className="text-sm sm:text-base font-bold">부모 관리 모드</h1>
          </div>
          {props.syncConfig.enabled && (
            <button
              type="button"
              onClick={() => void props.onManualSync()}
              className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-bold inline-flex items-center gap-1.5"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${props.syncStatus === 'syncing' ? 'animate-spin' : ''}`}
              />
              지금 동기화
            </button>
          )}
        </div>

        {/* Sub-tab bar */}
        <div className="max-w-5xl mx-auto px-4 pb-2 flex gap-1.5 overflow-x-auto">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 shrink-0 transition-colors ${
                tab === t.id
                  ? 'bg-white text-slate-900'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              {t.icon}
              {t.label}
              {t.badge ? (
                <span className="px-1.5 py-0.2 rounded-full bg-rose-500 text-white text-[10px]">
                  {t.badge}
                </span>
              ) : null}
            </button>
          ))}
        </div>
      </header>

      {/* Notice toast */}
      {(notice || busyMsg) && (
        <div className="max-w-5xl mx-auto px-4 pt-3 no-print">
          <div className="p-3 rounded-xl bg-indigo-600 text-white text-xs font-semibold flex items-center justify-between">
            <span>{busyMsg || notice}</span>
          </div>
        </div>
      )}

      <main className="max-w-5xl mx-auto px-4 pt-4 space-y-5">
        {/* ================= TAB 1: TASKS & ROUTINES ================= */}
        {tab === 'tasks' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Add / Edit One-off Task */}
            <section className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-card">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-800">
                  {editingTaskId ? '할 일 수정' : '특정 날짜 할 일 추가'}
                </h2>
                {editingTaskId && (
                  <button
                    type="button"
                    onClick={resetTaskForm}
                    className="text-xs font-semibold text-slate-500 hover:text-slate-700"
                  >
                    수정 취소
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={taskChild}
                  onChange={(e) => setTaskChild(e.target.value)}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                >
                  {data.children.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  value={taskDate}
                  onChange={(e) => setTaskDate(e.target.value)}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <input
                type="text"
                placeholder="할 일 내용 (예: 국어 숙제 3쪽 풀기)"
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <div className="grid grid-cols-3 gap-2">
                <select
                  value={taskCat}
                  onChange={(e) => setTaskCat(e.target.value as TaskCategory)}
                  className="rounded-xl border border-slate-200 px-2.5 py-2 text-xs"
                >
                  {Object.entries(TASK_CATEGORY_META).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={0}
                  step={5}
                  value={taskPoints}
                  onChange={(e) => setTaskPoints(Number(e.target.value))}
                  className="rounded-xl border border-slate-200 px-2.5 py-2 text-xs"
                  placeholder="포인트"
                />
                <div className="relative">
                  <input
                    type="time"
                    value={/^\d{2}:\d{2}$/.test(taskTime) ? taskTime : ''}
                    onChange={(e) => setTaskTime(e.target.value)}
                    title="시작 시간 (선택)"
                    aria-label="시작 시간"
                    className="w-full rounded-xl border border-slate-200 px-2 py-2 text-xs"
                  />
                  {taskTime && (
                    <button
                      type="button"
                      onClick={() => setTaskTime('')}
                      className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-slate-400 hover:bg-slate-500 text-white flex items-center justify-center"
                      title="시간 지우기"
                    >
                      <X className="w-2.5 h-2.5" />
                    </button>
                  )}
                </div>
              </div>
              {renderColorPicker(taskColor, setTaskColor)}
              <div className="flex gap-2">
                {editingTaskId && (
                  <button
                    type="button"
                    onClick={resetTaskForm}
                    className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 text-sm font-bold"
                  >
                    취소
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (!taskTitle.trim()) return;
                    if (editingTaskId) {
                      const orig = data.tasks.find((t) => t.id === editingTaskId);
                      if (orig) {
                        props.onUpdateTask({
                          ...orig,
                          childId: taskChild,
                          date: taskDate,
                          title: taskTitle.trim(),
                          category: taskCat,
                          points: taskPoints,
                          timeHint: taskTime.trim() || undefined,
                          color: taskColor,
                        });
                        showNotice('할 일이 수정되었습니다.');
                      }
                      resetTaskForm();
                    } else {
                      props.onAddTask({
                        childId: taskChild,
                        date: taskDate,
                        title: taskTitle.trim(),
                        category: taskCat,
                        points: taskPoints,
                        timeHint: taskTime.trim() || undefined,
                        color: taskColor,
                      });
                      resetTaskForm();
                      showNotice('할 일이 추가되었습니다.');
                    }
                  }}
                  className="flex-1 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-bold inline-flex items-center justify-center gap-1.5 hover:bg-indigo-700"
                >
                  {editingTaskId ? (
                    <>
                      <Check className="w-4 h-4" /> 할 일 수정 저장
                    </>
                  ) : (
                    <>
                      <Plus className="w-4 h-4" /> 할 일 추가
                    </>
                  )}
                </button>
              </div>

              {/* Recent one-off tasks list */}
              <div className="pt-3 border-t border-slate-100 space-y-1.5 max-h-72 overflow-y-auto">
                <div className="text-xs font-bold text-slate-400">
                  등록된 할 일 ({data.tasks.length})
                </div>
                {data.tasks
                  .slice()
                  .sort((a, b) => b.date.localeCompare(a.date))
                  .map((t) => {
                    const child = data.children.find((c) => c.id === t.childId);
                    const colorStyle = t.color ? ITEM_COLOR_THEMES[t.color] : undefined;
                    const isEditing = editingTaskId === t.id;
                    return (
                      <div
                        key={t.id}
                        className={`flex items-center justify-between gap-2 p-2 rounded-xl border text-xs ${
                          isEditing
                            ? 'ring-2 ring-indigo-500 border-indigo-400 bg-indigo-50/40'
                            : colorStyle
                              ? colorStyle.card
                              : 'bg-slate-50 border-slate-100'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="font-semibold text-slate-800 truncate flex items-center gap-1.5">
                            <ChildAvatar child={child} size="xs" />
                            <span className="truncate">{t.title}</span>
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {t.date}
                            {t.timeHint ? ` · ${t.timeHint}` : ''} · +{t.points}P{' '}
                            {t.completed ? '· 완료됨' : ''}
                          </div>
                        </div>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingTaskId(t.id);
                              setTaskChild(t.childId);
                              setTaskDate(t.date);
                              setTaskTitle(t.title);
                              setTaskCat(t.category);
                              setTaskPoints(t.points);
                              setTaskTime(t.timeHint || '');
                              setTaskColor(t.color);
                            }}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-white/70"
                            title="수정"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (editingTaskId === t.id) resetTaskForm();
                              props.onDeleteTask(t.id);
                            }}
                            className="p-1.5 text-slate-400 hover:text-rose-600"
                            title="삭제"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </section>

            {/* Daily Routine Templates */}
            <section className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-card">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-800">
                  {editingRoutineId ? '반복 루틴 수정' : '반복 루틴 추가 (자동 반복)'}
                </h2>
                {editingRoutineId && (
                  <button
                    type="button"
                    onClick={resetRoutineForm}
                    className="text-xs font-semibold text-slate-500 hover:text-slate-700"
                  >
                    수정 취소
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={rtChild}
                  onChange={(e) => setRtChild(e.target.value)}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                >
                  <option value="all">👨‍👩‍👧‍👦 아이 둘 다 공통</option>
                  {data.children.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <select
                  value={rtCat}
                  onChange={(e) => setRtCat(e.target.value as TaskCategory)}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                >
                  {Object.entries(TASK_CATEGORY_META).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>
              <input
                type="text"
                placeholder="반복 루틴 이름 (예: 하루 30분 독서)"
                value={rtTitle}
                onChange={(e) => setRtTitle(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min={0}
                  step={5}
                  value={rtPoints}
                  onChange={(e) => setRtPoints(Number(e.target.value))}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  placeholder="포인트"
                />
                <input
                  type="text"
                  value={rtTime}
                  onChange={(e) => setRtTime(e.target.value)}
                  placeholder="추천 시간 (예: 20:30)"
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs text-slate-500">반복 요일 (비우면 매일)</span>
                  <button
                    type="button"
                    onClick={() => setRtDays([])}
                    className="text-[11px] font-semibold text-indigo-600"
                  >
                    매일 선택
                  </button>
                </div>
                <div className="grid grid-cols-7 gap-1">
                  {WEEK_ORDER_MON_FIRST.map((d) => {
                    const active = rtDays.includes(d);
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setRtDays((prev) => toggleDayInList(prev, d))}
                        className={`py-1.5 rounded-lg text-xs font-bold border ${
                          active
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-white text-slate-600 border-slate-200'
                        }`}
                      >
                        {DAY_LABELS[d]}
                      </button>
                    );
                  })}
                </div>
              </div>
              {renderColorPicker(rtColor, setRtColor)}
              <div className="flex gap-2">
                {editingRoutineId && (
                  <button
                    type="button"
                    onClick={resetRoutineForm}
                    className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 text-sm font-bold"
                  >
                    취소
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (!rtTitle.trim()) return;
                    if (editingRoutineId) {
                      const orig = data.routines.find((r) => r.id === editingRoutineId);
                      if (orig) {
                        props.onUpdateRoutine({
                          ...orig,
                          childId: rtChild,
                          title: rtTitle.trim(),
                          category: rtCat,
                          points: rtPoints,
                          daysOfWeek: rtDays,
                          timeHint: rtTime.trim() || undefined,
                          color: rtColor,
                        });
                        showNotice('반복 루틴이 수정되었습니다.');
                      }
                      resetRoutineForm();
                    } else {
                      props.onAddRoutine({
                        childId: rtChild,
                        title: rtTitle.trim(),
                        category: rtCat,
                        points: rtPoints,
                        daysOfWeek: rtDays,
                        timeHint: rtTime.trim() || undefined,
                        color: rtColor,
                        active: true,
                      });
                      resetRoutineForm();
                      showNotice('반복 루틴이 추가되었습니다.');
                    }
                  }}
                  className="flex-1 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-bold inline-flex items-center justify-center gap-1.5"
                >
                  {editingRoutineId ? (
                    <>
                      <Check className="w-4 h-4" /> 루틴 수정 저장
                    </>
                  ) : (
                    <>
                      <Plus className="w-4 h-4" /> 반복 루틴 추가
                    </>
                  )}
                </button>
              </div>

              <div className="pt-3 border-t border-slate-100 space-y-1.5 max-h-72 overflow-y-auto">
                <div className="text-xs font-bold text-slate-400">
                  등록된 루틴 ({data.routines.length})
                </div>
                {data.routines.map((r) => {
                  const owner =
                    r.childId === 'all'
                      ? '공통'
                      : data.children.find((c) => c.id === r.childId)?.name;
                  const daysStr =
                    r.daysOfWeek.length === 0
                      ? '매일'
                      : r.daysOfWeek.map((d) => DAY_LABELS[d]).join('·');
                  const colorStyle = r.color ? ITEM_COLOR_THEMES[r.color] : undefined;
                  const isEditing = editingRoutineId === r.id;
                  return (
                    <div
                      key={r.id}
                      className={`flex items-center justify-between gap-2 p-2 rounded-xl border text-xs transition-opacity ${
                        !r.active ? 'opacity-60' : ''
                      } ${
                        isEditing
                          ? 'ring-2 ring-indigo-500 border-indigo-400 bg-indigo-50/40'
                          : colorStyle
                            ? colorStyle.card
                            : 'bg-slate-50 border-slate-100'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div
                          className={`font-semibold truncate ${
                            r.active ? 'text-slate-800' : 'line-through text-slate-400'
                          }`}
                        >
                          [{owner}] {r.title}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {daysStr} · +{r.points}P {r.timeHint ? `· ${r.timeHint}` : ''}
                          {!r.active ? ' · 일시정지' : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            props.onUpdateRoutine({ ...r, active: !r.active });
                            showNotice(
                              r.active
                                ? `"${r.title}" 루틴을 잠시 껐습니다.`
                                : `"${r.title}" 루틴을 다시 켰습니다.`
                            );
                          }}
                          className={`px-2 py-1 rounded-full text-[10px] font-bold border transition-colors ${
                            r.active
                              ? 'bg-emerald-100 text-emerald-800 border-emerald-200 hover:bg-emerald-200/70'
                              : 'bg-slate-200 text-slate-500 border-slate-300 hover:bg-slate-300/70'
                          }`}
                          title="방학/휴식 시 루틴 잠시 끄기·켜기"
                        >
                          {r.active ? 'ON' : '꺼짐'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingRoutineId(r.id);
                            setRtChild(r.childId);
                            setRtTitle(r.title);
                            setRtCat(r.category);
                            setRtPoints(r.points);
                            setRtDays(r.daysOfWeek);
                            setRtTime(r.timeHint || '');
                            setRtColor(r.color);
                          }}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-white/70"
                          title="수정"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (editingRoutineId === r.id) resetRoutineForm();
                            props.onDeleteRoutine(r.id);
                          }}
                          className="p-1.5 text-slate-400 hover:text-rose-600"
                          title="삭제"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {/* ================= TAB 2: TIMETABLE ================= */}
        {tab === 'timetable' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 no-print">
            <section className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-card">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-800">
                  {editingTimetableId
                    ? '고정 시간표 수정'
                    : '고정 시간표 추가 (여러 요일 동시 등록)'}
                </h2>
                {editingTimetableId && (
                  <button
                    type="button"
                    onClick={resetTimetableForm}
                    className="text-xs font-semibold text-slate-500 hover:text-slate-700"
                  >
                    수정 취소
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={ttChild}
                  onChange={(e) => setTtChild(e.target.value)}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                >
                  <option value="all">👨‍👩‍👧‍👦 공통</option>
                  {data.children.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <select
                  value={ttCat}
                  onChange={(e) => setTtCat(e.target.value as TimetableCategory)}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                >
                  {Object.entries(TIMETABLE_CATEGORY_META).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>
              <input
                type="text"
                placeholder="일정 이름 (예: 영어 학원, 피아노)"
                value={ttTitle}
                onChange={(e) => setTtTitle(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] text-slate-500">시작 시간</label>
                  <input
                    type="time"
                    value={ttStart}
                    onChange={(e) => setTtStart(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-500">종료 시간</label>
                  <input
                    type="time"
                    value={ttEnd}
                    onChange={(e) => setTtEnd(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <input
                type="text"
                placeholder="장소/메모 (선택, 예: 상가 3층)"
                value={ttLocation}
                onChange={(e) => setTtLocation(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              {editingTimetableId && matchingSiblingSlots.length > 1 && (
                <label className="flex items-start gap-2 p-2.5 rounded-xl bg-indigo-50 border border-indigo-200 text-xs text-indigo-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ttBatchEdit}
                    onChange={(e) => setTtBatchEdit(e.target.checked)}
                    className="mt-0.5 rounded border-indigo-300 text-indigo-600"
                  />
                  <div>
                    <div className="font-bold">
                      같은 이름 시간표 {matchingSiblingSlots.length}개 요일 (
                      {matchingSiblingSlots
                        .map((s) => DAY_LABELS[s.dayOfWeek])
                        .join('·')}
                      ) 한꺼번에 수정
                    </div>
                    <div className="text-[11px] text-indigo-700 mt-0.5">
                      체크 해제 시 선택한 1개 요일만 개별 수정합니다
                    </div>
                  </div>
                </label>
              )}

              {!(editingTimetableId && ttBatchEdit && matchingSiblingSlots.length > 1) && (
                <div>
                  <div className="text-xs text-slate-500 mb-1">
                    {editingTimetableId ? '요일 변경 (1개 선택)' : '요일 선택'}
                  </div>
                  <div className="grid grid-cols-7 gap-1">
                    {WEEK_ORDER_MON_FIRST.map((d) => {
                      const active = ttDays.includes(d);
                      return (
                        <button
                          key={d}
                          type="button"
                          onClick={() =>
                            setTtDays((prev) =>
                              editingTimetableId ? [d] : toggleDayInList(prev, d)
                            )
                          }
                          className={`py-1.5 rounded-lg text-xs font-bold border ${
                            active
                              ? 'bg-indigo-600 text-white border-indigo-600'
                              : 'bg-white text-slate-600 border-slate-200'
                          }`}
                        >
                          {DAY_LABELS[d]}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {ttInvalidRange && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-semibold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  종료 시간이 시작 시간보다 빠르거나 같습니다.
                </div>
              )}

              {timetableConflicts.length > 0 && (
                <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-900 space-y-1">
                  <div className="font-bold flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    시간이 겹치는 일정이 {timetableConflicts.length}건 있어요
                  </div>
                  <ul className="list-disc list-inside text-[11px] text-amber-800 space-y-0.5">
                    {timetableConflicts.slice(0, 4).map((c) => {
                      const owner =
                        c.childId === 'all'
                          ? '공통'
                          : data.children.find((ch) => ch.id === c.childId)?.name;
                      return (
                        <li key={c.id}>
                          {DAY_LABELS[c.dayOfWeek]}요일 {c.startTime}–{c.endTime}{' '}
                          <b>{c.title}</b> ({owner})
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              {renderColorPicker(ttColor, setTtColor)}
              <div className="flex gap-2">
                {editingTimetableId && (
                  <button
                    type="button"
                    onClick={resetTimetableForm}
                    className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 text-sm font-bold"
                  >
                    취소
                  </button>
                )}
                <button
                  type="button"
                  disabled={ttInvalidRange}
                  onClick={() => {
                    if (!ttTitle.trim() || ttDays.length === 0 || ttInvalidRange) return;
                    if (
                      timetableConflicts.length > 0 &&
                      !window.confirm(
                        `기존 시간표와 시간이 겹치는 항목이 ${timetableConflicts.length}건 있습니다. 그대로 저장할까요?`
                      )
                    ) {
                      return;
                    }
                    if (editingTimetableId) {
                      if (ttBatchEdit && matchingSiblingSlots.length > 1) {
                        props.onUpdateTimetableSlots(
                          matchingSiblingSlots.map((s) => ({
                            ...s,
                            childId: ttChild,
                            startTime: ttStart,
                            endTime: ttEnd,
                            title: ttTitle.trim(),
                            location: ttLocation.trim() || undefined,
                            category: ttCat,
                            color: ttColor,
                          }))
                        );
                        showNotice(
                          `같은 이름 시간표 ${matchingSiblingSlots.length}개 요일이 일괄 수정되었습니다.`
                        );
                      } else if (editingTimetableOrig) {
                        props.onUpdateTimetableSlot({
                          ...editingTimetableOrig,
                          childId: ttChild,
                          dayOfWeek: ttDays[0],
                          startTime: ttStart,
                          endTime: ttEnd,
                          title: ttTitle.trim(),
                          location: ttLocation.trim() || undefined,
                          category: ttCat,
                          color: ttColor,
                        });
                        showNotice('시간표가 수정되었습니다.');
                      }
                      resetTimetableForm();
                    } else {
                      for (const dayOfWeek of ttDays) {
                        props.onAddTimetableSlot({
                          childId: ttChild,
                          dayOfWeek,
                          startTime: ttStart,
                          endTime: ttEnd,
                          title: ttTitle.trim(),
                          location: ttLocation.trim() || undefined,
                          category: ttCat,
                          color: ttColor,
                        });
                      }
                      resetTimetableForm();
                      showNotice(`${ttDays.length}개 요일에 시간표가 추가되었습니다.`);
                    }
                  }}
                  className="flex-1 py-2.5 rounded-xl bg-indigo-600 disabled:opacity-40 text-white text-sm font-bold inline-flex items-center justify-center gap-1.5"
                >
                  {editingTimetableId ? (
                    <>
                      <Check className="w-4 h-4" />{' '}
                      {ttBatchEdit && matchingSiblingSlots.length > 1
                        ? `${matchingSiblingSlots.length}개 요일 일괄 저장`
                        : '시간표 수정 저장'}
                    </>
                  ) : (
                    <>
                      <Plus className="w-4 h-4" /> 시간표 추가
                    </>
                  )}
                </button>
              </div>
            </section>

            <section className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-card">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-800">등록된 시간표</h2>
                <select
                  value={ttFilterChild}
                  onChange={(e) => setTtFilterChild(e.target.value)}
                  className="rounded-xl border border-slate-200 px-2.5 py-1 text-xs"
                >
                  <option value="all">전체 보기</option>
                  {data.children.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5 max-h-[500px] overflow-y-auto">
                {data.timetable
                  .filter(
                    (s) =>
                      ttFilterChild === 'all' ||
                      s.childId === 'all' ||
                      s.childId === ttFilterChild
                  )
                  .sort(
                    (a, b) =>
                      a.dayOfWeek - b.dayOfWeek ||
                      a.startTime.localeCompare(b.startTime)
                  )
                  .map((slot) => {
                    const owner =
                      slot.childId === 'all'
                        ? '공통'
                        : data.children.find((c) => c.id === slot.childId)?.name;
                    const colorStyle = slot.color
                      ? ITEM_COLOR_THEMES[slot.color]
                      : undefined;
                    const isEditing = editingTimetableId === slot.id;
                    return (
                      <div
                        key={slot.id}
                        className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border text-xs ${
                          isEditing
                            ? 'ring-2 ring-indigo-500 border-indigo-400 bg-indigo-50/40'
                            : colorStyle
                              ? colorStyle.card
                              : 'bg-slate-50 border-slate-100'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <span className="inline-block font-bold text-indigo-700 mr-1.5">
                            {DAY_LABELS[slot.dayOfWeek]} {slot.startTime}–{slot.endTime}
                          </span>
                          <span className="font-semibold text-slate-800">
                            {slot.title}
                          </span>
                          <span className="text-slate-500 ml-1.5">({owner})</span>
                        </div>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              const siblings = data.timetable.filter(
                                (s) =>
                                  s.childId === slot.childId && s.title === slot.title
                              );
                              setEditingTimetableId(slot.id);
                              setTtBatchEdit(siblings.length > 1);
                              setTtChild(slot.childId);
                              setTtDays([slot.dayOfWeek]);
                              setTtStart(slot.startTime);
                              setTtEnd(slot.endTime);
                              setTtTitle(slot.title);
                              setTtLocation(slot.location || '');
                              setTtCat(slot.category);
                              setTtColor(slot.color);
                            }}
                            className="p-1 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-white/70"
                            title="수정"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (editingTimetableId === slot.id) resetTimetableForm();
                              props.onDeleteTimetableSlot(slot.id);
                            }}
                            className="p-1 text-slate-400 hover:text-rose-600"
                            title="삭제"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </section>
            </div>

            {/* Kid-facing Timetable Preview & Print Section */}
            <section className="bg-white rounded-2xl border border-slate-200 p-4 shadow-card space-y-4 print-clean-card">
              {/* Print-only title header */}
              <div className="hidden print-only pb-2 border-b border-slate-300">
                <h2 className="text-xl font-extrabold text-slate-900">
                  {data.settings.familyTitle} —{' '}
                  {ttFilterChild === 'all'
                    ? '전체 주간 시간표'
                    : `${data.children.find((c) => c.id === ttFilterChild)?.name || ''} 주간 시간표`}
                </h2>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 no-print">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-sm font-bold text-slate-800">
                    아이 화면 시간표 미리보기
                  </h2>
                  <div className="inline-flex bg-slate-100 p-0.5 rounded-xl">
                    {data.children.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setTtFilterChild(c.id)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors inline-flex items-center gap-1 ${
                          ttFilterChild === c.id
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        <ChildAvatar child={c} size="xs" /> {c.name}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setTtFilterChild('all')}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors ${
                        ttFilterChild === 'all'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      둘 다 보기
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm"
                >
                  <Printer className="w-4 h-4" />
                  시간표 프린트
                </button>
              </div>

              <TimetableView
                data={data}
                todayKey={todayKey}
                selectedChildId={ttFilterChild === 'all' ? 'both' : ttFilterChild}
              />
            </section>
          </div>
        )}

        {/* ================= TAB 3: CALENDAR EVENTS ================= */}
        {tab === 'events' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <section className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-card">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-800">
                  {editingEventId ? '일정 수정' : '일간/주간/월간 일정 추가'}
                </h2>
                {editingEventId && (
                  <button
                    type="button"
                    onClick={resetEventForm}
                    className="text-xs font-semibold text-slate-500 hover:text-slate-700"
                  >
                    수정 취소
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={evScope}
                  onChange={(e) => setEvScope(e.target.value)}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                >
                  <option value="family">👨‍👩‍👧‍👦 가족 공통</option>
                  {data.children.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <select
                  value={evCat}
                  onChange={(e) => setEvCat(e.target.value as EventCategory)}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                >
                  {Object.entries(EVENT_CATEGORY_META).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>
              <input
                type="text"
                placeholder="일정 제목 (예: 수학 단원평가, 현장체험학습)"
                value={evTitle}
                onChange={(e) => setEvTitle(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] text-slate-500">시작 날짜</label>
                  <input
                    type="date"
                    value={evDate}
                    onChange={(e) => setEvDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-500">종료 날짜 (선택)</label>
                  <input
                    type="date"
                    value={evEndDate}
                    onChange={(e) => setEvEndDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] text-slate-500">시작 시간 (선택)</label>
                  <div className="relative">
                    <input
                      type="time"
                      value={evStart}
                      onChange={(e) => setEvStart(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    />
                    {evStart && (
                      <button
                        type="button"
                        onClick={() => setEvStart('')}
                        className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-slate-400 hover:bg-slate-500 text-white flex items-center justify-center"
                        title="시작 시간 지우기"
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    )}
                  </div>
                </div>
                <div>
                  <label className="text-[11px] text-slate-500">종료 시간 (선택)</label>
                  <div className="relative">
                    <input
                      type="time"
                      value={evEnd}
                      onChange={(e) => setEvEnd(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    />
                    {evEnd && (
                      <button
                        type="button"
                        onClick={() => setEvEnd('')}
                        className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-slate-400 hover:bg-slate-500 text-white flex items-center justify-center"
                        title="종료 시간 지우기"
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
              <input
                type="text"
                placeholder="메모 / 준비물 (선택)"
                value={evMemo}
                onChange={(e) => setEvMemo(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              {renderColorPicker(evColor, setEvColor)}
              <div className="flex gap-2">
                {editingEventId && (
                  <button
                    type="button"
                    onClick={resetEventForm}
                    className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 text-sm font-bold"
                  >
                    취소
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (!evTitle.trim()) return;
                    if (editingEventId) {
                      const orig = data.events.find((e) => e.id === editingEventId);
                      if (orig) {
                        props.onUpdateEvent({
                          ...orig,
                          scope: evScope,
                          title: evTitle.trim(),
                          date: evDate,
                          endDate:
                            evEndDate && evEndDate >= evDate ? evEndDate : undefined,
                          startTime: evStart || undefined,
                          endTime: evEnd || undefined,
                          category: evCat,
                          memo: evMemo.trim() || undefined,
                          color: evColor,
                        });
                        showNotice('일정이 수정되었습니다.');
                      }
                      resetEventForm();
                    } else {
                      props.onAddEvent({
                        scope: evScope,
                        title: evTitle.trim(),
                        date: evDate,
                        endDate:
                          evEndDate && evEndDate >= evDate ? evEndDate : undefined,
                        startTime: evStart || undefined,
                        endTime: evEnd || undefined,
                        category: evCat,
                        memo: evMemo.trim() || undefined,
                        color: evColor,
                      });
                      resetEventForm();
                      showNotice('일정이 추가되었습니다.');
                    }
                  }}
                  className="flex-1 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-bold inline-flex items-center justify-center gap-1.5"
                >
                  {editingEventId ? (
                    <>
                      <Check className="w-4 h-4" /> 일정 수정 저장
                    </>
                  ) : (
                    <>
                      <Plus className="w-4 h-4" /> 일정 추가
                    </>
                  )}
                </button>
              </div>
            </section>

            <section className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-4 space-y-2 shadow-card">
              <h2 className="text-sm font-bold text-slate-800">
                등록된 일정 ({data.events.length})
              </h2>
              <div className="space-y-1.5 max-h-[500px] overflow-y-auto">
                {data.events
                  .slice()
                  .sort((a, b) => a.date.localeCompare(b.date))
                  .map((ev) => {
                    const owner =
                      ev.scope === 'family'
                        ? '가족'
                        : data.children.find((c) => c.id === ev.scope)?.name;
                    const colorStyle = ev.color ? ITEM_COLOR_THEMES[ev.color] : undefined;
                    const isEditing = editingEventId === ev.id;
                    return (
                      <div
                        key={ev.id}
                        className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border text-xs ${
                          isEditing
                            ? 'ring-2 ring-indigo-500 border-indigo-400 bg-indigo-50/40'
                            : colorStyle
                              ? colorStyle.card
                              : 'bg-slate-50 border-slate-100'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="font-bold text-slate-800">
                            {ev.title}{' '}
                            <span className="font-normal text-slate-500">({owner})</span>
                          </div>
                          <div className="text-slate-500">
                            {ev.date}
                            {ev.endDate ? ` ~ ${ev.endDate}` : ''}
                            {ev.startTime
                              ? ` · ${ev.startTime}${ev.endTime ? `–${ev.endTime}` : ''}`
                              : ''}
                            {ev.memo ? ` · ${ev.memo}` : ''}
                          </div>
                        </div>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingEventId(ev.id);
                              setEvScope(ev.scope);
                              setEvTitle(ev.title);
                              setEvDate(ev.date);
                              setEvEndDate(ev.endDate || '');
                              setEvStart(ev.startTime || '');
                              setEvEnd(ev.endTime || '');
                              setEvCat(ev.category);
                              setEvMemo(ev.memo || '');
                              setEvColor(ev.color);
                            }}
                            className="p-1 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-white/70"
                            title="수정"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (editingEventId === ev.id) resetEventForm();
                              props.onDeleteEvent(ev.id);
                            }}
                            className="p-1 text-slate-400 hover:text-rose-600"
                            title="삭제"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </section>
            </div>

            {/* Kid-facing Calendar (Daily/Weekly/Monthly) Preview */}
            <section className="bg-white rounded-2xl border border-slate-200 p-4 shadow-card space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-slate-800">
                  아이 화면 일정(일간·주간·월간) 미리보기
                </h2>
                <div className="inline-flex bg-slate-100 p-0.5 rounded-xl">
                  {data.children.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setEvPreviewChild(c.id)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors inline-flex items-center gap-1 ${
                        evPreviewChild === c.id
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      <ChildAvatar child={c} size="xs" /> {c.name}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setEvPreviewChild('all')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors ${
                      evPreviewChild === 'all'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    둘 다 보기
                  </button>
                </div>
              </div>

              <ScheduleView
                data={data}
                todayKey={todayKey}
                selectedChildId={evPreviewChild === 'all' ? 'both' : evPreviewChild}
                onToggleRoutine={props.onToggleRoutine}
                onToggleTask={props.onToggleTask}
                onOpenCompletionSticker={() => {}}
              />
            </section>
          </div>
        )}

        {/* ================= TAB 4: POINTS & REWARDS ================= */}
        {tab === 'rewards' && (
          <div className="space-y-4">
            {/* Pending reward approvals */}
            {pendingRequests.length > 0 && (
              <section className="bg-amber-50 border border-amber-200 rounded-2xl p-4 space-y-2.5">
                <h2 className="text-sm font-bold text-amber-900">
                  승인 대기 중인 보상 신청 ({pendingRequests.length})
                </h2>
                {pendingRequests.map((req) => {
                  const child = data.children.find((c) => c.id === req.childId);
                  return (
                    <div
                      key={req.id}
                      className="bg-white rounded-xl p-3 border border-amber-200 flex items-center justify-between gap-3"
                    >
                      <div className="text-xs">
                        <div className="font-bold text-slate-800 flex items-center gap-1.5">
                          <ChildAvatar child={child} size="xs" />
                          <span>
                            {child?.name} — {req.reason}
                          </span>
                        </div>
                        <div className="text-slate-500 mt-0.5">
                          차감 포인트: {req.delta}P
                        </div>
                      </div>
                      <div className="flex gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => props.onResolveRewardRequest(req.id, true)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-1"
                        >
                          <Check className="w-3.5 h-3.5" /> 승인
                        </button>
                        <button
                          type="button"
                          onClick={() => props.onResolveRewardRequest(req.id, false)}
                          className="px-3 py-1.5 rounded-lg bg-slate-200 text-slate-700 text-xs font-bold inline-flex items-center gap-1"
                        >
                          <X className="w-3.5 h-3.5" /> 거절
                        </button>
                      </div>
                    </div>
                  );
                })}
              </section>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Bonus / Deduction */}
              <section className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-card">
                <h2 className="text-sm font-bold text-slate-800">
                  칭찬 포인트 지급 / 차감
                </h2>
                <div className="grid grid-cols-2 gap-2">
                  {data.children.map((c) => {
                    const summary = calculateChildPoints(data, c.id, todayKey);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setPtChild(c.id)}
                        className={`p-3 rounded-xl border text-left ${
                          ptChild === c.id
                            ? 'border-indigo-500 bg-indigo-50/60'
                            : 'border-slate-200'
                        }`}
                      >
                        <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                          <ChildAvatar child={c} size="sm" />
                          <span>{c.name}</span>
                        </div>
                        <div className="text-sm font-extrabold text-indigo-700 mt-0.5">
                          {summary.availableBalance} P
                        </div>
                      </button>
                    );
                  })}
                </div>
                <div className="flex gap-1.5 flex-wrap">
                  {[10, 20, 30, 50, -10, -20].map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setPtDelta(v)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold border ${
                        ptDelta === v
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-50 text-slate-700 border-slate-200'
                      }`}
                    >
                      {v > 0 ? `+${v}P` : `${v}P`}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="number"
                    value={ptDelta}
                    onChange={(e) => setPtDelta(Number(e.target.value))}
                    className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold"
                  />
                  <input
                    type="text"
                    placeholder="사유 (예: 스스로 정리정돈 칭찬)"
                    value={ptReason}
                    onChange={(e) => setPtReason(e.target.value)}
                    className="col-span-2 rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (!ptDelta) return;
                    props.onAddManualPointLog(
                      ptChild,
                      ptDelta,
                      ptReason.trim() || (ptDelta > 0 ? '부모님 칭찬 보너스' : '포인트 차감')
                    );
                    setPtReason('');
                    showNotice('포인트가 반영되었습니다.');
                  }}
                  className="w-full py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-bold"
                >
                  포인트 반영하기
                </button>
              </section>

              {/* Reward Catalog Management */}
              <section className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-card">
                <h2 className="text-sm font-bold text-slate-800">보상 항목 관리</h2>
                <div className="grid grid-cols-4 gap-2">
                  <input
                    type="text"
                    value={rwEmoji}
                    onChange={(e) => setRwEmoji(e.target.value)}
                    className="rounded-xl border border-slate-200 px-3 py-2 text-center text-lg"
                    placeholder="🎁"
                  />
                  <input
                    type="text"
                    value={rwTitle}
                    onChange={(e) => setRwTitle(e.target.value)}
                    className="col-span-2 rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    placeholder="보상 이름"
                  />
                  <input
                    type="number"
                    min={10}
                    step={10}
                    value={rwCost}
                    onChange={(e) => setRwCost(Number(e.target.value))}
                    className="rounded-xl border border-slate-200 px-2.5 py-2 text-sm"
                    placeholder="포인트"
                  />
                </div>
                <input
                  type="text"
                  value={rwDesc}
                  onChange={(e) => setRwDesc(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  placeholder="간단한 조건/설명 (선택)"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!rwTitle.trim()) return;
                    props.onAddReward({
                      title: rwTitle.trim(),
                      description: rwDesc.trim() || undefined,
                      cost: rwCost,
                      emoji: rwEmoji.trim() || '🎁',
                      active: true,
                    });
                    setRwTitle('');
                    setRwDesc('');
                    showNotice('새 보상이 등록되었습니다.');
                  }}
                  className="w-full py-2.5 rounded-xl bg-slate-900 text-white text-sm font-bold"
                >
                  보상 추가
                </button>

                <div className="pt-2 border-t border-slate-100 space-y-1.5 max-h-60 overflow-y-auto">
                  {data.rewards.map((rw) => (
                    <div
                      key={rw.id}
                      className="flex items-center justify-between p-2 rounded-xl bg-slate-50 text-xs"
                    >
                      <span>
                        {rw.emoji} <b>{rw.title}</b> ({rw.cost}P)
                      </span>
                      <button
                        type="button"
                        onClick={() => props.onDeleteReward(rw.id)}
                        className="p-1 text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          </div>
        )}

        {/* ================= TAB 5: CUSTOM STICKERS ================= */}
        {tab === 'stickers' && (() => {
          const filteredStickers = data.stickers.filter((st) => {
            if (selectedFolderFilter === 'all') return true;
            if (selectedFolderFilter === 'uncategorized') return !st.folderId;
            return st.folderId === selectedFolderFilter;
          });
          const activeFolder = data.stickerFolders.find(
            (f) => f.id === selectedFolderFilter
          );
          const uncategorizedCount = data.stickers.filter((s) => !s.folderId).length;
          const uploadFolderName = effectiveUploadFolderId
            ? data.stickerFolders.find((f) => f.id === effectiveUploadFolderId)?.name
            : '미분류';

          return (
            <div className="space-y-4">
              {/* Folder Management Card */}
              <section className="bg-white rounded-2xl border border-slate-200 p-4 shadow-card space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                    <FolderPlus className="w-4 h-4 text-indigo-600" />
                    스티커 폴더 관리 (예: 영화, 만화, 캐릭터)
                  </h2>
                  <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-600">
                    전체 {data.stickers.length}개 · 약{' '}
                    {Math.round(
                      estimateStickerBytes(data.stickers.map((s) => s.dataUrl)) / 1024
                    )}
                    KB
                  </span>
                </div>

                {/* New Folder Form */}
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newFolderEmoji}
                    onChange={(e) => setNewFolderEmoji(e.target.value)}
                    className="w-12 rounded-xl border border-slate-200 px-2 py-2 text-center text-base"
                    placeholder="📁"
                    title="폴더 아이콘"
                  />
                  <input
                    type="text"
                    value={newFolderName}
                    onChange={(e) => setNewFolderName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && newFolderName.trim()) {
                        const createdId = props.onAddStickerFolder(
                          newFolderName.trim(),
                          newFolderEmoji
                        );
                        setNewFolderName('');
                        setSelectedFolderFilter(createdId);
                        showNotice('새 스티커 폴더가 생성되었습니다.');
                      }
                    }}
                    placeholder="새 폴더 이름 (예: 영화, 만화, 동물)"
                    className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newFolderName.trim()) return;
                      const createdId = props.onAddStickerFolder(
                        newFolderName.trim(),
                        newFolderEmoji
                      );
                      setNewFolderName('');
                      setSelectedFolderFilter(createdId);
                      showNotice('새 스티커 폴더가 생성되었습니다.');
                    }}
                    className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1 shrink-0"
                  >
                    <Plus className="w-4 h-4" /> 폴더 추가
                  </button>
                </div>

                {/* Folder Filter Pills */}
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setSelectedFolderFilter('all')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                      selectedFolderFilter === 'all'
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    전체 ({data.stickers.length})
                  </button>

                  {data.stickerFolders.map((folder) => {
                    const count = data.stickers.filter(
                      (s) => s.folderId === folder.id
                    ).length;
                    const active = selectedFolderFilter === folder.id;
                    return (
                      <button
                        key={folder.id}
                        type="button"
                        onClick={() => {
                          setSelectedFolderFilter(folder.id);
                          setEditingFolderId(null);
                        }}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors inline-flex items-center gap-1 ${
                          active
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <span>{folder.emoji || '📁'}</span>
                        <span>{folder.name}</span>
                        <span className="opacity-75">({count})</span>
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => setSelectedFolderFilter('uncategorized')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                      selectedFolderFilter === 'uncategorized'
                        ? 'bg-slate-700 text-white border-slate-700'
                        : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    미분류 ({uncategorizedCount})
                  </button>
                </div>

                {/* Active Folder Actions (Rename / Delete) */}
                {activeFolder && (
                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between flex-wrap gap-2">
                    {editingFolderId === activeFolder.id ? (
                      <div className="flex items-center gap-2 flex-1">
                        <input
                          type="text"
                          value={editingFolderName}
                          onChange={(e) => setEditingFolderName(e.target.value)}
                          className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs flex-1 max-w-xs"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (editingFolderName.trim()) {
                              props.onRenameStickerFolder(
                                activeFolder.id,
                                editingFolderName.trim()
                              );
                            }
                            setEditingFolderId(null);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-xs font-bold"
                        >
                          저장
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingFolderId(null)}
                          className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600 text-xs font-bold"
                        >
                          취소
                        </button>
                      </div>
                    ) : (
                      <div className="text-xs font-bold text-slate-700">
                        선택된 폴더: {activeFolder.emoji} {activeFolder.name}
                      </div>
                    )}

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingFolderId(activeFolder.id);
                          setEditingFolderName(activeFolder.name);
                        }}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 inline-flex items-center gap-1"
                      >
                        <Pencil className="w-3 h-3" /> 이름 변경
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (
                            window.confirm(
                              `[${activeFolder.name}] 폴더를 삭제할까요? (안의 스티커는 삭제되지 않고 '미분류'로 이동됩니다)`
                            )
                          ) {
                            props.onDeleteStickerFolder(activeFolder.id);
                            setSelectedFolderFilter('all');
                            showNotice('폴더가 삭제되었습니다.');
                          }
                        }}
                        className="px-2.5 py-1 rounded-lg border border-rose-200 text-xs font-semibold text-rose-600 hover:bg-rose-50 inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3 h-3" /> 폴더 삭제
                      </button>
                    </div>
                  </div>
                )}
              </section>

              {/* Upload + Grid Card */}
              <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                      <Sticker className="w-4 h-4 text-indigo-600" />
                      스티커 업로드 (움직이는 GIF/WebP → 정적 스티커 자동 변환)
                    </h3>
                  </div>

                  {(selectedFolderFilter === 'all' ||
                    selectedFolderFilter === 'uncategorized') && (
                    <div className="flex items-center gap-1.5 text-xs">
                      <span className="text-slate-500 font-semibold">넣을 폴더:</span>
                      <select
                        value={uploadFolderId}
                        onChange={(e) => setUploadFolderId(e.target.value)}
                        className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700"
                      >
                        <option value="">미분류</option>
                        {data.stickerFolders.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.emoji} {f.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                {/* Dropzone / Multi-file Upload */}
                <label
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDraggingSticker(true);
                  }}
                  onDragLeave={() => setIsDraggingSticker(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDraggingSticker(false);
                    if (e.dataTransfer.files?.length) {
                      void handleStickerFiles(e.dataTransfer.files);
                    }
                  }}
                  className={`block cursor-pointer rounded-2xl border-2 border-dashed p-7 text-center transition-colors ${
                    isDraggingSticker
                      ? 'border-indigo-500 bg-indigo-50/70'
                      : 'border-slate-300 bg-slate-50/70 hover:border-indigo-400 hover:bg-indigo-50/30'
                  }`}
                >
                  <ImagePlus className="w-8 h-8 text-indigo-500 mx-auto mb-2" />
                  <div className="text-sm font-bold text-slate-800">
                    [{uploadFolderName}] 폴더에 스티커 올리기 (클릭 또는 끌어다 놓기)
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    GIF · WebP · PNG · JPG 여러 장 동시 선택 가능 · 비공개 로컬/Secret Gist에만 저장됩니다
                  </p>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files?.length) {
                        void handleStickerFiles(e.target.files);
                      }
                      e.target.value = '';
                    }}
                  />
                </label>

                {/* Filtered Stickers Grid */}
                {filteredStickers.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-6">
                    이 폴더에 아직 스티커가 없습니다. 위에서 이미지를 올려보세요!
                  </p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3">
                    {filteredStickers.map((st) => (
                      <div
                        key={st.id}
                        className="relative group rounded-2xl border border-slate-200 bg-white p-2.5 flex flex-col items-center gap-1.5"
                      >
                        <img
                          src={st.dataUrl}
                          alt={st.name}
                          className="w-16 h-16 object-contain"
                        />
                        <span className="text-[11px] font-medium text-slate-700 truncate w-full text-center">
                          {st.name}
                        </span>
                        <select
                          value={st.folderId || ''}
                          onChange={(e) =>
                            props.onMoveStickerToFolder(
                              st.id,
                              e.target.value || undefined
                            )
                          }
                          className="w-full rounded-lg border border-slate-200 bg-slate-50 px-1.5 py-1 text-[10px] text-slate-600"
                          title="폴더 이동"
                        >
                          <option value="">미분류</option>
                          {data.stickerFolders.map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.emoji} {f.name}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => props.onDeleteSticker(st.id)}
                          className="absolute top-1.5 right-1.5 p-1 rounded-full bg-white/90 border border-slate-200 text-slate-400 hover:text-rose-600 hover:border-rose-200"
                          title="삭제"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          );
        })()}

        {/* ================= TAB 6: SETTINGS & GITHUB GIST SYNC ================= */}
        {tab === 'settings' && (
          <div className="space-y-4">
            {/* GitHub Gist Sync Card */}
            <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <Cloud className="w-5 h-5 text-indigo-600" />
                  <h2 className="text-base font-bold text-slate-900">
                    GitHub Gist 실시간 동기화 (SM-T380 · 아이폰 XS · 부모 폰)
                  </h2>
                </div>
                <span
                  className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                    props.syncStatus === 'synced'
                      ? 'bg-emerald-100 text-emerald-700'
                      : props.syncStatus === 'error'
                        ? 'bg-rose-100 text-rose-700'
                        : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {props.syncStatus === 'synced'
                    ? '클라우드 연결됨'
                    : props.syncStatus === 'error'
                      ? '동기화 오류'
                      : '로컬 모드'}
                </span>
              </div>

              {props.syncError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
                  {props.syncError}
                </div>
              )}

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 space-y-1.5">
                <p className="font-bold text-slate-800">처음 설정하는 방법 (1분 완료)</p>
                <ol className="list-decimal list-inside space-y-1">
                  <li>
                    GitHub 로그인 → <b>Settings → Developer settings → Personal access tokens → Tokens (classic)</b> 이동
                  </li>
                  <li>
                    <b>Generate new token (classic)</b> 선택 후 <b>gist</b> 권한 하나만 체크해서 토큰 생성
                  </li>
                  <li>
                    아래에 토큰을 붙여넣고 <b>“새 비밀 Gist 자동 생성”</b> 버튼을 누르면 끝!
                  </li>
                  <li>
                    그 다음 <b>“기기 연결 코드 복사”</b>를 눌러 SM-T380과 아이폰 XS에서 붙여넣기만 하면 모든 기기가 자동 동기화됩니다.
                  </li>
                </ol>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-600">
                    GitHub Personal Access Token (gist 권한)
                  </label>
                  <input
                    type="password"
                    value={tokenInput}
                    onChange={(e) => setTokenInput(e.target.value)}
                    placeholder="ghp_... 또는 github_pat_..."
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-600">
                    Gist ID (처음이면 비워두고 아래 자동 생성 클릭)
                  </label>
                  <input
                    type="text"
                    value={gistIdInput}
                    onChange={(e) => setGistIdInput(e.target.value)}
                    placeholder="예: a1b2c3d4e5f6..."
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleCreateGist()}
                  className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700"
                >
                  새 비밀 Gist 자동 생성 & 연결
                </button>
                <button
                  type="button"
                  onClick={() => void handleConnectExistingGist('merge')}
                  className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800"
                >
                  기존 Gist에 연결 (병합)
                </button>
                <button
                  type="button"
                  onClick={() => void handleConnectExistingGist('pull-remote')}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-50"
                >
                  기존 Gist 데이터로 덮어쓰기
                </button>
                {props.syncConfig.enabled && (
                  <button
                    type="button"
                    onClick={() =>
                      void props.onApplySyncConfig(
                        { ...props.syncConfig, enabled: false },
                        'merge'
                      )
                    }
                    className="px-4 py-2 rounded-xl border border-rose-200 text-rose-600 text-xs font-bold hover:bg-rose-50"
                  >
                    동기화 해제
                  </button>
                )}
              </div>

              {/* Easy Multi-device transfer */}
              <div className="pt-3 border-t border-slate-100 grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <div className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                    <Smartphone className="w-4 h-4 text-slate-400" />
                    다른 기기(SM-T380 / 아이폰 XS)로 설정 보내기
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={!props.syncConfig.enabled}
                      onClick={() => void handleCopySetupCode(false)}
                      className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 disabled:opacity-40"
                    >
                      <Copy className="w-3.5 h-3.5" /> 기기 연결 코드 복사
                    </button>
                    <button
                      type="button"
                      disabled={!props.syncConfig.enabled}
                      onClick={() => void handleCopySetupCode(true)}
                      className="px-3 py-2 rounded-xl border border-indigo-200 bg-indigo-50 text-xs font-bold text-indigo-700 inline-flex items-center gap-1.5 disabled:opacity-40"
                    >
                      <Copy className="w-3.5 h-3.5" /> 원클릭 설정 링크 복사
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-bold text-slate-700">
                    다른 기기에서 받은 연결 코드 붙여넣기
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={pasteCode}
                      onChange={(e) => setPasteCode(e.target.value)}
                      placeholder="복사한 기기 연결 코드 입력"
                      className="flex-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => void handleApplyPastedCode()}
                      className="px-3 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-bold shrink-0"
                    >
                      연결
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {/* Children Profiles & General Settings */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <section className="bg-white rounded-2xl border border-slate-200 p-4 shadow-card space-y-3">
                <h2 className="text-sm font-bold text-slate-800">아이 프로필 설정</h2>
                {data.children.map((child) => (
                  <div
                    key={child.id}
                    className="p-3 rounded-xl border border-slate-200 space-y-2"
                  >
                    <div className="flex items-center gap-2">
                      <ChildAvatar child={child} size="md" />
                      <input
                        type="text"
                        value={child.name}
                        onChange={(e) =>
                          props.onUpdateChildProfile({ ...child, name: e.target.value })
                        }
                        className="flex-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm font-semibold"
                        placeholder="이름"
                      />
                      <input
                        type="text"
                        value={child.grade || ''}
                        onChange={(e) =>
                          props.onUpdateChildProfile({ ...child, grade: e.target.value })
                        }
                        className="w-24 rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
                        placeholder="학년"
                      />
                    </div>
                    <div className="flex items-center gap-1.5">
                      {(Object.keys(CHILD_COLOR_THEMES) as ChildColorKey[]).map((ck) => (
                        <button
                          key={ck}
                          type="button"
                          onClick={() =>
                            props.onUpdateChildProfile({ ...child, color: ck })
                          }
                          className={`w-6 h-6 rounded-full ${CHILD_COLOR_THEMES[ck].dot} ${
                            child.color === ck ? 'ring-2 ring-offset-2 ring-slate-900' : ''
                          }`}
                          title={CHILD_COLOR_THEMES[ck].label}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </section>

              <section className="bg-white rounded-2xl border border-slate-200 p-4 shadow-card space-y-3">
                <h2 className="text-sm font-bold text-slate-800">기본 설정 & 백업</h2>
                <div className="space-y-2">
                  <div>
                    <label className="text-xs text-slate-500">대시보드 제목</label>
                    <input
                      type="text"
                      value={familyTitle}
                      onChange={(e) => setFamilyTitle(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-xs text-slate-500">
                        부모 PIN (6자리 숫자)
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={newPin}
                        onChange={(e) =>
                          setNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))
                        }
                        className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-slate-500">
                        자동 동기화 간격(초)
                      </label>
                      <input
                        type="number"
                        min={15}
                        max={300}
                        value={syncInterval}
                        onChange={(e) => setSyncInterval(Number(e.target.value))}
                        className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (newPin.length !== 6) {
                        showNotice('PIN은 숫자 6자리여야 합니다.');
                        return;
                      }
                      props.onUpdateSettings({
                        familyTitle: familyTitle.trim() || '우리집 플래너',
                        parentPin: newPin,
                        syncIntervalSec: Math.max(15, syncInterval),
                      });
                      showNotice('설정이 저장되었습니다.');
                    }}
                    className="w-full py-2 rounded-xl bg-slate-900 text-white text-xs font-bold"
                  >
                    기본 설정 저장
                  </button>
                </div>

                <div className="pt-3 border-t border-slate-100 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleExportJson}
                    className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" /> JSON 백업
                  </button>
                  <label className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" /> JSON 복원
                    <input
                      type="file"
                      accept="application/json"
                      onChange={handleImportJson}
                      className="hidden"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm('샘플 데이터로 초기화할까요?')) {
                        props.onResetSampleData();
                        showNotice('샘플 데이터로 초기화되었습니다.');
                      }
                    }}
                    className="px-3 py-2 rounded-xl border border-rose-200 text-xs font-semibold text-rose-600"
                  >
                    샘플 초기화
                  </button>
                </div>
              </section>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
