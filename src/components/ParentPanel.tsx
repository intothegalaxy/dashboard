import React, { useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  Check,
  Cloud,
  Copy,
  Download,
  FolderPlus,
  Gift,
  ImagePlus,
  Pencil,
  Plus,
  RefreshCw,
  Settings,
  Smartphone,
  Sticker,
  Trash2,
  Upload,
  Wallet,
  X,
} from 'lucide-react';
import {
  CHILD_COLOR_THEMES,
  ChildColorKey,
  ChildProfile,
  DashboardData,
  GistSyncConfig,
  RewardItem,
  RoutineTemplate,
  SyncStatus,
  TimetableSlot,
  TodoTask,
  TuitionPayment,
  CalendarEvent,
} from '../types/dashboard';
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
import { ChildAvatar } from './ChildAvatar';
import { ParentScheduleManager } from './ParentScheduleManager';
import { ParentTuitionManager } from './ParentTuitionManager';

type AdminTab = 'schedule' | 'rewards' | 'tuition' | 'settings';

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
  onAddTuitionPayment: (
    input: Omit<TuitionPayment, 'id' | 'createdAt' | 'updatedAt'>
  ) => void;
  onUpdateTuitionPayment: (payment: TuitionPayment) => void;
  onDeleteTuitionPayment: (id: string) => void;
  onResetSampleData: () => void;
  onReplaceAllData: (next: DashboardData) => void;
}

export const ParentPanel: React.FC<ParentPanelProps> = (props) => {
  const { data, todayKey, onExit } = props;
  const [tab, setTab] = useState<AdminTab>('schedule');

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
  const [selectedFolderFilter, setSelectedFolderFilter] = useState<string>('all');
  const [uploadFolderId, setUploadFolderId] = useState<string>('');
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderEmoji, setNewFolderEmoji] = useState('📁');
  const [editingFolderId, setEditingFolderId] = useState<string | null>(null);
  const [editingFolderName, setEditingFolderName] = useState('');

  const effectiveUploadFolderId =
    selectedFolderFilter !== 'all' && selectedFolderFilter !== 'uncategorized'
      ? selectedFolderFilter
      : uploadFolderId || undefined;

  const showNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 3500);
  };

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

  const pendingRequests = data.pointLogs.filter(
    (l) => l.type === 'redeem' && l.status === 'pending'
  );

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
    { id: 'schedule', label: '스케줄 관리', icon: <Calendar className="w-4 h-4" /> },
    {
      id: 'rewards',
      label: '포인트·보상',
      icon: <Gift className="w-4 h-4" />,
      badge: pendingRequests.length || undefined,
    },
    { id: 'tuition', label: '수업료', icon: <Wallet className="w-4 h-4" /> },
    { id: 'settings', label: '설정·동기화', icon: <Settings className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-screen bg-slate-50 pb-10 overflow-x-hidden">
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

        {/* Sub-tab bar (4 simplified tabs) */}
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
        {/* ================= TAB 1: UNIFIED SCHEDULE MANAGER ================= */}
        {tab === 'schedule' && (
          <ParentScheduleManager
            data={data}
            todayKey={todayKey}
            onNotice={showNotice}
            onAddTask={props.onAddTask}
            onUpdateTask={props.onUpdateTask}
            onDeleteTask={props.onDeleteTask}
            onAddRoutine={props.onAddRoutine}
            onUpdateRoutine={props.onUpdateRoutine}
            onDeleteRoutine={props.onDeleteRoutine}
            onAddTimetableSlot={props.onAddTimetableSlot}
            onUpdateTimetableSlot={props.onUpdateTimetableSlot}
            onUpdateTimetableSlots={props.onUpdateTimetableSlots}
            onDeleteTimetableSlot={props.onDeleteTimetableSlot}
            onAddEvent={props.onAddEvent}
            onUpdateEvent={props.onUpdateEvent}
            onDeleteEvent={props.onDeleteEvent}
            onToggleRoutine={props.onToggleRoutine}
            onToggleTask={props.onToggleTask}
          />
        )}

        {/* ================= TAB 2: POINTS & REWARDS ================= */}
        {tab === 'rewards' && (
          <div className="space-y-4">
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
              <section className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-card overflow-hidden">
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
                    className="min-w-0 rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold"
                  />
                  <input
                    type="text"
                    placeholder="사유 (예: 스스로 정리정돈 칭찬)"
                    value={ptReason}
                    onChange={(e) => setPtReason(e.target.value)}
                    className="col-span-2 min-w-0 rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (!ptDelta) return;
                    props.onAddManualPointLog(
                      ptChild,
                      ptDelta,
                      ptReason.trim() ||
                        (ptDelta > 0 ? '부모님 칭찬 보너스' : '포인트 차감')
                    );
                    setPtReason('');
                    showNotice('포인트가 반영되었습니다.');
                  }}
                  className="w-full py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-bold"
                >
                  포인트 반영하기
                </button>
              </section>

              <section className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-card overflow-hidden">
                <h2 className="text-sm font-bold text-slate-800">보상 항목 관리</h2>
                <div className="grid grid-cols-4 gap-2">
                  <input
                    type="text"
                    value={rwEmoji}
                    onChange={(e) => setRwEmoji(e.target.value)}
                    className="min-w-0 rounded-xl border border-slate-200 px-2 py-2 text-center text-lg"
                    placeholder="🎁"
                  />
                  <input
                    type="text"
                    value={rwTitle}
                    onChange={(e) => setRwTitle(e.target.value)}
                    className="col-span-2 min-w-0 rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    placeholder="보상 이름"
                  />
                  <input
                    type="number"
                    min={10}
                    step={10}
                    value={rwCost}
                    onChange={(e) => setRwCost(Number(e.target.value))}
                    className="min-w-0 rounded-xl border border-slate-200 px-2 py-2 text-sm"
                    placeholder="포인트"
                  />
                </div>
                <input
                  type="text"
                  value={rwDesc}
                  onChange={(e) => setRwDesc(e.target.value)}
                  className="w-full min-w-0 rounded-xl border border-slate-200 px-3 py-2 text-sm"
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

        {/* ================= TAB 3: TUITION PAYMENTS ================= */}
        {tab === 'tuition' && (
          <ParentTuitionManager
            data={data}
            todayKey={todayKey}
            onNotice={showNotice}
            onAddTuitionPayment={props.onAddTuitionPayment}
            onUpdateTuitionPayment={props.onUpdateTuitionPayment}
            onDeleteTuitionPayment={props.onDeleteTuitionPayment}
          />
        )}

        {/* ================= TAB 4: SETTINGS, STICKERS & GITHUB GIST SYNC ================= */}
        {tab === 'settings' && (() => {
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
            <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <Cloud className="w-5 h-5 text-indigo-600" />
                  <h2 className="text-base font-bold text-slate-900">
                    GitHub Gist 실시간 동기화 (SM-T380 · 아이폰 · 부모 폰)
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
                    GitHub 로그인 →{' '}
                    <b>
                      Settings → Developer settings → Personal access tokens → Tokens
                      (classic)
                    </b>{' '}
                    이동
                  </li>
                  <li>
                    <b>Generate new token (classic)</b> 선택 후 <b>gist</b> 권한 하나만
                    체크해서 토큰 생성
                  </li>
                  <li>
                    아래에 토큰을 붙여넣고 <b>“새 비밀 Gist 자동 생성”</b> 버튼을 누르면
                    끝!
                  </li>
                  <li>
                    그 다음 <b>“원클릭 설정 링크 복사”</b>를 눌러 다른 가족 아이폰/탭에서
                    한 번 열면 모든 기기가 자동 동기화됩니다.
                  </li>
                </ol>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="min-w-0">
                  <label className="text-xs font-semibold text-slate-600">
                    GitHub Personal Access Token (gist 권한)
                  </label>
                  <input
                    type="password"
                    value={tokenInput}
                    onChange={(e) => setTokenInput(e.target.value)}
                    placeholder="ghp_... 또는 github_pat_..."
                    className="mt-1 w-full min-w-0 rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div className="min-w-0">
                  <label className="text-xs font-semibold text-slate-600">
                    Gist ID (처음이면 비워두고 아래 자동 생성 클릭)
                  </label>
                  <input
                    type="text"
                    value={gistIdInput}
                    onChange={(e) => setGistIdInput(e.target.value)}
                    placeholder="예: a1b2c3d4e5f6..."
                    className="mt-1 w-full min-w-0 rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono"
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

              <div className="pt-3 border-t border-slate-100 grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <div className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                    <Smartphone className="w-4 h-4 text-slate-400" />
                    다른 가족 기기로 설정 보내기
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
                      className="flex-1 min-w-0 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-mono"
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
                        className="flex-1 min-w-0 rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm font-semibold"
                        placeholder="이름"
                      />
                      <input
                        type="text"
                        value={child.grade || ''}
                        onChange={(e) =>
                          props.onUpdateChildProfile({ ...child, grade: e.target.value })
                        }
                        className="w-24 shrink-0 rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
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
                    <div className="min-w-0">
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
                        className="mt-1 w-full min-w-0 rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono"
                      />
                    </div>
                    <div className="min-w-0">
                      <label className="text-xs text-slate-500">
                        자동 동기화 간격(초)
                      </label>
                      <input
                        type="number"
                        min={15}
                        max={300}
                        value={syncInterval}
                        onChange={(e) => setSyncInterval(Number(e.target.value))}
                        className="mt-1 w-full min-w-0 rounded-xl border border-slate-200 px-3 py-2 text-sm"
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

            {/* Sticker Folder & Upload Management (inside Settings tab) */}
            <section className="bg-white rounded-2xl border border-slate-200 p-4 shadow-card space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <FolderPlus className="w-4 h-4 text-indigo-600" />
                  완료 스티커 관리 (폴더 · 업로드)
                </h2>
                <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-600">
                  전체 {data.stickers.length}개 · 약{' '}
                  {Math.round(
                    estimateStickerBytes(data.stickers.map((s) => s.dataUrl)) / 1024
                  )}
                  KB
                </span>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newFolderEmoji}
                  onChange={(e) => setNewFolderEmoji(e.target.value)}
                  className="w-12 shrink-0 rounded-xl border border-slate-200 px-2 py-2 text-center text-base"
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
                  className="flex-1 min-w-0 rounded-xl border border-slate-200 px-3 py-2 text-sm"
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

              <div className="pt-2 border-t border-slate-100 space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <h3 className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                    <Sticker className="w-4 h-4 text-indigo-600" />
                    스티커 업로드 (GIF/WebP → 정적 스티커 자동 변환)
                  </h3>

                  {(selectedFolderFilter === 'all' ||
                    selectedFolderFilter === 'uncategorized') && (
                    <div className="flex items-center gap-1.5 text-xs">
                      <span className="text-slate-500 font-semibold">넣을 폴더:</span>
                      <select
                        value={uploadFolderId}
                        onChange={(e) => setUploadFolderId(e.target.value)}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700"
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
                  className={`block cursor-pointer rounded-2xl border-2 border-dashed p-6 text-center transition-colors ${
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

                {filteredStickers.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-4">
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
              </div>
            </section>
          </div>
          );
        })()}
      </main>
    </div>
  );
};
