import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Check,
  Clock,
  ListTodo,
  Pencil,
  Plus,
  Printer,
  Repeat,
  Trash2,
  X,
} from 'lucide-react';
import {
  CalendarEvent,
  DashboardData,
  EVENT_CATEGORY_META,
  EventCategory,
  ITEM_COLOR_KEYS,
  ITEM_COLOR_THEMES,
  ItemColorKey,
  RoutineTemplate,
  TASK_CATEGORY_META,
  TIMETABLE_CATEGORY_META,
  TaskCategory,
  TimetableCategory,
  TimetableSlot,
  TodoTask,
} from '../types/dashboard';
import { DAY_LABELS, WEEK_ORDER_MON_FIRST, timeToMinutes } from '../utils/date';
import { TimetableView } from './TimetableView';
import { ScheduleView } from './ScheduleView';
import { ChildAvatar } from './ChildAvatar';

type ScheduleKind = 'timetable' | 'event' | 'routine' | 'task';
type ListKindFilter = 'all' | ScheduleKind;
type PreviewMode = 'timetable' | 'calendar';

interface ParentScheduleManagerProps {
  data: DashboardData;
  todayKey: string;
  onNotice: (msg: string) => void;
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
  onAddEvent: (input: Omit<CalendarEvent, 'id' | 'updatedAt'>) => void;
  onUpdateEvent: (event: CalendarEvent) => void;
  onDeleteEvent: (id: string) => void;
  onToggleRoutine: (childId: string, dateKey: string, routine: RoutineTemplate) => void;
  onToggleTask: (taskId: string) => void;
}

const KIND_OPTIONS: {
  id: ScheduleKind;
  label: string;
  sub: string;
  icon: React.ReactNode;
}[] = [
  {
    id: 'timetable',
    label: '고정 시간표',
    sub: '학교·학원 요일 반복',
    icon: <Clock className="w-3.5 h-3.5" />,
  },
  {
    id: 'event',
    label: '일간·주간 일정',
    sub: '특별 일정·시험·가족',
    icon: <Calendar className="w-3.5 h-3.5" />,
  },
  {
    id: 'routine',
    label: '반복 루틴',
    sub: '매일·요일 할 일(+P)',
    icon: <Repeat className="w-3.5 h-3.5" />,
  },
  {
    id: 'task',
    label: '특정 날짜 할 일',
    sub: '하루 과제·숙제(+P)',
    icon: <ListTodo className="w-3.5 h-3.5" />,
  },
];

export const ParentScheduleManager: React.FC<ParentScheduleManagerProps> = ({
  data,
  todayKey,
  onNotice,
  onAddTask,
  onUpdateTask,
  onDeleteTask,
  onAddRoutine,
  onUpdateRoutine,
  onDeleteRoutine,
  onAddTimetableSlot,
  onUpdateTimetableSlot,
  onUpdateTimetableSlots,
  onDeleteTimetableSlot,
  onAddEvent,
  onUpdateEvent,
  onDeleteEvent,
  onToggleRoutine,
  onToggleTask,
}) => {
  const formRef = useRef<HTMLElement | null>(null);

  const [kind, setKind] = useState<ScheduleKind>('timetable');
  const [listChildFilter, setListChildFilter] = useState<string>('all');
  const [listKindFilter, setListKindFilter] = useState<ListKindFilter>('all');
  const [previewMode, setPreviewMode] = useState<PreviewMode>('timetable');
  const [previewChild, setPreviewChild] = useState<string>('all');
  const [printFixedOnly, setPrintFixedOnly] = useState(true);

  // --- Timetable form ---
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

  // --- Event form ---
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [evScope, setEvScope] = useState<string>('family');
  const [evTitle, setEvTitle] = useState('');
  const [evDate, setEvDate] = useState(todayKey);
  const [evEndDate, setEvEndDate] = useState('');
  const [evStart, setEvStart] = useState('');
  const [evEnd, setEvEnd] = useState('');
  const [evCat, setEvCat] = useState<EventCategory>('family');
  const [evMemo, setEvMemo] = useState('');
  const [evColor, setEvColor] = useState<ItemColorKey | undefined>(undefined);

  // --- Routine form ---
  const [editingRoutineId, setEditingRoutineId] = useState<string | null>(null);
  const [rtChild, setRtChild] = useState<string>('all');
  const [rtTitle, setRtTitle] = useState('');
  const [rtCat, setRtCat] = useState<TaskCategory>('habit');
  const [rtPoints, setRtPoints] = useState(10);
  const [rtDays, setRtDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [rtTime, setRtTime] = useState('');
  const [rtColor, setRtColor] = useState<ItemColorKey | undefined>(undefined);

  // --- One-off Task form ---
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [taskChild, setTaskChild] = useState<string>(data.children[0]?.id || 'child_1');
  const [taskDate, setTaskDate] = useState(todayKey);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskCat, setTaskCat] = useState<TaskCategory>('study');
  const [taskPoints, setTaskPoints] = useState(15);
  const [taskTime, setTaskTime] = useState('');
  const [taskColor, setTaskColor] = useState<ItemColorKey | undefined>(undefined);

  const toggleDayInList = (list: number[], day: number) =>
    list.includes(day) ? list.filter((d) => d !== day) : [...list, day];

  const clearAllEdits = () => {
    setEditingTimetableId(null);
    setTtBatchEdit(false);
    setEditingEventId(null);
    setEditingRoutineId(null);
    setEditingTaskId(null);
  };

  const resetTimetableForm = () => {
    setEditingTimetableId(null);
    setTtBatchEdit(false);
    setTtTitle('');
    setTtLocation('');
    setTtColor(undefined);
  };

  const resetEventForm = () => {
    setEditingEventId(null);
    setEvTitle('');
    setEvMemo('');
    setEvEndDate('');
    setEvStart('');
    setEvEnd('');
    setEvColor(undefined);
  };

  const resetRoutineForm = () => {
    setEditingRoutineId(null);
    setRtTitle('');
    setRtTime('');
    setRtColor(undefined);
  };

  const resetTaskForm = () => {
    setEditingTaskId(null);
    setTaskTitle('');
    setTaskTime('');
    setTaskColor(undefined);
  };

  const scrollToForm = () => {
    window.setTimeout(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 30);
  };

  // Sibling timetable slots for batch edit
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

  const isAnyEditing = Boolean(
    editingTimetableId || editingEventId || editingRoutineId || editingTaskId
  );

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

  const matchesChild = (ownerId: string) =>
    listChildFilter === 'all' ||
    ownerId === 'all' ||
    ownerId === 'family' ||
    ownerId === listChildFilter;

  const filteredTimetable =
    listKindFilter === 'all' || listKindFilter === 'timetable'
      ? data.timetable
          .filter((s) => matchesChild(s.childId))
          .sort(
            (a, b) =>
              a.dayOfWeek - b.dayOfWeek || a.startTime.localeCompare(b.startTime)
          )
      : [];

  const filteredEvents =
    listKindFilter === 'all' || listKindFilter === 'event'
      ? data.events
          .filter((e) => matchesChild(e.scope))
          .sort((a, b) => a.date.localeCompare(b.date))
      : [];

  const filteredRoutines =
    listKindFilter === 'all' || listKindFilter === 'routine'
      ? data.routines.filter((r) => matchesChild(r.childId))
      : [];

  const filteredTasks =
    listKindFilter === 'all' || listKindFilter === 'task'
      ? data.tasks
          .filter((t) => matchesChild(t.childId))
          .sort((a, b) => b.date.localeCompare(a.date))
      : [];

  const totalCount =
    data.timetable.length +
    data.events.length +
    data.routines.length +
    data.tasks.length;

  const handlePrintTimetable = () => {
    if (previewMode !== 'timetable') {
      setPreviewMode('timetable');
      window.setTimeout(() => window.print(), 80);
    } else {
      window.print();
    }
  };

  return (
    <div className="space-y-5">
      {/* Unified Add/Edit Form + Unified Registered List */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 no-print">
        {/* LEFT: Unified Form */}
        <section
          ref={formRef}
          className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-4 space-y-3.5 shadow-card overflow-hidden"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900">
              {isAnyEditing ? '스케줄 수정' : '새 스케줄 추가'}
            </h2>
            {isAnyEditing && (
              <button
                type="button"
                onClick={() => {
                  resetTimetableForm();
                  resetEventForm();
                  resetRoutineForm();
                  resetTaskForm();
                }}
                className="text-xs font-semibold text-slate-500 hover:text-slate-700"
              >
                수정 취소
              </button>
            )}
          </div>

          {/* 4-way Type Selector */}
          <div className="grid grid-cols-2 gap-1.5">
            {KIND_OPTIONS.map((opt) => {
              const active = kind === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    clearAllEdits();
                    setKind(opt.id);
                  }}
                  className={`p-2 rounded-xl border text-left transition-colors min-w-0 ${
                    active
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <div className="text-xs font-bold flex items-center gap-1 truncate">
                    {opt.icon}
                    <span className="truncate">{opt.label}</span>
                  </div>
                  <div
                    className={`text-[10px] truncate mt-0.5 ${
                      active ? 'text-indigo-100' : 'text-slate-400'
                    }`}
                  >
                    {opt.sub}
                  </div>
                </button>
              );
            })}
          </div>

          {/* ========== FORM A: FIXED TIMETABLE ========== */}
          {kind === 'timetable' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <div className="min-w-0">
                  <label className="block text-[11px] text-slate-500 mb-1">대상</label>
                  <select
                    value={ttChild}
                    onChange={(e) => setTtChild(e.target.value)}
                    className="w-full min-w-0 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs sm:text-sm"
                  >
                    <option value="all">👨‍👩‍👧‍👦 공통</option>
                    {data.children.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="min-w-0">
                  <label className="block text-[11px] text-slate-500 mb-1">분류</label>
                  <select
                    value={ttCat}
                    onChange={(e) => setTtCat(e.target.value as TimetableCategory)}
                    className="w-full min-w-0 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs sm:text-sm"
                  >
                    {Object.entries(TIMETABLE_CATEGORY_META).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <input
                type="text"
                placeholder="일정 이름 (예: 영어 학원, 태권도)"
                value={ttTitle}
                onChange={(e) => setTtTitle(e.target.value)}
                className="w-full min-w-0 rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />

              <div className="grid grid-cols-2 gap-2">
                <div className="min-w-0">
                  <label className="block text-[11px] text-slate-500 mb-1">시작 시간</label>
                  <input
                    type="time"
                    value={ttStart}
                    onChange={(e) => setTtStart(e.target.value)}
                    className="w-full min-w-0 max-w-full rounded-xl border border-slate-200 bg-white px-2 py-2 text-xs sm:text-sm"
                  />
                </div>
                <div className="min-w-0">
                  <label className="block text-[11px] text-slate-500 mb-1">종료 시간</label>
                  <input
                    type="time"
                    value={ttEnd}
                    onChange={(e) => setTtEnd(e.target.value)}
                    className="w-full min-w-0 max-w-full rounded-xl border border-slate-200 bg-white px-2 py-2 text-xs sm:text-sm"
                  />
                </div>
              </div>

              <input
                type="text"
                placeholder="장소/메모 (선택, 예: 상가 3층)"
                value={ttLocation}
                onChange={(e) => setTtLocation(e.target.value)}
                className="w-full min-w-0 rounded-xl border border-slate-200 px-3 py-2 text-sm"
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
                    {editingTimetableId ? '요일 변경 (1개 선택)' : '반복 요일 선택'}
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
                        onUpdateTimetableSlots(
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
                        onNotice(
                          `같은 이름 시간표 ${matchingSiblingSlots.length}개 요일이 일괄 수정되었습니다.`
                        );
                      } else if (editingTimetableOrig) {
                        onUpdateTimetableSlot({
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
                        onNotice('고정 시간표가 수정되었습니다.');
                      }
                      resetTimetableForm();
                    } else {
                      for (const dayOfWeek of ttDays) {
                        onAddTimetableSlot({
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
                      onNotice(`${ttDays.length}개 요일에 고정 시간표가 추가되었습니다.`);
                    }
                  }}
                  className="flex-1 py-2.5 rounded-xl bg-indigo-600 disabled:opacity-40 text-white text-sm font-bold inline-flex items-center justify-center gap-1.5"
                >
                  {editingTimetableId ? (
                    <>
                      <Check className="w-4 h-4" />
                      {ttBatchEdit && matchingSiblingSlots.length > 1
                        ? `${matchingSiblingSlots.length}개 요일 일괄 저장`
                        : '고정 시간표 수정 저장'}
                    </>
                  ) : (
                    <>
                      <Plus className="w-4 h-4" /> 고정 시간표 추가
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {/* ========== FORM B: CALENDAR EVENT (일간/주간/월간 일정) ========== */}
          {kind === 'event' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <div className="min-w-0">
                  <label className="block text-[11px] text-slate-500 mb-1">대상</label>
                  <select
                    value={evScope}
                    onChange={(e) => setEvScope(e.target.value)}
                    className="w-full min-w-0 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs sm:text-sm"
                  >
                    <option value="family">👨‍👩‍👧‍👦 가족 공통</option>
                    {data.children.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="min-w-0">
                  <label className="block text-[11px] text-slate-500 mb-1">분류</label>
                  <select
                    value={evCat}
                    onChange={(e) => setEvCat(e.target.value as EventCategory)}
                    className="w-full min-w-0 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs sm:text-sm"
                  >
                    {Object.entries(EVENT_CATEGORY_META).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <input
                type="text"
                placeholder="일정 제목 (예: 수학 단원평가, 치과 예약)"
                value={evTitle}
                onChange={(e) => setEvTitle(e.target.value)}
                className="w-full min-w-0 rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />

              <div className="grid grid-cols-2 gap-2">
                <div className="min-w-0">
                  <label className="block text-[11px] text-slate-500 mb-1">시작 날짜</label>
                  <input
                    type="date"
                    value={evDate}
                    onChange={(e) => setEvDate(e.target.value)}
                    className="w-full min-w-0 max-w-full rounded-xl border border-slate-200 bg-white px-2 py-2 text-xs sm:text-sm"
                  />
                </div>
                <div className="min-w-0">
                  <label className="block text-[11px] text-slate-500 mb-1">종료 날짜 (선택)</label>
                  <div className="relative min-w-0">
                    <input
                      type="date"
                      value={evEndDate}
                      onChange={(e) => setEvEndDate(e.target.value)}
                      className="w-full min-w-0 max-w-full rounded-xl border border-slate-200 bg-white px-2 py-2 text-xs sm:text-sm"
                    />
                    {evEndDate && (
                      <button
                        type="button"
                        onClick={() => setEvEndDate('')}
                        className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-slate-400 hover:bg-slate-500 text-white flex items-center justify-center"
                        title="종료 날짜 지우기"
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="min-w-0">
                  <label className="block text-[11px] text-slate-500 mb-1">시작 시간 (선택)</label>
                  <div className="relative min-w-0">
                    <input
                      type="time"
                      value={evStart}
                      onChange={(e) => setEvStart(e.target.value)}
                      className="w-full min-w-0 max-w-full rounded-xl border border-slate-200 bg-white px-2 py-2 text-xs sm:text-sm"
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
                <div className="min-w-0">
                  <label className="block text-[11px] text-slate-500 mb-1">종료 시간 (선택)</label>
                  <div className="relative min-w-0">
                    <input
                      type="time"
                      value={evEnd}
                      onChange={(e) => setEvEnd(e.target.value)}
                      className="w-full min-w-0 max-w-full rounded-xl border border-slate-200 bg-white px-2 py-2 text-xs sm:text-sm"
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
                className="w-full min-w-0 rounded-xl border border-slate-200 px-3 py-2 text-sm"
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
                        onUpdateEvent({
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
                        onNotice('일정이 수정되었습니다.');
                      }
                      resetEventForm();
                    } else {
                      onAddEvent({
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
                      onNotice('일정이 추가되었습니다.');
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
            </div>
          )}

          {/* ========== FORM C: REPEATING ROUTINE (반복 루틴) ========== */}
          {kind === 'routine' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <div className="min-w-0">
                  <label className="block text-[11px] text-slate-500 mb-1">대상</label>
                  <select
                    value={rtChild}
                    onChange={(e) => setRtChild(e.target.value)}
                    className="w-full min-w-0 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs sm:text-sm"
                  >
                    <option value="all">👨‍👩‍👧‍👦 둘 다 공통</option>
                    {data.children.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="min-w-0">
                  <label className="block text-[11px] text-slate-500 mb-1">분류</label>
                  <select
                    value={rtCat}
                    onChange={(e) => setRtCat(e.target.value as TaskCategory)}
                    className="w-full min-w-0 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs sm:text-sm"
                  >
                    {Object.entries(TASK_CATEGORY_META).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <input
                type="text"
                placeholder="반복 루틴 이름 (예: 하루 30분 독서)"
                value={rtTitle}
                onChange={(e) => setRtTitle(e.target.value)}
                className="w-full min-w-0 rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />

              <div className="grid grid-cols-2 gap-2">
                <div className="min-w-0">
                  <label className="block text-[11px] text-slate-500 mb-1">완료 포인트</label>
                  <input
                    type="number"
                    min={0}
                    step={5}
                    value={rtPoints}
                    onChange={(e) => setRtPoints(Number(e.target.value))}
                    className="w-full min-w-0 rounded-xl border border-slate-200 px-2.5 py-2 text-xs sm:text-sm"
                  />
                </div>
                <div className="min-w-0">
                  <label className="block text-[11px] text-slate-500 mb-1">추천 시간 (선택)</label>
                  <div className="relative min-w-0">
                    <input
                      type="time"
                      value={/^\d{2}:\d{2}$/.test(rtTime) ? rtTime : ''}
                      onChange={(e) => setRtTime(e.target.value)}
                      className="w-full min-w-0 max-w-full rounded-xl border border-slate-200 bg-white px-2 py-2 text-xs sm:text-sm"
                    />
                    {rtTime && (
                      <button
                        type="button"
                        onClick={() => setRtTime('')}
                        className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-slate-400 hover:bg-slate-500 text-white flex items-center justify-center"
                        title="시간 지우기"
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    )}
                  </div>
                </div>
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
                        onUpdateRoutine({
                          ...orig,
                          childId: rtChild,
                          title: rtTitle.trim(),
                          category: rtCat,
                          points: rtPoints,
                          daysOfWeek: rtDays,
                          timeHint: rtTime.trim() || undefined,
                          color: rtColor,
                        });
                        onNotice('반복 루틴이 수정되었습니다.');
                      }
                      resetRoutineForm();
                    } else {
                      onAddRoutine({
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
                      onNotice('반복 루틴이 추가되었습니다.');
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
            </div>
          )}

          {/* ========== FORM D: DATE-SPECIFIC TASK (특정 날짜 할 일) ========== */}
          {kind === 'task' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <div className="min-w-0">
                  <label className="block text-[11px] text-slate-500 mb-1">대상</label>
                  <select
                    value={taskChild}
                    onChange={(e) => setTaskChild(e.target.value)}
                    className="w-full min-w-0 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs sm:text-sm"
                  >
                    {data.children.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="min-w-0">
                  <label className="block text-[11px] text-slate-500 mb-1">날짜</label>
                  <input
                    type="date"
                    value={taskDate}
                    onChange={(e) => setTaskDate(e.target.value)}
                    className="w-full min-w-0 max-w-full rounded-xl border border-slate-200 bg-white px-2 py-2 text-xs sm:text-sm"
                  />
                </div>
              </div>

              <input
                type="text"
                placeholder="할 일 내용 (예: 국어 숙제 3쪽 풀기)"
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                className="w-full min-w-0 rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />

              <div className="grid grid-cols-2 gap-2">
                <div className="min-w-0">
                  <label className="block text-[11px] text-slate-500 mb-1">분류</label>
                  <select
                    value={taskCat}
                    onChange={(e) => setTaskCat(e.target.value as TaskCategory)}
                    className="w-full min-w-0 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs sm:text-sm"
                  >
                    {Object.entries(TASK_CATEGORY_META).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="min-w-0">
                  <label className="block text-[11px] text-slate-500 mb-1">완료 포인트</label>
                  <input
                    type="number"
                    min={0}
                    step={5}
                    value={taskPoints}
                    onChange={(e) => setTaskPoints(Number(e.target.value))}
                    className="w-full min-w-0 rounded-xl border border-slate-200 px-2.5 py-2 text-xs sm:text-sm"
                  />
                </div>
              </div>

              <div className="min-w-0">
                <label className="block text-[11px] text-slate-500 mb-1">
                  시작 시간 (선택 · 입력 시 시간표/일정에 표시)
                </label>
                <div className="relative min-w-0">
                  <input
                    type="time"
                    value={/^\d{2}:\d{2}$/.test(taskTime) ? taskTime : ''}
                    onChange={(e) => setTaskTime(e.target.value)}
                    className="w-full min-w-0 max-w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs sm:text-sm"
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
                        onUpdateTask({
                          ...orig,
                          childId: taskChild,
                          date: taskDate,
                          title: taskTitle.trim(),
                          category: taskCat,
                          points: taskPoints,
                          timeHint: taskTime.trim() || undefined,
                          color: taskColor,
                        });
                        onNotice('할 일이 수정되었습니다.');
                      }
                      resetTaskForm();
                    } else {
                      onAddTask({
                        childId: taskChild,
                        date: taskDate,
                        title: taskTitle.trim(),
                        category: taskCat,
                        points: taskPoints,
                        timeHint: taskTime.trim() || undefined,
                        color: taskColor,
                      });
                      resetTaskForm();
                      onNotice('할 일이 추가되었습니다.');
                    }
                  }}
                  className="flex-1 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-bold inline-flex items-center justify-center gap-1.5"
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
            </div>
          )}
        </section>

        {/* RIGHT: Unified Registered List */}
        <section className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-800">
              등록된 스케줄 ({totalCount})
            </h2>
            <select
              value={listChildFilter}
              onChange={(e) => setListChildFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold"
            >
              <option value="all">전체 아이</option>
              {data.children.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {/* Kind filter pills */}
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'all', label: `전체 (${totalCount})` },
                { id: 'timetable', label: `고정 시간표 (${data.timetable.length})` },
                { id: 'event', label: `일정 (${data.events.length})` },
                { id: 'routine', label: `반복 루틴 (${data.routines.length})` },
                { id: 'task', label: `날짜 할 일 (${data.tasks.length})` },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setListKindFilter(f.id)}
                className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border transition-colors ${
                  listKindFilter === f.id
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="space-y-2 max-h-[540px] overflow-y-auto pr-0.5">
            {/* Fixed Timetable Items */}
            {filteredTimetable.map((slot) => {
              const owner =
                slot.childId === 'all'
                  ? '공통'
                  : data.children.find((c) => c.id === slot.childId)?.name;
              const colorStyle = slot.color ? ITEM_COLOR_THEMES[slot.color] : undefined;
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
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 shrink-0">
                        시간표
                      </span>
                      <span className="font-bold text-indigo-700">
                        {DAY_LABELS[slot.dayOfWeek]} {slot.startTime}–{slot.endTime}
                      </span>
                      <span className="font-semibold text-slate-800 truncate">
                        {slot.title}
                      </span>
                      <span className="text-slate-500">({owner})</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        clearAllEdits();
                        setKind('timetable');
                        const siblings = data.timetable.filter(
                          (s) => s.childId === slot.childId && s.title === slot.title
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
                        scrollToForm();
                      }}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-white/70"
                      title="수정"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (editingTimetableId === slot.id) resetTimetableForm();
                        onDeleteTimetableSlot(slot.id);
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

            {/* Calendar Event Items */}
            {filteredEvents.map((ev) => {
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
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 shrink-0">
                        일정
                      </span>
                      <span className="font-bold text-slate-800 truncate">{ev.title}</span>
                      <span className="text-slate-500">({owner})</span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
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
                        clearAllEdits();
                        setKind('event');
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
                        scrollToForm();
                      }}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-white/70"
                      title="수정"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (editingEventId === ev.id) resetEventForm();
                        onDeleteEvent(ev.id);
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

            {/* Routine Items */}
            {filteredRoutines.map((r) => {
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
                  className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border text-xs transition-opacity ${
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
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-violet-100 text-violet-800 shrink-0">
                        루틴
                      </span>
                      <span
                        className={`font-semibold truncate ${
                          r.active ? 'text-slate-800' : 'line-through text-slate-400'
                        }`}
                      >
                        {r.title}
                      </span>
                      <span className="text-slate-500">({owner})</span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {daysStr} · +{r.points}P {r.timeHint ? `· ${r.timeHint}` : ''}
                      {!r.active ? ' · 일시정지' : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateRoutine({ ...r, active: !r.active });
                        onNotice(
                          r.active
                            ? `"${r.title}" 루틴을 잠시 껐습니다.`
                            : `"${r.title}" 루틴을 다시 켰습니다.`
                        );
                      }}
                      className={`px-2 py-1 rounded-full text-[10px] font-bold border transition-colors ${
                        r.active
                          ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                          : 'bg-slate-200 text-slate-500 border-slate-300'
                      }`}
                      title="방학/휴식 시 루틴 잠시 끄기·켜기"
                    >
                      {r.active ? 'ON' : '꺼짐'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        clearAllEdits();
                        setKind('routine');
                        setEditingRoutineId(r.id);
                        setRtChild(r.childId);
                        setRtTitle(r.title);
                        setRtCat(r.category);
                        setRtPoints(r.points);
                        setRtDays(r.daysOfWeek);
                        setRtTime(r.timeHint || '');
                        setRtColor(r.color);
                        scrollToForm();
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
                        onDeleteRoutine(r.id);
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

            {/* Date-specific Task Items */}
            {filteredTasks.map((t) => {
              const child = data.children.find((c) => c.id === t.childId);
              const colorStyle = t.color ? ITEM_COLOR_THEMES[t.color] : undefined;
              const isEditing = editingTaskId === t.id;
              return (
                <div
                  key={t.id}
                  className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border text-xs ${
                    isEditing
                      ? 'ring-2 ring-indigo-500 border-indigo-400 bg-indigo-50/40'
                      : colorStyle
                        ? colorStyle.card
                        : 'bg-slate-50 border-slate-100'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 shrink-0">
                        할 일
                      </span>
                      <ChildAvatar child={child} size="xs" />
                      <span className="font-semibold text-slate-800 truncate">
                        {t.title}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {t.date}
                      {t.timeHint ? ` · ${t.timeHint}` : ''} · +{t.points}P{' '}
                      {t.completed ? '· 완료됨' : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        clearAllEdits();
                        setKind('task');
                        setEditingTaskId(t.id);
                        setTaskChild(t.childId);
                        setTaskDate(t.date);
                        setTaskTitle(t.title);
                        setTaskCat(t.category);
                        setTaskPoints(t.points);
                        setTaskTime(t.timeHint || '');
                        setTaskColor(t.color);
                        scrollToForm();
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
                        onDeleteTask(t.id);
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

            {filteredTimetable.length === 0 &&
              filteredEvents.length === 0 &&
              filteredRoutines.length === 0 &&
              filteredTasks.length === 0 && (
                <p className="text-xs text-slate-400 text-center py-10">
                  해당 조건의 스케줄이 없습니다.
                </p>
              )}
          </div>
        </section>
      </div>

      {/* Unified Kid-Facing Preview & Print Section */}
      <section className="bg-white rounded-2xl border border-slate-200 p-4 shadow-card space-y-4 print-clean-card">
        {/* Print-only title header */}
        <div className="hidden print-only pb-2 border-b border-slate-300">
          <h2 className="text-xl font-extrabold text-slate-900">
            {data.settings.familyTitle} —{' '}
            {previewChild === 'all'
              ? '전체 주간 시간표'
              : `${data.children.find((c) => c.id === previewChild)?.name || ''} 주간 시간표`}
          </h2>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 no-print">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-sm font-bold text-slate-800">아이 화면 미리보기</h2>
            <div className="inline-flex bg-slate-100 p-0.5 rounded-xl">
              <button
                type="button"
                onClick={() => setPreviewMode('timetable')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold ${
                  previewMode === 'timetable'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-500'
                }`}
              >
                주간 시간표
              </button>
              <button
                type="button"
                onClick={() => setPreviewMode('calendar')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold ${
                  previewMode === 'calendar'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-500'
                }`}
              >
                일간·주간 일정
              </button>
            </div>

            <div className="inline-flex bg-slate-100 p-0.5 rounded-xl">
              {data.children.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setPreviewChild(c.id)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors inline-flex items-center gap-1 ${
                    previewChild === c.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <ChildAvatar child={c} size="xs" /> {c.name}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setPreviewChild('all')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors ${
                  previewChild === 'all'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                둘 다 보기
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={printFixedOnly}
                onChange={(e) => setPrintFixedOnly(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span>고정 시간표(학교·학원)만 출력</span>
            </label>

            <button
              type="button"
              onClick={handlePrintTimetable}
              className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm"
            >
              <Printer className="w-4 h-4" />
              시간표 프린트
            </button>
          </div>
        </div>

        {previewMode === 'timetable' ? (
          <TimetableView
            data={data}
            todayKey={todayKey}
            selectedChildId={previewChild === 'all' ? 'both' : previewChild}
            fixedOnly={printFixedOnly}
          />
        ) : (
          <ScheduleView
            data={data}
            todayKey={todayKey}
            selectedChildId={previewChild === 'all' ? 'both' : previewChild}
            onToggleRoutine={onToggleRoutine}
            onToggleTask={onToggleTask}
            onOpenCompletionSticker={() => {}}
          />
        )}
      </section>
    </div>
  );
};
