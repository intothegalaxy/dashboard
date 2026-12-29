import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Clock,
  Pencil,
  Plus,
  Printer,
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
import {
  DAY_LABELS,
  WEEK_ORDER_MON_FIRST,
  doOptionalDateRangesOverlap,
  timeToMinutes,
} from '../utils/date';
import { TimetableView } from './TimetableView';
import { ScheduleView } from './ScheduleView';
import { ChildAvatar } from './ChildAvatar';
import { Time24Input } from './Time24Input';

type FormTab = 'schedule' | 'event' | 'todo';
type TimeInputMode = 'same' | 'perDay';
type EventDateMode = 'single' | 'multi';
type TodoRepeatMode = 'weekly' | 'date';
type ListFilter = 'all' | FormTab;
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
  startDate?: string;
  endDate?: string;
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
  onBulkDeleteScheduleItems: (ids: {
    timetableIds: string[];
    eventIds: string[];
    routineIds: string[];
    taskIds: string[];
  }) => void;
  onUpdateSettings: (partial: Partial<DashboardData['settings']>) => void;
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

function addMinutesToTime(hhmm: string, deltaMin: number): string {
  const base = timeToMinutes(hhmm);
  const clamped = Math.min(23 * 60 + 59, Math.max(0, base + deltaMin));
  const h = String(Math.floor(clamped / 60)).padStart(2, '0');
  const m = String(clamped % 60).padStart(2, '0');
  return `${h}:${m}`;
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
  onBulkDeleteScheduleItems,
  onUpdateSettings,
  onToggleRoutine,
  onToggleTask,
}) => {
  const formRef = useRef<HTMLElement | null>(null);

  // 1. Top Child Selector: 후니 | 효니 | 모두
  const [selectedChild, setSelectedChild] = useState<string>(
    data.children[0]?.id || 'child_1'
  );

  // 2. Form Mode: 스케줄 | 이벤트 | 할일
  const [formTab, setFormTab] = useState<FormTab>('schedule');
  const [showDetails, setShowDetails] = useState(false);

  // Right list & bottom preview controls
  const [listFilter, setListFilter] = useState<ListFilter>('all');
  const [selectedListKeys, setSelectedListKeys] = useState<string[]>([]);
  const [previewMode, setPreviewMode] = useState<PreviewMode>('timetable');
  const [printFixedOnly, setPrintFixedOnly] = useState(true);

  // --- FORM 1: 스케줄 (고정 시간표) ---
  const [editingTimetableIds, setEditingTimetableIds] = useState<string[]>([]);
  const [scTitle, setScTitle] = useState('');
  const [scDays, setScDays] = useState<number[]>([]);
  const [timeInputMode, setTimeInputMode] = useState<TimeInputMode>('same');
  const [sameStart, setSameStart] = useState('');
  const [sameEnd, setSameEnd] = useState('');
  const [customEndTouched, setCustomEndTouched] = useState(false);
  const [perDayTimes, setPerDayTimes] = useState<Record<number, DayTimeRange>>({});
  const [scStartDate, setScStartDate] = useState('');
  const [scEndDate, setScEndDate] = useState('');
  const [scLocation, setScLocation] = useState('');
  const [scColor, setScColor] = useState<ItemColorKey | undefined>(undefined);

  // --- FORM 2: 이벤트 (특정 날짜 일정) ---
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [evTitle, setEvTitle] = useState('');
  const [evDateMode, setEvDateMode] = useState<EventDateMode>('single');
  const [evDate, setEvDate] = useState(todayKey);
  const [evEndDate, setEvEndDate] = useState('');
  const [evMultiDates, setEvMultiDates] = useState<string[]>([todayKey]);
  const [evMultiPicker, setEvMultiPicker] = useState(todayKey);
  const [evStart, setEvStart] = useState('');
  const [evEnd, setEvEnd] = useState('');
  const [evMemo, setEvMemo] = useState('');
  const [evColor, setEvColor] = useState<ItemColorKey | undefined>(undefined);

  // --- FORM 3: 할일 (아이 체크리스트 — 요일 반복 또는 특정 날짜) ---
  const [editingRoutineId, setEditingRoutineId] = useState<string | null>(null);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [todoRepeatMode, setTodoRepeatMode] = useState<TodoRepeatMode>('weekly');
  const [todoTitle, setTodoTitle] = useState('');
  const [todoDays, setTodoDays] = useState<number[]>([]);
  const [todoDate, setTodoDate] = useState(todayKey);
  const [todoTime, setTodoTime] = useState('');
  const [todoColor, setTodoColor] = useState<ItemColorKey | undefined>(undefined);

  // Academy quick-select suggestions (from Tuition + Timetable)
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

    const sortedTuition = [...(data.tuitionPayments || [])].sort((a, b) =>
      b.paidDate.localeCompare(a.paidDate)
    );
    for (const p of sortedTuition) {
      pushName(
        p.academyName,
        selectedChild === 'all' || p.childId === selectedChild
      );
    }
    for (const s of data.timetable) {
      pushName(
        s.title,
        selectedChild === 'all' || s.childId === 'all' || s.childId === selectedChild
      );
    }
    return [...namesForChild, ...namesOther];
  }, [data.tuitionPayments, data.timetable, selectedChild]);

  const clearAllEdits = () => {
    setEditingTimetableIds([]);
    setEditingEventId(null);
    setEditingRoutineId(null);
    setEditingTaskId(null);
  };

  const resetScheduleForm = () => {
    setEditingTimetableIds([]);
    setScTitle('');
    setScDays([]);
    setSameStart('');
    setSameEnd('');
    setPerDayTimes({});
    setScStartDate('');
    setScEndDate('');
    setScLocation('');
    setScColor(undefined);
    setCustomEndTouched(false);
    setTimeInputMode('same');
    setShowDetails(false);
  };

  const resetEventForm = () => {
    setEditingEventId(null);
    setEvTitle('');
    setEvDate(todayKey);
    setEvEndDate('');
    setEvStart('');
    setEvEnd('');
    setEvMemo('');
    setEvColor(undefined);
    setEvDateMode('single');
    setEvMultiDates([todayKey]);
    setEvMultiPicker(todayKey);
    setShowDetails(false);
  };

  const resetTodoForm = () => {
    setEditingRoutineId(null);
    setEditingTaskId(null);
    setTodoTitle('');
    setTodoDays([]);
    setTodoDate(todayKey);
    setTodoTime('');
    setTodoColor(undefined);
    setTodoRepeatMode('weekly');
    setShowDetails(false);
  };

  const scrollToForm = () => {
    window.setTimeout(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 30);
  };

  const handleSameStartChange = (nextStart: string) => {
    setSameStart(nextStart);
    if (!nextStart) {
      if (!customEndTouched) setSameEnd('');
      return;
    }
    if (!customEndTouched) {
      setSameEnd(addMinutesToTime(nextStart, 60));
    }
  };

  const toggleScheduleDay = (day: number) => {
    setScDays((prev) => {
      if (prev.includes(day)) {
        return prev.filter((d) => d !== day);
      }
      setPerDayTimes((map) =>
        map[day] ? map : { ...map, [day]: { start: sameStart, end: sameEnd } }
      );
      return sortDaysMonFirst([...prev, day]);
    });
  };

  const applyQuickScheduleDays = (days: number[]) => {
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

  const toggleTodoDay = (day: number) => {
    setTodoDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : sortDaysMonFirst([...prev, day])
    );
  };

  const handleSwitchTimeMode = (nextMode: TimeInputMode) => {
    if (nextMode === 'perDay') {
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

  const orderedScDays = useMemo(() => sortDaysMonFirst(scDays), [scDays]);

  const pendingTimetableEntries = useMemo(() => {
    if (formTab !== 'schedule') return [];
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
  }, [formTab, orderedScDays, timeInputMode, perDayTimes, sameStart, sameEnd]);

  const invalidDayRanges = useMemo(
    () =>
      pendingTimetableEntries.filter(
        (e) =>
          Boolean(e.startTime && e.endTime) &&
          timeToMinutes(e.startTime) >= timeToMinutes(e.endTime)
      ),
    [pendingTimetableEntries]
  );

  const timetableConflicts = useMemo(() => {
    if (invalidDayRanges.length > 0 || pendingTimetableEntries.length === 0) return [];
    const ignored = new Set(editingTimetableIds);
    const hits: { dayOfWeek: number; slot: TimetableSlot }[] = [];

    for (const entry of pendingTimetableEntries) {
      if (!entry.startTime || !entry.endTime) continue;
      const eStart = timeToMinutes(entry.startTime);
      const eEnd = timeToMinutes(entry.endTime);
      for (const slot of data.timetable) {
        if (ignored.has(slot.id)) continue;
        if (slot.dayOfWeek !== entry.dayOfWeek) continue;
        const childOverlaps =
          selectedChild === 'all' ||
          slot.childId === 'all' ||
          slot.childId === selectedChild;
        if (!childOverlaps) continue;
        if (
          !doOptionalDateRangesOverlap(
            { startDate: scStartDate || undefined, endDate: scEndDate || undefined },
            slot
          )
        ) {
          continue;
        }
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
    selectedChild,
    scStartDate,
    scEndDate,
  ]);

  const isAnyEditing = Boolean(
    editingTimetableIds.length > 0 ||
      editingEventId ||
      editingRoutineId ||
      editingTaskId
  );

  // Group fixed timetable slots by (childId, title, startDate, endDate)
  const timetableGroups = useMemo<TimetableGroup[]>(() => {
    const map = new Map<string, TimetableGroup>();
    for (const slot of data.timetable) {
      const key = `${slot.childId}::${slot.title.trim()}::${slot.startDate || ''}::${slot.endDate || ''}`;
      const existing = map.get(key);
      if (existing) {
        existing.slots.push(slot);
      } else {
        map.set(key, {
          key,
          childId: slot.childId,
          title: slot.title,
          slots: [slot],
          startDate: slot.startDate,
          endDate: slot.endDate,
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

  const matchesSelectedChild = (ownerId: string) =>
    selectedChild === 'all' ||
    ownerId === 'all' ||
    ownerId === 'family' ||
    ownerId === selectedChild;

  const childTimetableGroups = timetableGroups.filter((g) =>
    matchesSelectedChild(g.childId)
  );
  const childEvents = data.events
    .filter((e) => matchesSelectedChild(e.scope))
    .sort((a, b) => b.date.localeCompare(a.date));
  const childRoutines = data.routines.filter((r) => matchesSelectedChild(r.childId));
  const childTasks = data.tasks
    .filter((t) => matchesSelectedChild(t.childId))
    .sort((a, b) => b.date.localeCompare(a.date));

  const filteredTimetableGroups =
    listFilter === 'all' || listFilter === 'schedule' ? childTimetableGroups : [];
  const filteredEvents =
    listFilter === 'all' || listFilter === 'event' ? childEvents : [];
  const filteredRoutines =
    listFilter === 'all' || listFilter === 'todo' ? childRoutines : [];
  const filteredTasks =
    listFilter === 'all' || listFilter === 'todo' ? childTasks : [];

  const scheduleCount = childTimetableGroups.length;
  const eventCount = childEvents.length;
  const todoCount = childRoutines.length + childTasks.length;
  const totalCount = scheduleCount + eventCount + todoCount;

  const visibleListKeys = [
    ...filteredTimetableGroups.map((g) => `tt::${g.key}`),
    ...filteredEvents.map((ev) => `ev::${ev.id}`),
    ...filteredRoutines.map((r) => `rt::${r.id}`),
    ...filteredTasks.map((t) => `tk::${t.id}`),
  ];
  const visibleSelectedKeys = selectedListKeys.filter((k) =>
    visibleListKeys.includes(k)
  );
  const allVisibleSelected =
    visibleListKeys.length > 0 &&
    visibleSelectedKeys.length === visibleListKeys.length;

  const toggleSelectKey = (key: string) => {
    setSelectedListKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      setSelectedListKeys([]);
    } else {
      setSelectedListKeys(visibleListKeys);
    }
  };

  const handleBulkDelete = () => {
    if (visibleSelectedKeys.length === 0) return;
    if (
      !window.confirm(
        `선택한 ${visibleSelectedKeys.length}개 항목을 모두 삭제할까요?`
      )
    ) {
      return;
    }

    const selectedSet = new Set(visibleSelectedKeys);
    const timetableIds: string[] = [];
    const eventIds: string[] = [];
    const routineIds: string[] = [];
    const taskIds: string[] = [];

    for (const g of filteredTimetableGroups) {
      if (selectedSet.has(`tt::${g.key}`)) {
        for (const s of g.slots) timetableIds.push(s.id);
      }
    }
    for (const ev of filteredEvents) {
      if (selectedSet.has(`ev::${ev.id}`)) eventIds.push(ev.id);
    }
    for (const r of filteredRoutines) {
      if (selectedSet.has(`rt::${r.id}`)) routineIds.push(r.id);
    }
    for (const t of filteredTasks) {
      if (selectedSet.has(`tk::${t.id}`)) taskIds.push(t.id);
    }

    onBulkDeleteScheduleItems({ timetableIds, eventIds, routineIds, taskIds });

    if (editingTimetableIds.some((id) => timetableIds.includes(id))) {
      resetScheduleForm();
    }
    if (editingEventId && eventIds.includes(editingEventId)) {
      resetEventForm();
    }
    if (
      (editingRoutineId && routineIds.includes(editingRoutineId)) ||
      (editingTaskId && taskIds.includes(editingTaskId))
    ) {
      resetTodoForm();
    }

    const count = visibleSelectedKeys.length;
    setSelectedListKeys([]);
    onNotice(`선택한 ${count}개 항목이 삭제되었습니다.`);
  };

  const activeChildName =
    selectedChild === 'all'
      ? '모두'
      : data.children.find((c) => c.id === selectedChild)?.name || '아이';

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
      onNotice('이름을 입력해 주세요.');
      return;
    }
    if (orderedScDays.length === 0) {
      onNotice('요일을 1개 이상 선택해 주세요.');
      return;
    }
    const missingTimeDays = pendingTimetableEntries.filter(
      (e) => !e.startTime || !e.endTime
    );
    if (missingTimeDays.length > 0) {
      onNotice('시작 시간을 선택해 주세요.');
      return;
    }
    if (invalidDayRanges.length > 0) {
      onNotice('종료 시간이 시작 시간보다 늦도록 확인해 주세요.');
      return;
    }
    if (scStartDate && scEndDate && scEndDate < scStartDate) {
      onNotice('종료 날짜가 시작 날짜보다 빠릅니다.');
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
        childId: selectedChild,
        dayOfWeek: e.dayOfWeek,
        startTime: e.startTime,
        endTime: e.endTime,
        startDate: scStartDate || undefined,
        endDate: scEndDate || undefined,
        title,
        location: scLocation.trim() || undefined,
        category: 'academy',
        color: scColor,
      }));

    onSaveTimetableGroup(editingTimetableIds, entries);
    onNotice(
      editingTimetableIds.length > 0
        ? `"${title}" 스케줄이 수정되었습니다.`
        : `"${title}" 스케줄(${entries.length}개 요일)이 추가되었습니다.`
    );
    resetScheduleForm();
  };

  const handleSaveEvent = () => {
    const title = evTitle.trim();
    if (!title) {
      onNotice('이벤트 이름을 입력해 주세요.');
      return;
    }
    const scope = selectedChild === 'all' ? 'family' : selectedChild;

    if (editingEventId) {
      const orig = data.events.find((e) => e.id === editingEventId);
      if (orig) {
        onUpdateEvent({
          ...orig,
          scope,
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

    const datesToCreate =
      evDateMode === 'multi'
        ? Array.from(new Set(evMultiDates)).sort()
        : [evDate];

    if (datesToCreate.length === 0) {
      onNotice('날짜를 1개 이상 선택해 주세요.');
      return;
    }

    for (const dk of datesToCreate) {
      onAddEvent({
        scope,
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

  const handleSaveTodo = () => {
    const title = todoTitle.trim();
    if (!title) {
      onNotice('할 일 이름을 입력해 주세요.');
      return;
    }

    if (editingTaskId) {
      const orig = data.tasks.find((t) => t.id === editingTaskId);
      if (orig) {
        const targetChild = selectedChild === 'all' ? orig.childId : selectedChild;
        onUpdateTask({
          ...orig,
          childId: targetChild,
          date: todoDate,
          title,
          category: 'etc',
          points: 0,
          timeHint: todoTime.trim() || undefined,
          color: todoColor,
        });
        onNotice('할 일이 수정되었습니다.');
      }
      resetTodoForm();
      return;
    }

    if (editingRoutineId) {
      const orig = data.routines.find((r) => r.id === editingRoutineId);
      if (orig) {
        const ordered = sortDaysMonFirst(todoDays);
        onUpdateRoutine({
          ...orig,
          childId: selectedChild,
          title,
          category: 'etc',
          points: 0,
          daysOfWeek: ordered.length === 7 ? [] : ordered,
          timeHint: todoTime.trim() || undefined,
          color: todoColor,
        });
        onNotice('할 일이 수정되었습니다.');
      }
      resetTodoForm();
      return;
    }

    if (todoRepeatMode === 'date') {
      const targets =
        selectedChild === 'all'
          ? data.children.map((c) => c.id)
          : [selectedChild];
      for (const cid of targets) {
        onAddTask({
          childId: cid,
          date: todoDate,
          title,
          category: 'etc',
          points: 0,
          timeHint: todoTime.trim() || undefined,
          color: todoColor,
        });
      }
      onNotice('특정 날짜 할 일이 추가되었습니다.');
      resetTodoForm();
      return;
    }

    const ordered = sortDaysMonFirst(todoDays);
    onAddRoutine({
      childId: selectedChild,
      title,
      category: 'etc',
      points: 0,
      daysOfWeek: ordered.length === 7 ? [] : ordered,
      timeHint: todoTime.trim() || undefined,
      color: todoColor,
      active: true,
    });
    onNotice('반복 할 일이 추가되었습니다.');
    resetTodoForm();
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
    <div className="space-y-4">
      {/* STEP 2: Top Child Selector (후니 / 효니 / 모두) */}
      <section className="bg-white rounded-2xl border border-slate-200 p-3 shadow-card flex items-center gap-1.5 overflow-x-auto no-print">
        {data.children.map((child) => {
          const active = selectedChild === child.id;
          const theme = CHILD_COLOR_THEMES[child.color];
          return (
            <button
              key={child.id}
              type="button"
              onClick={() => {
                if (selectedChild !== child.id) {
                  setSelectedChild(child.id);
                  setSelectedListKeys([]);
                  resetScheduleForm();
                  resetEventForm();
                  resetTodoForm();
                }
              }}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 border shrink-0 transition-colors ${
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
        <button
          type="button"
          onClick={() => {
            if (selectedChild !== 'all') {
              setSelectedChild('all');
              setSelectedListKeys([]);
              resetScheduleForm();
              resetEventForm();
              resetTodoForm();
            }
          }}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold border shrink-0 transition-colors ${
            selectedChild === 'all'
              ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
              : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
          }`}
        >
          모두
        </button>
      </section>

      {/* STEP 3 & 4: 스케줄 / 이벤트 / 할일 Form + Registered List */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 no-print">
        {/* LEFT: Compact Essential-First Form */}
        <section
          ref={formRef}
          className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-4 space-y-3.5 shadow-card overflow-hidden"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900">
              {isAnyEditing ? `${activeChildName} 항목 수정` : `${activeChildName} 추가`}
            </h2>
            {isAnyEditing && (
              <button
                type="button"
                onClick={() => {
                  resetScheduleForm();
                  resetEventForm();
                  resetTodoForm();
                }}
                className="text-xs font-semibold text-slate-500 hover:text-slate-700"
              >
                수정 취소
              </button>
            )}
          </div>

          {/* 3-way Form Tabs: 스케줄 | 이벤트 | 할일 */}
          <div className="grid grid-cols-3 gap-1.5 bg-slate-100 p-1 rounded-xl">
            {(
              [
                { id: 'schedule', label: '스케줄', icon: <Clock className="w-3.5 h-3.5" /> },
                { id: 'event', label: '이벤트', icon: <Calendar className="w-3.5 h-3.5" /> },
                { id: 'todo', label: '할일', icon: <CheckSquare className="w-3.5 h-3.5" /> },
              ] as const
            ).map((t) => {
              const active = formTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    resetScheduleForm();
                    resetEventForm();
                    resetTodoForm();
                    setFormTab(t.id);
                  }}
                  className={`py-2 px-2 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1 transition-colors ${
                    active
                      ? 'bg-white text-indigo-700 shadow-sm'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {t.icon}
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          {/* ==================== TAB 1: 스케줄 (고정 시간표) ==================== */}
          {formTab === 'schedule' && (
            <div className="space-y-3">
              {/* 필수 1: 이름 */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-600">
                  이름
                </label>
                <input
                  type="text"
                  list="schedule-academy-suggestions"
                  placeholder="예: 영어학원, 학교, 태권도"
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
                  <div className="flex flex-wrap gap-1">
                    {academySuggestions.slice(0, 8).map((name) => {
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

              {/* 필수 2: 요일 */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-semibold text-slate-600">요일</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => applyQuickScheduleDays([1, 2, 3, 4, 5])}
                      className="text-[11px] font-semibold text-indigo-600 hover:underline"
                    >
                      평일
                    </button>
                    <button
                      type="button"
                      onClick={() => applyQuickScheduleDays([1, 2, 3, 4, 5, 6, 0])}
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

              {/* 필수 3: 시작 시간 */}
              {timeInputMode === 'same' && (
                <div className="min-w-0">
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-semibold text-slate-600">
                      시작 시간 (24시제)
                    </label>
                    {!showDetails && sameEnd && (
                      <span className="text-[11px] text-slate-400">
                        종료 {sameEnd} (자세히에서 변경)
                      </span>
                    )}
                  </div>
                  <Time24Input
                    value={sameStart}
                    onChange={handleSameStartChange}
                    allowEmpty
                    ariaLabel="시작 시간"
                  />
                </div>
              )}

              {/* 자세히 토글 */}
              <button
                type="button"
                onClick={() => setShowDetails((v) => !v)}
                className="w-full py-2 px-3 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs font-bold text-slate-600 flex items-center justify-between"
              >
                <span>
                  자세히{' '}
                  <span className="font-normal text-slate-400">
                    (종료시간 · 요일별 시간 · 기간 · 장소 · 색상)
                  </span>
                </span>
                {showDetails ? (
                  <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                )}
              </button>

              {/* 자세히 영역 */}
              {showDetails && (
                <div className="space-y-3 pt-1 border-t border-slate-100">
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
                    <div className="min-w-0">
                      <label className="block text-[11px] text-slate-500 mb-1">
                        종료 시간 (24시제)
                      </label>
                      <Time24Input
                        value={sameEnd}
                        onChange={(val) => {
                          setSameEnd(val);
                          setCustomEndTouched(Boolean(val));
                        }}
                        allowEmpty
                        ariaLabel="종료 시간"
                      />
                    </div>
                  ) : orderedScDays.length === 0 ? (
                    <p className="text-xs text-slate-400 text-center py-3 rounded-xl bg-slate-50 border border-dashed border-slate-200">
                      위에서 요일을 선택하면 요일별 시간 입력칸이 나타납니다.
                    </p>
                  ) : (
                    <div className="space-y-1.5">
                      {orderedScDays.map((day) => {
                        const range = perDayTimes[day] || {
                          start: sameStart,
                          end: sameEnd,
                        };
                        const bad =
                          Boolean(range.start && range.end) &&
                          timeToMinutes(range.start) >= timeToMinutes(range.end);
                        return (
                          <div
                            key={day}
                            className={`flex items-center gap-1.5 p-2 rounded-xl border ${
                              bad
                                ? 'bg-rose-50/70 border-rose-300'
                                : 'bg-slate-50 border-slate-200'
                            }`}
                          >
                            <span className="w-6 text-center text-xs font-extrabold text-indigo-700 shrink-0">
                              {DAY_LABELS[day]}
                            </span>
                            <div className="flex-1 min-w-0">
                              <Time24Input
                                compact
                                allowEmpty
                                value={range.start}
                                onChange={(val) =>
                                  setPerDayTimes((prev) => ({
                                    ...prev,
                                    [day]: {
                                      start: val,
                                      end:
                                        range.end ||
                                        (val ? addMinutesToTime(val, 60) : ''),
                                    },
                                  }))
                                }
                                ariaLabel={`${DAY_LABELS[day]}요일 시작 시간`}
                              />
                            </div>
                            <span className="text-xs text-slate-400 shrink-0">~</span>
                            <div className="flex-1 min-w-0">
                              <Time24Input
                                compact
                                allowEmpty
                                value={range.end}
                                onChange={(val) =>
                                  setPerDayTimes((prev) => ({
                                    ...prev,
                                    [day]: { ...range, end: val },
                                  }))
                                }
                                ariaLabel={`${DAY_LABELS[day]}요일 종료 시간`}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <div className="min-w-0">
                      <label className="block text-[11px] text-slate-500 mb-1">
                        시작 날짜 (선택)
                      </label>
                      <div className="relative min-w-0">
                        <input
                          type="date"
                          value={scStartDate}
                          onChange={(e) => setScStartDate(e.target.value)}
                          className="w-full min-w-0 max-w-full rounded-xl border border-slate-200 bg-white px-2 py-2 text-xs sm:text-sm"
                        />
                        {scStartDate && (
                          <button
                            type="button"
                            onClick={() => setScStartDate('')}
                            className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-slate-400 hover:bg-slate-500 text-white flex items-center justify-center"
                            title="시작 날짜 지우기"
                          >
                            <X className="w-2.5 h-2.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="min-w-0">
                      <label className="block text-[11px] text-slate-500 mb-1">
                        종료 날짜 (선택)
                      </label>
                      <div className="relative min-w-0">
                        <input
                          type="date"
                          value={scEndDate}
                          onChange={(e) => setScEndDate(e.target.value)}
                          className="w-full min-w-0 max-w-full rounded-xl border border-slate-200 bg-white px-2 py-2 text-xs sm:text-sm"
                        />
                        {scEndDate && (
                          <button
                            type="button"
                            onClick={() => setScEndDate('')}
                            className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-slate-400 hover:bg-slate-500 text-white flex items-center justify-center"
                            title="종료 날짜 지우기"
                          >
                            <X className="w-2.5 h-2.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                  {scStartDate && scEndDate && scEndDate < scStartDate && (
                    <p className="text-[11px] font-semibold text-rose-600">
                      종료 날짜가 시작 날짜보다 빠릅니다.
                    </p>
                  )}

                  <input
                    type="text"
                    placeholder="장소/메모 (선택, 예: 상가 3층)"
                    value={scLocation}
                    onChange={(e) => setScLocation(e.target.value)}
                    className="w-full min-w-0 rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />

                  {renderColorPicker(scColor, setScColor)}
                </div>
              )}

              {invalidDayRanges.length > 0 && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-semibold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  종료 시간이 시작 시간보다 빠르거나 같습니다 (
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
                          ? '모두'
                          : data.children.find((ch) => ch.id === c.slot.childId)?.name;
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

              <div className="flex gap-2">
                {editingTimetableIds.length > 0 && (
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
                  disabled={invalidDayRanges.length > 0}
                  onClick={handleSaveSchedule}
                  className="flex-1 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-sm font-bold inline-flex items-center justify-center gap-1.5"
                >
                  {editingTimetableIds.length > 0 ? (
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

          {/* ==================== TAB 2: 이벤트 (특정 날짜 일정) ==================== */}
          {formTab === 'event' && (
            <div className="space-y-3">
              {/* 필수 1: 이름 */}
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  이름
                </label>
                <input
                  type="text"
                  list="schedule-academy-suggestions"
                  placeholder="예: 수학 단원평가, 치과 예약, 가족 나들이"
                  value={evTitle}
                  onChange={(e) => setEvTitle(e.target.value)}
                  className="w-full min-w-0 rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {/* 필수 2: 날짜 (또는 자세히에서 여러 날짜 모드) */}
              {evDateMode === 'single' || editingEventId ? (
                <div className="min-w-0">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    날짜
                  </label>
                  <input
                    type="date"
                    value={evDate}
                    onChange={(e) => setEvDate(e.target.value)}
                    className="w-full min-w-0 max-w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-sm"
                  />
                </div>
              ) : (
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-600">
                    날짜 (여러 개 추가)
                  </label>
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
                      + 추가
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

              {/* 필수 3: 시작 시간 */}
              <div className="min-w-0">
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  시작 시간 <span className="font-normal text-slate-400">(24시제 · 선택)</span>
                </label>
                <Time24Input
                  value={evStart}
                  onChange={setEvStart}
                  allowEmpty
                  ariaLabel="이벤트 시작 시간"
                />
              </div>

              {/* 자세히 토글 */}
              <button
                type="button"
                onClick={() => setShowDetails((v) => !v)}
                className="w-full py-2 px-3 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs font-bold text-slate-600 flex items-center justify-between"
              >
                <span>
                  자세히{' '}
                  <span className="font-normal text-slate-400">
                    (종료날짜 · 여러날짜 · 종료시간 · 메모 · 색상)
                  </span>
                </span>
                {showDetails ? (
                  <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                )}
              </button>

              {showDetails && (
                <div className="space-y-3 pt-1 border-t border-slate-100">
                  {!editingEventId && (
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

                  <div className="grid grid-cols-2 gap-2">
                    {(evDateMode === 'single' || editingEventId) && (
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
                    <div className="min-w-0">
                      <label className="block text-[11px] text-slate-500 mb-1">
                        종료 시간 (선택)
                      </label>
                      <Time24Input
                        value={evEnd}
                        onChange={setEvEnd}
                        allowEmpty
                        ariaLabel="이벤트 종료 시간"
                      />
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
                </div>
              )}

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
                  onClick={handleSaveEvent}
                  className="flex-1 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold inline-flex items-center justify-center gap-1.5"
                >
                  {editingEventId ? (
                    <>
                      <Check className="w-4 h-4" /> 이벤트 수정 저장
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

          {/* ==================== TAB 3: 할일 (체크리스트) ==================== */}
          {formTab === 'todo' && (
            <div className="space-y-3">
              {/* 필수 1: 이름 */}
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  이름
                </label>
                <input
                  type="text"
                  placeholder="예: 하루 30분 독서, 수학 문제집 2쪽, 책가방 챙기기"
                  value={todoTitle}
                  onChange={(e) => setTodoTitle(e.target.value)}
                  className="w-full min-w-0 rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {/* 필수 2: 요일 (기본 반복) 또는 특정 날짜 */}
              {todoRepeatMode === 'weekly' && !editingTaskId ? (
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-semibold text-slate-600">요일</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setTodoDays([1, 2, 3, 4, 5])}
                        className="text-[11px] font-semibold text-indigo-600 hover:underline"
                      >
                        평일
                      </button>
                      <button
                        type="button"
                        onClick={() => setTodoDays([1, 2, 3, 4, 5, 6, 0])}
                        className="text-[11px] font-semibold text-indigo-600 hover:underline"
                      >
                        매일
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-7 gap-1">
                    {WEEK_ORDER_MON_FIRST.map((d) => {
                      const active = todoDays.includes(d);
                      return (
                        <button
                          key={d}
                          type="button"
                          onClick={() => toggleTodoDay(d)}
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
              ) : (
                <div className="min-w-0">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    날짜
                  </label>
                  <input
                    type="date"
                    value={todoDate}
                    onChange={(e) => setTodoDate(e.target.value)}
                    className="w-full min-w-0 max-w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-sm"
                  />
                </div>
              )}

              {/* 필수 3: 시작 시간 */}
              <div className="min-w-0">
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  시작 시간 <span className="font-normal text-slate-400">(24시제 · 선택)</span>
                </label>
                <Time24Input
                  value={/^\d{2}:\d{2}$/.test(todoTime) ? todoTime : ''}
                  onChange={setTodoTime}
                  allowEmpty
                  ariaLabel="할일 시작 시간"
                />
              </div>

              {/* 자세히 토글 */}
              <button
                type="button"
                onClick={() => setShowDetails((v) => !v)}
                className="w-full py-2 px-3 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs font-bold text-slate-600 flex items-center justify-between"
              >
                <span>
                  자세히{' '}
                  <span className="font-normal text-slate-400">
                    (특정 날짜 하루만 · 색상)
                  </span>
                </span>
                {showDetails ? (
                  <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                )}
              </button>

              {showDetails && (
                <div className="space-y-3 pt-1 border-t border-slate-100">
                  {!editingRoutineId && !editingTaskId && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-slate-500">
                        반복 설정
                      </span>
                      <div className="inline-flex bg-slate-100 p-0.5 rounded-lg">
                        <button
                          type="button"
                          onClick={() => setTodoRepeatMode('weekly')}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors ${
                            todoRepeatMode === 'weekly'
                              ? 'bg-white text-slate-900 shadow-sm'
                              : 'text-slate-500'
                          }`}
                        >
                          요일 반복
                        </button>
                        <button
                          type="button"
                          onClick={() => setTodoRepeatMode('date')}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors ${
                            todoRepeatMode === 'date'
                              ? 'bg-white text-slate-900 shadow-sm'
                              : 'text-slate-500'
                          }`}
                        >
                          특정 날짜 하루만
                        </button>
                      </div>
                    </div>
                  )}

                  {renderColorPicker(todoColor, setTodoColor)}
                </div>
              )}

              <div className="flex gap-2">
                {(editingRoutineId || editingTaskId) && (
                  <button
                    type="button"
                    onClick={resetTodoForm}
                    className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 text-sm font-bold"
                  >
                    취소
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleSaveTodo}
                  className="flex-1 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold inline-flex items-center justify-center gap-1.5"
                >
                  {editingRoutineId || editingTaskId ? (
                    <>
                      <Check className="w-4 h-4" /> 할일 수정 저장
                    </>
                  ) : (
                    <>
                      <Plus className="w-4 h-4" /> 할일 추가
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </section>

        {/* RIGHT: Registered List (filtered by top child selector) */}
        <section className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-800">
              등록된 목록 · {activeChildName} ({totalCount})
            </h2>

            {visibleListKeys.length > 0 && (
              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={toggleSelectAllVisible}
                    className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>전체 선택</span>
                </label>
                {visibleSelectedKeys.length > 0 && (
                  <button
                    type="button"
                    onClick={handleBulkDelete}
                    className="px-2.5 py-1 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1 shadow-sm"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    선택 삭제 ({visibleSelectedKeys.length})
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'all', label: `전체 (${totalCount})` },
                { id: 'schedule', label: `스케줄 (${scheduleCount})` },
                { id: 'event', label: `이벤트 (${eventCount})` },
                { id: 'todo', label: `할일 (${todoCount})` },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  setListFilter(f.id);
                  setSelectedListKeys([]);
                }}
                className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border transition-colors ${
                  listFilter === f.id
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="space-y-2 max-h-[540px] overflow-y-auto pr-0.5">
            {/* Grouped Timetable Schedules */}
            {filteredTimetableGroups.map((group) => {
              const owner =
                group.childId === 'all'
                  ? '모두'
                  : data.children.find((c) => c.id === group.childId)?.name;
              const colorStyle = group.color
                ? ITEM_COLOR_THEMES[group.color]
                : undefined;
              const isEditing =
                editingTimetableIds.length > 0 &&
                group.slots.some((s) => editingTimetableIds.includes(s.id));

              const rowKey = `tt::${group.key}`;
              const isChecked = selectedListKeys.includes(rowKey);

              return (
                <div
                  key={group.key}
                  className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border text-xs ${
                    isEditing
                      ? 'ring-2 ring-indigo-500 border-indigo-400 bg-indigo-50/40'
                      : isChecked
                        ? 'ring-1 ring-rose-300 border-rose-300 bg-rose-50/40'
                        : colorStyle
                          ? colorStyle.card
                          : 'bg-slate-50 border-slate-100'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={() => toggleSelectKey(rowKey)}
                    aria-label={`${group.title} 선택`}
                    className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 shrink-0">
                        스케줄
                      </span>
                      <span className="font-bold text-slate-800 truncate">
                        {group.title}
                      </span>
                      <span className="text-slate-500">({owner})</span>
                    </div>
                    <div className="text-[11px] text-indigo-700 font-semibold mt-0.5 leading-relaxed">
                      {formatGroupScheduleSummary(group.slots)}
                    </div>
                    {(group.startDate || group.endDate) && (
                      <div className="text-[11px] text-slate-500 tabular-nums">
                        기간: {group.startDate || '~'} ~ {group.endDate || '계속'}
                      </div>
                    )}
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
                        setSelectedChild(group.childId);
                        setFormTab('schedule');
                        setEditingTimetableIds(group.slots.map((s) => s.id));
                        setScTitle(group.title);
                        setScStartDate(group.startDate || '');
                        setScEndDate(group.endDate || '');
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
                        setCustomEndTouched(true);

                        const map: Record<number, DayTimeRange> = {};
                        for (const s of group.slots) {
                          map[s.dayOfWeek] = {
                            start: s.startTime,
                            end: s.endTime,
                          };
                        }
                        setPerDayTimes(map);
                        setTimeInputMode(allSame ? 'same' : 'perDay');
                        setShowDetails(
                          !allSame ||
                            Boolean(
                              group.startDate ||
                                group.endDate ||
                                group.location ||
                                group.color
                            )
                        );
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
                        onNotice(`"${group.title}" 스케줄이 삭제되었습니다.`);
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
                  ? '모두'
                  : data.children.find((c) => c.id === ev.scope)?.name;
              const colorStyle = ev.color ? ITEM_COLOR_THEMES[ev.color] : undefined;
              const isEditing = editingEventId === ev.id;
              const rowKey = `ev::${ev.id}`;
              const isChecked = selectedListKeys.includes(rowKey);
              return (
                <div
                  key={ev.id}
                  className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border text-xs ${
                    isEditing
                      ? 'ring-2 ring-indigo-500 border-indigo-400 bg-indigo-50/40'
                      : isChecked
                        ? 'ring-1 ring-rose-300 border-rose-300 bg-rose-50/40'
                        : colorStyle
                          ? colorStyle.card
                          : 'bg-slate-50 border-slate-100'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={() => toggleSelectKey(rowKey)}
                    aria-label={`${ev.title} 선택`}
                    className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 shrink-0"
                  />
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
                        setSelectedChild(ev.scope === 'family' ? 'all' : ev.scope);
                        setFormTab('event');
                        setEditingEventId(ev.id);
                        setEvTitle(ev.title);
                        setEvDate(ev.date);
                        setEvEndDate(ev.endDate || '');
                        setEvStart(ev.startTime || '');
                        setEvEnd(ev.endTime || '');
                        setEvMemo(ev.memo || '');
                        setEvColor(ev.color);
                        setShowDetails(
                          Boolean(ev.endDate || ev.endTime || ev.memo || ev.color)
                        );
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

            {/* Repeating Todos (Routines) */}
            {filteredRoutines.map((r) => {
              const owner =
                r.childId === 'all'
                  ? '모두'
                  : data.children.find((c) => c.id === r.childId)?.name;
              const daysStr =
                r.daysOfWeek.length === 0
                  ? '매일'
                  : sortDaysMonFirst(r.daysOfWeek)
                      .map((d) => DAY_LABELS[d])
                      .join('·');
              const colorStyle = r.color ? ITEM_COLOR_THEMES[r.color] : undefined;
              const isEditing = editingRoutineId === r.id;
              const rowKey = `rt::${r.id}`;
              const isChecked = selectedListKeys.includes(rowKey);
              return (
                <div
                  key={r.id}
                  className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border text-xs transition-opacity ${
                    !r.active ? 'opacity-60' : ''
                  } ${
                    isEditing
                      ? 'ring-2 ring-indigo-500 border-indigo-400 bg-indigo-50/40'
                      : isChecked
                        ? 'ring-1 ring-rose-300 border-rose-300 bg-rose-50/40'
                        : colorStyle
                          ? colorStyle.card
                          : 'bg-slate-50 border-slate-100'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={() => toggleSelectKey(rowKey)}
                    aria-label={`${r.title} 선택`}
                    className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-violet-100 text-violet-800 shrink-0">
                        할일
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
                        setSelectedChild(r.childId);
                        setFormTab('todo');
                        setTodoRepeatMode('weekly');
                        setEditingRoutineId(r.id);
                        setTodoTitle(r.title);
                        setTodoDays(
                          r.daysOfWeek.length === 0
                            ? [1, 2, 3, 4, 5, 6, 0]
                            : sortDaysMonFirst(r.daysOfWeek)
                        );
                        setTodoTime(r.timeHint || '');
                        setTodoColor(r.color);
                        setShowDetails(Boolean(r.color));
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
                        if (editingRoutineId === r.id) resetTodoForm();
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

            {/* Date-Specific Todos (Tasks) */}
            {filteredTasks.map((t) => {
              const child = data.children.find((c) => c.id === t.childId);
              const colorStyle = t.color ? ITEM_COLOR_THEMES[t.color] : undefined;
              const isEditing = editingTaskId === t.id;
              const rowKey = `tk::${t.id}`;
              const isChecked = selectedListKeys.includes(rowKey);
              return (
                <div
                  key={t.id}
                  className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border text-xs ${
                    isEditing
                      ? 'ring-2 ring-indigo-500 border-indigo-400 bg-indigo-50/40'
                      : isChecked
                        ? 'ring-1 ring-rose-300 border-rose-300 bg-rose-50/40'
                        : colorStyle
                          ? colorStyle.card
                          : 'bg-slate-50 border-slate-100'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={() => toggleSelectKey(rowKey)}
                    aria-label={`${t.title} 선택`}
                    className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 shrink-0">
                        할일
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
                        setSelectedChild(t.childId);
                        setFormTab('todo');
                        setTodoRepeatMode('date');
                        setEditingTaskId(t.id);
                        setTodoTitle(t.title);
                        setTodoDate(t.date);
                        setTodoTime(t.timeHint || '');
                        setTodoColor(t.color);
                        setShowDetails(Boolean(t.color));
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
                        if (editingTaskId === t.id) resetTodoForm();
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
              filteredEvents.length === 0 &&
              filteredRoutines.length === 0 &&
              filteredTasks.length === 0 && (
                <p className="text-xs text-slate-400 text-center py-10">
                  등록된 항목이 없습니다.
                </p>
              )}
          </div>
        </section>
      </div>

      {/* Kid-Facing Preview & Print Section */}
      <section className="bg-white rounded-2xl border border-slate-200 p-4 shadow-card space-y-4 print-clean-card">
        <div className="hidden print-only pb-2 border-b border-slate-300">
          <h2 className="text-xl font-extrabold text-slate-900">
            {data.settings.familyTitle} —{' '}
            {selectedChild === 'all'
              ? '전체 주간 시간표'
              : `${activeChildName} 주간 시간표`}
          </h2>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 no-print">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-sm font-bold text-slate-800">
              아이 화면 미리보기 ({activeChildName})
            </h2>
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
                이번주 일정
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
            selectedChildId={selectedChild === 'all' ? 'both' : selectedChild}
            fixedOnly={printFixedOnly}
          />
        ) : (
          <ScheduleView
            data={data}
            todayKey={todayKey}
            selectedChildId={selectedChild === 'all' ? 'both' : selectedChild}
            onToggleRoutine={onToggleRoutine}
            onToggleTask={onToggleTask}
            onOpenCompletionSticker={() => {}}
          />
        )}

        {/* Print Memo (editable on screen, single or left/right 2 boxes on print) */}
        {(() => {
          const leftMemo = data.settings.timetablePrintMemos?.[selectedChild] || '';
          const rightMemo = data.settings.timetablePrintMemosRight?.[selectedChild] || '';
          const isSplit = Boolean(
            data.settings.timetablePrintMemoSplit?.[selectedChild]
          );
          const hasAnyMemo = Boolean(leftMemo.trim() || (isSplit && rightMemo.trim()));

          const updateLeftMemo = (val: string) =>
            onUpdateSettings({
              timetablePrintMemos: {
                ...(data.settings.timetablePrintMemos || {}),
                [selectedChild]: val,
              },
            });

          const updateRightMemo = (val: string) =>
            onUpdateSettings({
              timetablePrintMemosRight: {
                ...(data.settings.timetablePrintMemosRight || {}),
                [selectedChild]: val,
              },
            });

          const toggleSplit = (checked: boolean) =>
            onUpdateSettings({
              timetablePrintMemoSplit: {
                ...(data.settings.timetablePrintMemoSplit || {}),
                [selectedChild]: checked,
              },
            });

          return (
            <>
              <div className="pt-3 border-t border-slate-100 space-y-2 no-print">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <label className="text-xs font-bold text-slate-700">
                    메모{' '}
                    <span className="font-normal text-slate-400">
                      ({activeChildName} 시간표 프린트 하단에 네모박스로 출력)
                    </span>
                  </label>
                  <div className="flex items-center gap-3">
                    <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={isSplit}
                        onChange={(e) => toggleSplit(e.target.checked)}
                        className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                      />
                      <span>2칸 나누기 (왼쪽·오른쪽)</span>
                    </label>
                    {hasAnyMemo && (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSettings({
                            timetablePrintMemos: {
                              ...(data.settings.timetablePrintMemos || {}),
                              [selectedChild]: '',
                            },
                            timetablePrintMemosRight: {
                              ...(data.settings.timetablePrintMemosRight || {}),
                              [selectedChild]: '',
                            },
                          })
                        }
                        className="text-[11px] font-semibold text-slate-400 hover:text-slate-600"
                      >
                        지우기
                      </button>
                    )}
                  </div>
                </div>

                {isSplit ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="space-y-1 min-w-0">
                      <div className="text-[11px] font-semibold text-slate-500">
                        왼쪽 메모
                      </div>
                      <textarea
                        rows={3}
                        value={leftMemo}
                        onChange={(e) => updateLeftMemo(e.target.value)}
                        placeholder="왼쪽 박스에 출력할 메모를 입력하세요."
                        className="w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-y"
                      />
                    </div>
                    <div className="space-y-1 min-w-0">
                      <div className="text-[11px] font-semibold text-slate-500">
                        오른쪽 메모
                      </div>
                      <textarea
                        rows={3}
                        value={rightMemo}
                        onChange={(e) => updateRightMemo(e.target.value)}
                        placeholder="오른쪽 박스에 출력할 메모를 입력하세요."
                        className="w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-y"
                      />
                    </div>
                  </div>
                ) : (
                  <textarea
                    rows={3}
                    value={leftMemo}
                    onChange={(e) => updateLeftMemo(e.target.value)}
                    placeholder="예: 학원 셔틀버스 시간, 준비물, 비상 연락처 등 프린트할 메모를 입력하세요."
                    className="w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-y"
                  />
                )}
              </div>

              {(isSplit || leftMemo.trim()) && (
                <div className="hidden print-only mt-3">
                  {isSplit ? (
                    <div className="grid grid-cols-2 gap-3">
                      <div className="border-2 border-slate-500 bg-white p-3 min-h-[88px]">
                        <div className="text-[11px] font-extrabold text-slate-700 pb-1 mb-1.5 border-b border-slate-200">
                          메모
                        </div>
                        <div className="text-xs text-slate-900 whitespace-pre-wrap leading-relaxed">
                          {leftMemo}
                        </div>
                      </div>
                      <div className="border-2 border-slate-500 bg-white p-3 min-h-[88px]">
                        <div className="text-[11px] font-extrabold text-slate-700 pb-1 mb-1.5 border-b border-slate-200">
                          메모
                        </div>
                        <div className="text-xs text-slate-900 whitespace-pre-wrap leading-relaxed">
                          {rightMemo}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="border-2 border-slate-500 bg-white p-3 min-h-[88px]">
                      <div className="text-[11px] font-extrabold text-slate-700 pb-1 mb-1.5 border-b border-slate-200">
                        메모
                      </div>
                      <div className="text-xs text-slate-900 whitespace-pre-wrap leading-relaxed">
                        {leftMemo}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          );
        })()}
      </section>
    </div>
  );
};
