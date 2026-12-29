import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Check,
  CheckSquare,
  Clock,
  Pencil,
  Plus,
  Printer,
  Repeat,
  Trash2,
  X,
} from 'lucide-react';
import {
  CalendarEvent,
  CHILD_COLOR_THEMES,
  DashboardData,
  ITEM_COLOR_KEYS,
  ITEM_COLOR_THEMES,
  ItemColorKey,
  RoutineTemplate,
  TimetableSlot,
  TodoTask,
} from '../types/dashboard';
import { DAY_LABELS, WEEK_ORDER_MON_FIRST, timeToMinutes } from '../utils/date';
import { TimetableView } from './TimetableView';
import { ScheduleView } from './ScheduleView';
import { ChildAvatar } from './ChildAvatar';

type EntryMode = 'schedule' | 'event';
type ScheduleSubMode = 'timetable' | 'checklist';
type TimeInputMode = 'same' | 'perDay';
type EventDateMode = 'single' | 'multi';
type ListFilter = 'all' | 'schedule' | 'event';
type PreviewMode = 'timetable' | 'calendar';

interface DayTimeRange {
  start: string;
  end: string;
}

interface TimetableGroup {
  key: string;
  childId: string;
  title: string;
  slots: TimetableSlot[];
  color?: ItemColorKey;
  location?: string;
}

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
  onSaveTimetableGroup: (
    existingSlotIds: string[],
    entries: Omit<TimetableSlot, 'id' | 'updatedAt'>[]
  ) => void;
  onDeleteTimetableSlots: (slotIds: string[]) => void;
  onAddEvent: (input: Omit<CalendarEvent, 'id' | 'updatedAt'>) => void;
  onUpdateEvent: (event: CalendarEvent) => void;
  onDeleteEvent: (id: string) => void;
  onToggleRoutine: (childId: string, dateKey: string, routine: RoutineTemplate) => void;
  onToggleTask: (taskId: string) => void;
}

const DAY_SORT_INDEX: Record<number, number> = {
  1: 0,
  2: 1,
  3: 2,
  4: 3,
  5: 4,
  6: 5,
  0: 6,
};

function sortDaysMonFirst(days: number[]): number[] {
  return [...days].sort((a, b) => (DAY_SORT_INDEX[a] ?? 7) - (DAY_SORT_INDEX[b] ?? 7));
}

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
  onSaveTimetableGroup,
  onDeleteTimetableSlots,
  onAddEvent,
  onUpdateEvent,
  onDeleteEvent,
  onToggleRoutine,
  onToggleTask,
}) => {
  const formRef = useRef<HTMLElement | null>(null);

  // Top mode: 스케줄 (반복 요일) vs 이벤트 (특정 날짜)
  const [mode, setMode] = useState<EntryMode>('schedule');
  const [listChildFilter, setListChildFilter] = useState<string>('all');
  const [listFilter, setListFilter] = useState<ListFilter>('all');
  const [previewMode, setPreviewMode] = useState<PreviewMode>('timetable');
  const [previewChild, setPreviewChild] = useState<string>('all');
  const [printFixedOnly, setPrintFixedOnly] = useState(true);

  // --- MODE 1: 스케줄 (반복 요일: 고정 시간표 OR 반복 체크 할 일) ---
  const [scheduleSubMode, setScheduleSubMode] = useState<ScheduleSubMode>('timetable');
  const [editingTimetableIds, setEditingTimetableIds] = useState<string[]>([]);
  const [editingRoutineId, setEditingRoutineId] = useState<string | null>(null);

  const [scChild, setScChild] = useState<string>(data.children[0]?.id || 'child_1');
  const [scTitle, setScTitle] = useState('');
  const [scDays, setScDays] = useState<number[]>([1, 3, 5]);
  const [timeInputMode, setTimeInputMode] = useState<TimeInputMode>('same');
  const [sameStart, setSameStart] = useState('15:00');
  const [sameEnd, setSameEnd] = useState('16:30');
  const [perDayTimes, setPerDayTimes] = useState<Record<number, DayTimeRange>>({
    1: { start: '15:00', end: '16:30' },
    3: { start: '15:00', end: '16:30' },
    5: { start: '15:00', end: '16:30' },
  });
  const [scLocation, setScLocation] = useState('');
  const [scRoutineTime, setScRoutineTime] = useState('');
  const [scColor, setScColor] = useState<ItemColorKey | undefined>(undefined);

  // --- MODE 2: 이벤트 (특정 날짜: 일정 OR 체크 할 일) ---
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);

  const [evChild, setEvChild] = useState<string>(data.children[0]?.id || 'child_1');
  const [evTitle, setEvTitle] = useState('');
  const [evDateMode, setEvDateMode] = useState<EventDateMode>('single');
  const [evDate, setEvDate] = useState(todayKey);
  const [evEndDate, setEvEndDate] = useState('');
  const [evMultiDates, setEvMultiDates] = useState<string[]>([todayKey]);
  const [evMultiPicker, setEvMultiPicker] = useState(todayKey);
  const [evStart, setEvStart] = useState('');
  const [evEnd, setEvEnd] = useState('');
  const [evMemo, setEvMemo] = useState('');
  const [evIsChecklist, setEvIsChecklist] = useState(false);
  const [evColor, setEvColor] = useState<ItemColorKey | undefined>(undefined);

  // Known academy / schedule names for quick selection (from Tuition + Timetable)
  const academySuggestions = useMemo(() => {
    const namesForChild: string[] = [];
    const namesOther: string[] = [];
    const seen = new Set<string>();

    const pushName = (raw: string, matchesSelected: boolean) => {
      const name = raw.trim();
      if (!name || seen.has(name)) return;
      seen.add(name);
      if (matchesSelected) namesForChild.push(name);
      else namesOther.push(name);
    };

    const targetChild = mode === 'schedule' ? scChild : evChild;

    // 1) Tuition payments (academies entered in 수업료 tab — newest first)
    const sortedTuition = [...(data.tuitionPayments || [])].sort((a, b) =>
      b.paidDate.localeCompare(a.paidDate)
    );
    for (const p of sortedTuition) {
      pushName(p.academyName, targetChild === 'all' || targetChild === 'family' || p.childId === targetChild);
    }

    // 2) Existing timetable titles
    for (const s of data.timetable) {
      pushName(
        s.title,
        targetChild === 'all' || targetChild === 'family' || s.childId === 'all' || s.childId === targetChild
      );
    }

    return [...namesForChild, ...namesOther];
  }, [data.tuitionPayments, data.timetable, mode, scChild, evChild]);

  const clearAllEdits = () => {
    setEditingTimetableIds([]);
    setEditingRoutineId(null);
    setEditingEventId(null);
    setEditingTaskId(null);
  };

  const resetScheduleForm = () => {
    setEditingTimetableIds([]);
    setEditingRoutineId(null);
    setScTitle('');
    setScLocation('');
    setScRoutineTime('');
    setScColor(undefined);
  };

  const resetEventForm = () => {
    setEditingEventId(null);
    setEditingTaskId(null);
    setEvTitle('');
    setEvEndDate('');
    setEvStart('');
    setEvEnd('');
    setEvMemo('');
    setEvColor(undefined);
    setEvDateMode('single');
    setEvMultiDates([todayKey]);
  };

  const scrollToForm = () => {
    window.setTimeout(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 30);
  };

  const toggleScheduleDay = (day: number) => {
    setScDays((prev) => {
      if (prev.includes(day)) {
        return prev.filter((d) => d !== day);
      }
      // When adding a new day, pre-populate its perDayTime from sameStart/sameEnd
      setPerDayTimes((map) =>
        map[day] ? map : { ...map, [day]: { start: sameStart, end: sameEnd } }
      );
      return sortDaysMonFirst([...prev, day]);
    });
  };

  const applyQuickDays = (days: number[]) => {
    const sorted = sortDaysMonFirst(days);
    setScDays(sorted);
    setPerDayTimes((prev) => {
      const next = { ...prev };
      for (const d of sorted) {
        if (!next[d]) next[d] = { start: sameStart, end: sameEnd };
      }
      return next;
    });
  };

  const handleSwitchTimeMode = (nextMode: TimeInputMode) => {
    if (nextMode === 'perDay') {
      // Seed each currently selected day with sameStart/sameEnd if not already customized
      setPerDayTimes((prev) => {
        const next = { ...prev };
        for (const d of scDays) {
          next[d] = { start: sameStart, end: sameEnd };
        }
        return next;
      });
    } else if (scDays.length > 0) {
      const first = perDayTimes[scDays[0]];
      if (first) {
        setSameStart(first.start);
        setSameEnd(first.end);
      }
    }
    setTimeInputMode(nextMode);
  };

  // Compute pending timetable entries & validate ranges / overlaps
  const orderedScDays = useMemo(() => sortDaysMonFirst(scDays), [scDays]);

  const pendingTimetableEntries = useMemo(() => {
    if (mode !== 'schedule' || scheduleSubMode !== 'timetable') return [];
    return orderedScDays.map((dayOfWeek) => {
      const range =
        timeInputMode === 'perDay'
          ? perDayTimes[dayOfWeek] || { start: sameStart, end: sameEnd }
          : { start: sameStart, end: sameEnd };
      return {
        dayOfWeek,
        startTime: range.start,
        endTime: range.end,
      };
    });
  }, [mode, scheduleSubMode, orderedScDays, timeInputMode, perDayTimes, sameStart, sameEnd]);

  const invalidDayRanges = useMemo(
    () =>
      pendingTimetableEntries.filter(
        (e) => timeToMinutes(e.startTime) >= timeToMinutes(e.endTime)
      ),
    [pendingTimetableEntries]
  );

  const timetableConflicts = useMemo(() => {
    if (invalidDayRanges.length > 0 || pendingTimetableEntries.length === 0) return [];
    const ignored = new Set(editingTimetableIds);
    const hits: { dayOfWeek: number; slot: TimetableSlot }[] = [];

    for (const entry of pendingTimetableEntries) {
      const eStart = timeToMinutes(entry.startTime);
      const eEnd = timeToMinutes(entry.endTime);
      for (const slot of data.timetable) {
        if (ignored.has(slot.id)) continue;
        if (slot.dayOfWeek !== entry.dayOfWeek) continue;
        const childOverlaps =
          scChild === 'all' || slot.childId === 'all' || slot.childId === scChild;
        if (!childOverlaps) continue;
        const sMin = timeToMinutes(slot.startTime);
        const sEnd = timeToMinutes(slot.endTime);
        if (eStart < sEnd && eEnd > sMin) {
          hits.push({ dayOfWeek: entry.dayOfWeek, slot });
        }
      }
    }
    return hits;
  }, [
    invalidDayRanges.length,
    pendingTimetableEntries,
    editingTimetableIds,
    data.timetable,
    scChild,
  ]);

  const isAnyEditing = Boolean(
    editingTimetableIds.length > 0 ||
      editingRoutineId ||
      editingEventId ||
      editingTaskId
  );

  // Group fixed timetable slots by (childId, title) for clean display & whole-academy editing
  const timetableGroups = useMemo<TimetableGroup[]>(() => {
    const map = new Map<string, TimetableGroup>();
    for (const slot of data.timetable) {
      const key = `${slot.childId}::${slot.title.trim()}`;
      const existing = map.get(key);
      if (existing) {
        existing.slots.push(slot);
      } else {
        map.set(key, {
          key,
          childId: slot.childId,
          title: slot.title,
          slots: [slot],
          color: slot.color,
          location: slot.location,
        });
      }
    }
    const groups = Array.from(map.values());
    for (const g of groups) {
      g.slots.sort(
        (a, b) =>
          (DAY_SORT_INDEX[a.dayOfWeek] ?? 7) - (DAY_SORT_INDEX[b.dayOfWeek] ?? 7) ||
          a.startTime.localeCompare(b.startTime)
      );
    }
    groups.sort((a, b) => {
      const aMin = a.slots[0]?.startTime || '';
      const bMin = b.slots[0]?.startTime || '';
      return a.childId.localeCompare(b.childId) || aMin.localeCompare(bMin);
    });
    return groups;
  }, [data.timetable]);

  const matchesChild = (ownerId: string) =>
    listChildFilter === 'all' ||
    ownerId === 'all' ||
    ownerId === 'family' ||
    ownerId === listChildFilter;

  const filteredTimetableGroups =
    listFilter === 'all' || listFilter === 'schedule'
      ? timetableGroups.filter((g) => matchesChild(g.childId))
      : [];

  const filteredRoutines =
    listFilter === 'all' || listFilter === 'schedule'
      ? data.routines.filter((r) => matchesChild(r.childId))
      : [];

  const filteredEvents =
    listFilter === 'all' || listFilter === 'event'
      ? data.events
          .filter((e) => matchesChild(e.scope))
          .sort((a, b) => b.date.localeCompare(a.date))
      : [];

  const filteredTasks =
    listFilter === 'all' || listFilter === 'event'
      ? data.tasks
          .filter((t) => matchesChild(t.childId))
          .sort((a, b) => b.date.localeCompare(a.date))
      : [];

  const scheduleCount = timetableGroups.length + data.routines.length;
  const eventCount = data.events.length + data.tasks.length;
  const totalCount = scheduleCount + eventCount;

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

  const handleSaveSchedule = () => {
    const title = scTitle.trim();
    if (!title) {
      onNotice('이름(학원 또는 스케줄 이름)을 입력해 주세요.');
      return;
    }

    if (scheduleSubMode === 'timetable') {
      if (orderedScDays.length === 0) {
        onNotice('반복할 요일을 1개 이상 선택해 주세요.');
        return;
      }
      if (invalidDayRanges.length > 0) {
        onNotice('종료 시간이 시작 시간보다 늦도록 확인해 주세요.');
        return;
      }
      if (
        timetableConflicts.length > 0 &&
        !window.confirm(
          `기존 시간표와 시간이 겹치는 항목이 ${timetableConflicts.length}건 있습니다. 그대로 저장할까요?`
        )
      ) {
        return;
      }

      const entries: Omit<TimetableSlot, 'id' | 'updatedAt'>[] =
        pendingTimetableEntries.map((e) => ({
          childId: scChild,
          dayOfWeek: e.dayOfWeek,
          startTime: e.startTime,
          endTime: e.endTime,
          title,
          location: scLocation.trim() || undefined,
          category: 'academy',
          color: scColor,
        }));

      onSaveTimetableGroup(editingTimetableIds, entries);
      onNotice(
        editingTimetableIds.length > 0
          ? `"${title}" 시간표가 수정되었습니다.`
          : `"${title}" 시간표(${entries.length}개 요일)가 추가되었습니다.`
      );
      resetScheduleForm();
      return;
    }

    // Repeating checklist (RoutineTemplate)
    const daysToSave = orderedScDays.length === 7 ? [] : orderedScDays;
    if (editingRoutineId) {
      const orig = data.routines.find((r) => r.id === editingRoutineId);
      if (orig) {
        onUpdateRoutine({
          ...orig,
          childId: scChild,
          title,
          category: 'etc',
          points: 0,
          daysOfWeek: daysToSave,
          timeHint: scRoutineTime.trim() || undefined,
          color: scColor,
        });
        onNotice(`"${title}" 반복 체크 할 일이 수정되었습니다.`);
      }
      resetScheduleForm();
    } else {
      onAddRoutine({
        childId: scChild,
        title,
        category: 'etc',
        points: 0,
        daysOfWeek: daysToSave,
        timeHint: scRoutineTime.trim() || undefined,
        color: scColor,
        active: true,
      });
      onNotice(`"${title}" 반복 체크 할 일이 추가되었습니다.`);
      resetScheduleForm();
    }
  };

  const handleSaveEvent = () => {
    const title = evTitle.trim();
    if (!title) {
      onNotice('이벤트 이름을 입력해 주세요.');
      return;
    }

    // Editing an existing task
    if (editingTaskId) {
      const orig = data.tasks.find((t) => t.id === editingTaskId);
      if (orig) {
        const targetChild =
          evChild === 'family' || evChild === 'all'
            ? orig.childId
            : evChild;
        onUpdateTask({
          ...orig,
          childId: targetChild,
          date: evDate,
          title,
          category: 'etc',
          points: 0,
          timeHint: evStart.trim() || undefined,
          color: evColor,
        });
        onNotice('체크 할 일이 수정되었습니다.');
      }
      resetEventForm();
      return;
    }

    // Editing an existing calendar event
    if (editingEventId) {
      const orig = data.events.find((e) => e.id === editingEventId);
      if (orig) {
        onUpdateEvent({
          ...orig,
          scope: evChild === 'all' ? 'family' : evChild,
          title,
          date: evDate,
          endDate: evEndDate && evEndDate >= evDate ? evEndDate : undefined,
          startTime: evStart || undefined,
          endTime: evEnd || undefined,
          category: 'etc',
          memo: evMemo.trim() || undefined,
          color: evColor,
        });
        onNotice('이벤트가 수정되었습니다.');
      }
      resetEventForm();
      return;
    }

    // Creating new event or checklist task(s)
    const datesToCreate =
      evDateMode === 'multi'
        ? Array.from(new Set(evMultiDates)).sort()
        : [evDate];

    if (datesToCreate.length === 0) {
      onNotice('날짜를 1개 이상 선택해 주세요.');
      return;
    }

    if (evIsChecklist) {
      const targetChildren =
        evChild === 'family' || evChild === 'all'
          ? data.children.map((c) => c.id)
          : [evChild];
      for (const dk of datesToCreate) {
        for (const cid of targetChildren) {
          onAddTask({
            childId: cid,
            date: dk,
            title,
            category: 'etc',
            points: 0,
            timeHint: evStart.trim() || undefined,
            color: evColor,
          });
        }
      }
      onNotice(
        datesToCreate.length > 1
          ? `${datesToCreate.length}개 날짜에 체크 할 일이 추가되었습니다.`
          : '체크 할 일이 추가되었습니다.'
      );
      resetEventForm();
      return;
    }

    for (const dk of datesToCreate) {
      onAddEvent({
        scope: evChild === 'all' ? 'family' : evChild,
        title,
        date: dk,
        endDate:
          evDateMode === 'single' && evEndDate && evEndDate >= dk
            ? evEndDate
            : undefined,
        startTime: evStart || undefined,
        endTime: evEnd || undefined,
        category: 'etc',
        memo: evMemo.trim() || undefined,
        color: evColor,
      });
    }
    onNotice(
      datesToCreate.length > 1
        ? `${datesToCreate.length}개 날짜에 이벤트가 추가되었습니다.`
        : '이벤트가 추가되었습니다.'
    );
    resetEventForm();
  };

  const handlePrintTimetable = () => {
    if (previewMode !== 'timetable') {
      setPreviewMode('timetable');
      window.setTimeout(() => window.print(), 80);
    } else {
      window.print();
    }
  };

  const formatGroupScheduleSummary = (slots: TimetableSlot[]) => {
    if (slots.length === 0) return '';
    const first = slots[0];
    const allSameTime = slots.every(
      (s) => s.startTime === first.startTime && s.endTime === first.endTime
    );
    if (allSameTime) {
      const daysText = slots.map((s) => DAY_LABELS[s.dayOfWeek]).join('·');
      return `${daysText} ${first.startTime}–${first.endTime}`;
    }
    return slots
      .map((s) => `${DAY_LABELS[s.dayOfWeek]} ${s.startTime}–${s.endTime}`)
      .join(' · ');
  };

  return (
    <div className="space-y-5">
      {/* Unified Add/Edit Form + Registered List */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 no-print">
        {/* LEFT: Simplified 2-Mode Form (스케줄 / 이벤트) */}
        <section
          ref={formRef}
          className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-4 space-y-3.5 shadow-card overflow-hidden"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900">
              {isAnyEditing ? '스케줄·이벤트 수정' : '새 스케줄·이벤트 추가'}
            </h2>
            {isAnyEditing && (
              <button
                type="button"
                onClick={() => {
                  resetScheduleForm();
                  resetEventForm();
                }}
                className="text-xs font-semibold text-slate-500 hover:text-slate-700"
              >
                수정 취소
              </button>
            )}
          </div>

          {/* Step 1: 처음 옵션 선택 (스케줄 vs 이벤트) */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                clearAllEdits();
                setMode('schedule');
              }}
              className={`p-2.5 rounded-xl border text-left transition-colors min-w-0 ${
                mode === 'schedule'
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              <div className="text-xs font-bold flex items-center gap-1.5">
                <Repeat className="w-3.5 h-3.5 shrink-0" />
                <span>스케줄</span>
              </div>
              <div
                className={`text-[10px] mt-0.5 truncate ${
                  mode === 'schedule' ? 'text-indigo-100' : 'text-slate-400'
                }`}
              >
                요일 반복 (학교·학원·루틴)
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                clearAllEdits();
                setMode('event');
              }}
              className={`p-2.5 rounded-xl border text-left transition-colors min-w-0 ${
                mode === 'event'
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              <div className="text-xs font-bold flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 shrink-0" />
                <span>이벤트</span>
              </div>
              <div
                className={`text-[10px] mt-0.5 truncate ${
                  mode === 'event' ? 'text-indigo-100' : 'text-slate-400'
                }`}
              >
                특정 날짜 (시험·일정·숙제)
              </div>
            </button>
          </div>

          {/* ==================== MODE 1: 스케줄 (요일 반복) ==================== */}
          {mode === 'schedule' && (
            <div className="space-y-3">
              {/* Target child pills */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  대상 선택
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {data.children.map((c) => {
                    const active = scChild === c.id;
                    const theme = CHILD_COLOR_THEMES[c.color];
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setScChild(c.id)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 transition-colors ${
                          active
                            ? `${theme.pillActive} border-transparent`
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <ChildAvatar child={c} size="xs" />
                        <span>{c.name}</span>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => setScChild('all')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                      scChild === 'all'
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    공통
                  </button>
                </div>
              </div>

              {/* Academy / Schedule name + quick-select chips */}
              <div className="space-y-1.5">
                <label className="block text-[11px] font-semibold text-slate-500">
                  학원 · 스케줄 이름
                </label>
                <input
                  type="text"
                  list="schedule-academy-suggestions"
                  placeholder="예: 영어학원, 학교, 태권도, 30분 독서"
                  value={scTitle}
                  onChange={(e) => setScTitle(e.target.value)}
                  className="w-full min-w-0 rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <datalist id="schedule-academy-suggestions">
                  {academySuggestions.map((name) => (
                    <option key={name} value={name} />
                  ))}
                </datalist>

                {academySuggestions.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {academySuggestions.slice(0, 10).map((name) => {
                      const active = scTitle.trim() === name;
                      return (
                        <button
                          key={name}
                          type="button"
                          onClick={() => setScTitle(name)}
                          className={`px-2 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                            active
                              ? 'bg-indigo-600 text-white border-indigo-600'
                              : 'bg-indigo-50/70 text-indigo-700 border-indigo-200 hover:bg-indigo-100'
                          }`}
                        >
                          {name}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Sub-type toggle: 고정 시간표 vs 체크 할 일 */}
              {!isAnyEditing && (
                <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setScheduleSubMode('timetable')}
                    className={`py-1.5 px-2 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1 transition-colors ${
                      scheduleSubMode === 'timetable'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-500'
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5" />
                    시간표 (학교·학원)
                  </button>
                  <button
                    type="button"
                    onClick={() => setScheduleSubMode('checklist')}
                    className={`py-1.5 px-2 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1 transition-colors ${
                      scheduleSubMode === 'checklist'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-500'
                    }`}
                  >
                    <CheckSquare className="w-3.5 h-3.5" />
                    체크 할 일 (루틴)
                  </button>
                </div>
              )}

              {/* Repeating Days */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[11px] font-semibold text-slate-500">
                    반복 요일 선택
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => applyQuickDays([1, 2, 3, 4, 5])}
                      className="text-[11px] font-semibold text-indigo-600 hover:underline"
                    >
                      평일
                    </button>
                    <button
                      type="button"
                      onClick={() => applyQuickDays([1, 2, 3, 4, 5, 6, 0])}
                      className="text-[11px] font-semibold text-indigo-600 hover:underline"
                    >
                      매일
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-7 gap-1">
                  {WEEK_ORDER_MON_FIRST.map((d) => {
                    const active = scDays.includes(d);
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() => toggleScheduleDay(d)}
                        className={`py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                          active
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {DAY_LABELS[d]}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Timetable Time Inputs: 모두 같은 시간 vs 요일별로 다르게 */}
              {scheduleSubMode === 'timetable' ? (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-slate-500">
                      시간 입력 방식
                    </span>
                    <div className="inline-flex bg-slate-100 p-0.5 rounded-lg">
                      <button
                        type="button"
                        onClick={() => handleSwitchTimeMode('same')}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors ${
                          timeInputMode === 'same'
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-500'
                        }`}
                      >
                        모두 같은 시간
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSwitchTimeMode('perDay')}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors ${
                          timeInputMode === 'perDay'
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-500'
                        }`}
                      >
                        요일별로 다르게
                      </button>
                    </div>
                  </div>

                  {timeInputMode === 'same' ? (
                    <div className="grid grid-cols-2 gap-2">
                      <div className="min-w-0">
                        <label className="block text-[11px] text-slate-500 mb-1">
                          시작 시간
                        </label>
                        <input
                          type="time"
                          value={sameStart}
                          onChange={(e) => setSameStart(e.target.value)}
                          className="w-full min-w-0 max-w-full rounded-xl border border-slate-200 bg-white px-2 py-2 text-xs sm:text-sm"
                        />
                      </div>
                      <div className="min-w-0">
                        <label className="block text-[11px] text-slate-500 mb-1">
                          종료 시간
                        </label>
                        <input
                          type="time"
                          value={sameEnd}
                          onChange={(e) => setSameEnd(e.target.value)}
                          className="w-full min-w-0 max-w-full rounded-xl border border-slate-200 bg-white px-2 py-2 text-xs sm:text-sm"
                        />
                      </div>
                    </div>
                  ) : orderedScDays.length === 0 ? (
                    <p className="text-xs text-slate-400 text-center py-3 rounded-xl bg-slate-50 border border-dashed border-slate-200">
                      위에서 반복 요일을 선택하면 요일별 시간 입력칸이 나타납니다.
                    </p>
                  ) : (
                    <div className="space-y-1.5">
                      {orderedScDays.map((day) => {
                        const range = perDayTimes[day] || {
                          start: sameStart,
                          end: sameEnd,
                        };
                        const bad = timeToMinutes(range.start) >= timeToMinutes(range.end);
                        return (
                          <div
                            key={day}
                            className={`flex items-center gap-1.5 p-2 rounded-xl border ${
                              bad
                                ? 'bg-rose-50/70 border-rose-300'
                                : 'bg-slate-50 border-slate-200'
                            }`}
                          >
                            <span className="w-7 text-center text-xs font-extrabold text-indigo-700 shrink-0">
                              {DAY_LABELS[day]}
                            </span>
                            <input
                              type="time"
                              value={range.start}
                              onChange={(e) =>
                                setPerDayTimes((prev) => ({
                                  ...prev,
                                  [day]: { ...range, start: e.target.value },
                                }))
                              }
                              className="flex-1 min-w-0 max-w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
                            />
                            <span className="text-xs text-slate-400 shrink-0">~</span>
                            <input
                              type="time"
                              value={range.end}
                              onChange={(e) =>
                                setPerDayTimes((prev) => ({
                                  ...prev,
                                  [day]: { ...range, end: e.target.value },
                                }))
                              }
                              className="flex-1 min-w-0 max-w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
                            />
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <input
                    type="text"
                    placeholder="장소/메모 (선택, 예: 상가 3층)"
                    value={scLocation}
                    onChange={(e) => setScLocation(e.target.value)}
                    className="w-full min-w-0 rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />

                  {invalidDayRanges.length > 0 && (
                    <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-semibold flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      종료 시간이 시작 시간보다 빠르거나 같은 요일이 있습니다 (
                      {invalidDayRanges.map((d) => DAY_LABELS[d.dayOfWeek]).join('·')}).
                    </div>
                  )}

                  {timetableConflicts.length > 0 && (
                    <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-900 space-y-1">
                      <div className="font-bold flex items-center gap-1.5">
                        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                        시간이 겹치는 일정이 {timetableConflicts.length}건 있어요
                      </div>
                      <ul className="list-disc list-inside text-[11px] text-amber-800 space-y-0.5">
                        {timetableConflicts.slice(0, 4).map((c, idx) => {
                          const owner =
                            c.slot.childId === 'all'
                              ? '공통'
                              : data.children.find((ch) => ch.id === c.slot.childId)
                                  ?.name;
                          return (
                            <li key={`${c.slot.id}_${idx}`}>
                              {DAY_LABELS[c.dayOfWeek]}요일 {c.slot.startTime}–
                              {c.slot.endTime} <b>{c.slot.title}</b> ({owner})
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )}
                </div>
              ) : (
                /* Repeating checklist optional time */
                <div className="min-w-0">
                  <label className="block text-[11px] text-slate-500 mb-1">
                    추천 시간 (선택)
                  </label>
                  <div className="relative min-w-0">
                    <input
                      type="time"
                      value={/^\d{2}:\d{2}$/.test(scRoutineTime) ? scRoutineTime : ''}
                      onChange={(e) => setScRoutineTime(e.target.value)}
                      className="w-full min-w-0 max-w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs sm:text-sm"
                    />
                    {scRoutineTime && (
                      <button
                        type="button"
                        onClick={() => setScRoutineTime('')}
                        className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-slate-400 hover:bg-slate-500 text-white flex items-center justify-center"
                        title="시간 지우기"
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    )}
                  </div>
                </div>
              )}

              {renderColorPicker(scColor, setScColor)}

              <div className="flex gap-2">
                {(editingTimetableIds.length > 0 || editingRoutineId) && (
                  <button
                    type="button"
                    onClick={resetScheduleForm}
                    className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 text-sm font-bold"
                  >
                    취소
                  </button>
                )}
                <button
                  type="button"
                  disabled={scheduleSubMode === 'timetable' && invalidDayRanges.length > 0}
                  onClick={handleSaveSchedule}
                  className="flex-1 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-sm font-bold inline-flex items-center justify-center gap-1.5"
                >
                  {editingTimetableIds.length > 0 || editingRoutineId ? (
                    <>
                      <Check className="w-4 h-4" /> 스케줄 수정 저장
                    </>
                  ) : (
                    <>
                      <Plus className="w-4 h-4" /> 스케줄 추가
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {/* ==================== MODE 2: 이벤트 (특정 날짜) ==================== */}
          {mode === 'event' && (
            <div className="space-y-3">
              {/* Target pills */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  대상 선택
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {data.children.map((c) => {
                    const active = evChild === c.id;
                    const theme = CHILD_COLOR_THEMES[c.color];
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setEvChild(c.id)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 transition-colors ${
                          active
                            ? `${theme.pillActive} border-transparent`
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <ChildAvatar child={c} size="xs" />
                        <span>{c.name}</span>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => setEvChild('family')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                      evChild === 'family' || evChild === 'all'
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    가족 공통
                  </button>
                </div>
              </div>

              {/* Event title */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  이벤트 · 할 일 이름
                </label>
                <input
                  type="text"
                  list="schedule-academy-suggestions"
                  placeholder="예: 수학 단원평가, 치과 예약, 국어 숙제"
                  value={evTitle}
                  onChange={(e) => setEvTitle(e.target.value)}
                  className="w-full min-w-0 rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {/* Single / range date vs Multiple individual dates */}
              {!editingEventId && !editingTaskId && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-500">
                    날짜 입력 방식
                  </span>
                  <div className="inline-flex bg-slate-100 p-0.5 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setEvDateMode('single')}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors ${
                        evDateMode === 'single'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-500'
                      }`}
                    >
                      날짜 / 기간
                    </button>
                    <button
                      type="button"
                      onClick={() => setEvDateMode('multi')}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors ${
                        evDateMode === 'multi'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-500'
                      }`}
                    >
                      여러 날짜 각각
                    </button>
                  </div>
                </div>
              )}

              {evDateMode === 'single' || editingEventId || editingTaskId ? (
                <div className="grid grid-cols-2 gap-2">
                  <div className="min-w-0">
                    <label className="block text-[11px] text-slate-500 mb-1">
                      {evIsChecklist ? '날짜' : '시작 날짜'}
                    </label>
                    <input
                      type="date"
                      value={evDate}
                      onChange={(e) => setEvDate(e.target.value)}
                      className="w-full min-w-0 max-w-full rounded-xl border border-slate-200 bg-white px-2 py-2 text-xs sm:text-sm"
                    />
                  </div>
                  {!evIsChecklist && (
                    <div className="min-w-0">
                      <label className="block text-[11px] text-slate-500 mb-1">
                        종료 날짜 (선택)
                      </label>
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
                  )}
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex gap-1.5">
                    <input
                      type="date"
                      value={evMultiPicker}
                      onChange={(e) => setEvMultiPicker(e.target.value)}
                      className="flex-1 min-w-0 max-w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs sm:text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!evMultiPicker) return;
                        setEvMultiDates((prev) =>
                          prev.includes(evMultiPicker)
                            ? prev
                            : [...prev, evMultiPicker].sort()
                        );
                      }}
                      className="px-3 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold shrink-0"
                    >
                      + 날짜 추가
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {evMultiDates.map((dk) => (
                      <span
                        key={dk}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-800 text-xs font-semibold"
                      >
                        {dk}
                        <button
                          type="button"
                          onClick={() =>
                            setEvMultiDates((prev) => prev.filter((d) => d !== dk))
                          }
                          className="text-indigo-400 hover:text-indigo-700"
                          aria-label={`${dk} 제거`}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Optional Time */}
              <div className="grid grid-cols-2 gap-2">
                <div className="min-w-0">
                  <label className="block text-[11px] text-slate-500 mb-1">
                    시작 시간 (선택)
                  </label>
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
                {!evIsChecklist && (
                  <div className="min-w-0">
                    <label className="block text-[11px] text-slate-500 mb-1">
                      종료 시간 (선택)
                    </label>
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
                )}
              </div>

              {/* Checklist option */}
              {!editingEventId && !editingTaskId && (
                <label className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={evIsChecklist}
                    onChange={(e) => setEvIsChecklist(e.target.checked)}
                    className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>아이 오늘 할 일 체크리스트(완료 체크)로 등록</span>
                </label>
              )}

              {!evIsChecklist && (
                <input
                  type="text"
                  placeholder="메모 / 준비물 (선택)"
                  value={evMemo}
                  onChange={(e) => setEvMemo(e.target.value)}
                  className="w-full min-w-0 rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              )}

              {renderColorPicker(evColor, setEvColor)}

              <div className="flex gap-2">
                {(editingEventId || editingTaskId) && (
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
                  onClick={handleSaveEvent}
                  className="flex-1 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold inline-flex items-center justify-center gap-1.5"
                >
                  {editingEventId || editingTaskId ? (
                    <>
                      <Check className="w-4 h-4" /> 수정 저장
                    </>
                  ) : (
                    <>
                      <Plus className="w-4 h-4" /> 이벤트 추가
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </section>

        {/* RIGHT: Registered Schedule & Event List */}
        <section className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-800">
              등록된 스케줄·이벤트 ({totalCount})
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

          {/* 3-way filter matching the simplified modes */}
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'all', label: `전체 (${totalCount})` },
                { id: 'schedule', label: `스케줄 (${scheduleCount})` },
                { id: 'event', label: `이벤트 (${eventCount})` },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setListFilter(f.id)}
                className={`px-3 py-1 rounded-xl text-[11px] font-bold border transition-colors ${
                  listFilter === f.id
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="space-y-2 max-h-[560px] overflow-y-auto pr-0.5">
            {/* Grouped Fixed Timetable Schedules */}
            {filteredTimetableGroups.map((group) => {
              const owner =
                group.childId === 'all'
                  ? '공통'
                  : data.children.find((c) => c.id === group.childId)?.name;
              const colorStyle = group.color
                ? ITEM_COLOR_THEMES[group.color]
                : undefined;
              const isEditing =
                editingTimetableIds.length > 0 &&
                group.slots.some((s) => editingTimetableIds.includes(s.id));

              return (
                <div
                  key={group.key}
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
                      <span className="font-bold text-slate-800 truncate">
                        {group.title}
                      </span>
                      <span className="text-slate-500">({owner})</span>
                    </div>
                    <div className="text-[11px] text-indigo-700 font-semibold mt-0.5 leading-relaxed">
                      {formatGroupScheduleSummary(group.slots)}
                    </div>
                    {group.location && (
                      <div className="text-[11px] text-slate-500 truncate">
                        {group.location}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        clearAllEdits();
                        setMode('schedule');
                        setScheduleSubMode('timetable');
                        setEditingTimetableIds(group.slots.map((s) => s.id));
                        setScChild(group.childId);
                        setScTitle(group.title);
                        setScLocation(group.location || '');
                        setScColor(group.color);

                        const days = sortDaysMonFirst(
                          group.slots.map((s) => s.dayOfWeek)
                        );
                        setScDays(days);

                        const first = group.slots[0];
                        const allSame = group.slots.every(
                          (s) =>
                            s.startTime === first.startTime &&
                            s.endTime === first.endTime
                        );
                        setSameStart(first.startTime);
                        setSameEnd(first.endTime);

                        const map: Record<number, DayTimeRange> = {};
                        for (const s of group.slots) {
                          map[s.dayOfWeek] = {
                            start: s.startTime,
                            end: s.endTime,
                          };
                        }
                        setPerDayTimes(map);
                        setTimeInputMode(allSame ? 'same' : 'perDay');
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
                        if (
                          group.slots.length > 1 &&
                          !window.confirm(
                            `"${group.title}" (${group.slots.length}개 요일)을 모두 삭제할까요?`
                          )
                        ) {
                          return;
                        }
                        const ids = group.slots.map((s) => s.id);
                        if (ids.some((id) => editingTimetableIds.includes(id))) {
                          resetScheduleForm();
                        }
                        onDeleteTimetableSlots(ids);
                        onNotice(`"${group.title}" 시간표가 삭제되었습니다.`);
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

            {/* Repeating Checklist Items */}
            {filteredRoutines.map((r) => {
              const owner =
                r.childId === 'all'
                  ? '공통'
                  : data.children.find((c) => c.id === r.childId)?.name;
              const daysStr =
                r.daysOfWeek.length === 0
                  ? '매일'
                  : sortDaysMonFirst(r.daysOfWeek)
                      .map((d) => DAY_LABELS[d])
                      .join('·');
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
                        체크할일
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
                      {daysStr}
                      {r.timeHint ? ` · ${r.timeHint}` : ''}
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
                            ? `"${r.title}"을 잠시 껐습니다.`
                            : `"${r.title}"을 다시 켰습니다.`
                        );
                      }}
                      className={`px-2 py-1 rounded-full text-[10px] font-bold border transition-colors ${
                        r.active
                          ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                          : 'bg-slate-200 text-slate-500 border-slate-300'
                      }`}
                    >
                      {r.active ? 'ON' : '꺼짐'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        clearAllEdits();
                        setMode('schedule');
                        setScheduleSubMode('checklist');
                        setEditingRoutineId(r.id);
                        setScChild(r.childId);
                        setScTitle(r.title);
                        setScDays(
                          r.daysOfWeek.length === 0
                            ? [1, 2, 3, 4, 5, 6, 0]
                            : sortDaysMonFirst(r.daysOfWeek)
                        );
                        setScRoutineTime(r.timeHint || '');
                        setScColor(r.color);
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
                        if (editingRoutineId === r.id) resetScheduleForm();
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

            {/* Calendar Events */}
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
                        이벤트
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
                        setMode('event');
                        setEditingEventId(ev.id);
                        setEvIsChecklist(false);
                        setEvChild(ev.scope);
                        setEvTitle(ev.title);
                        setEvDate(ev.date);
                        setEvEndDate(ev.endDate || '');
                        setEvStart(ev.startTime || '');
                        setEvEnd(ev.endTime || '');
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

            {/* Date-Specific Checklist Tasks */}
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
                      {t.timeHint ? ` · ${t.timeHint}` : ''}
                      {t.completed ? ' · 완료됨' : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        clearAllEdits();
                        setMode('event');
                        setEditingTaskId(t.id);
                        setEvIsChecklist(true);
                        setEvChild(t.childId);
                        setEvTitle(t.title);
                        setEvDate(t.date);
                        setEvStart(t.timeHint || '');
                        setEvColor(t.color);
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
                        if (editingTaskId === t.id) resetEventForm();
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

            {filteredTimetableGroups.length === 0 &&
              filteredRoutines.length === 0 &&
              filteredEvents.length === 0 &&
              filteredTasks.length === 0 && (
                <p className="text-xs text-slate-400 text-center py-10">
                  해당 조건의 항목이 없습니다.
                </p>
              )}
          </div>
        </section>
      </div>

      {/* Unified Kid-Facing Preview & Print Section */}
      <section className="bg-white rounded-2xl border border-slate-200 p-4 shadow-card space-y-4 print-clean-card">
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
