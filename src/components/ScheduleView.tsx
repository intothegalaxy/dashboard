import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  Sticker,
} from 'lucide-react';
import {
  CHILD_COLOR_THEMES,
  DashboardData,
  EVENT_CATEGORY_META,
  ITEM_COLOR_THEMES,
  RoutineTemplate,
  TIMETABLE_CATEGORY_META,
} from '../types/dashboard';
import {
  DAY_LABELS,
  addDays,
  formatKoreanDate,
  formatKoreanFullDate,
  getDayOfWeek,
  getWeekDateKeys,
  isDateInRange,
  isTimetableSlotActiveOnDate,
  parseDateKey,
  timeToMinutes,
} from '../utils/date';
import { getDailyItemsForChild, isDateCompletedForChild } from '../utils/points';
import { ChildAvatar } from './ChildAvatar';

interface ScheduleViewProps {
  data: DashboardData;
  todayKey: string;
  selectedChildId: string | 'both';
  /** When true (Parent Mode preview), show independent Sat/Sun checkboxes */
  showWeekendCheckboxes?: boolean;
  onToggleRoutine: (childId: string, dateKey: string, routine: RoutineTemplate) => void;
  onToggleTask: (taskId: string) => void;
  onOpenCompletionSticker: (childId: string, dateKey: string) => void;
}

export const ScheduleView: React.FC<ScheduleViewProps> = ({
  data,
  todayKey,
  selectedChildId,
  showWeekendCheckboxes = false,
  onToggleRoutine,
  onToggleTask,
  onOpenCompletionSticker,
}) => {
  const [cursorDate, setCursorDate] = useState<string>(todayKey);
  /** null = full week; YYYY-MM-DD = focused day detail */
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [includeSat, setIncludeSat] = useState(true);
  const [includeSun, setIncludeSun] = useState(true);

  const activeChildIds = useMemo(() => {
    if (selectedChildId === 'both') return data.children.map((c) => c.id);
    return [selectedChildId];
  }, [selectedChildId, data.children]);

  const childMap = useMemo(
    () => new Map(data.children.map((c) => [c.id, c])),
    [data.children]
  );

  const stickerMap = useMemo(
    () => new Map(data.stickers.map((s) => [s.id, s])),
    [data.stickers]
  );

  /** Only returns stickers for children who 100% completed all tasks on `dateKey` */
  const getCompletedStickersForDate = (dateKey: string) => {
    const result: {
      childId: string;
      childName: string;
      sticker: DashboardData['stickers'][number];
    }[] = [];
    for (const cid of activeChildIds) {
      if (!isDateCompletedForChild(data, cid, dateKey)) continue;
      const placed = data.placedStickers.find(
        (p) => p.childId === cid && p.date === dateKey
      );
      if (!placed) continue;
      const sticker = stickerMap.get(placed.stickerId);
      if (!sticker) continue;
      result.push({
        childId: cid,
        childName: childMap.get(cid)?.name || '',
        sticker,
      });
    }
    return result;
  };

  const moveCursor = (dir: -1 | 1) => {
    if (selectedDate) {
      const next = addDays(selectedDate, dir);
      setSelectedDate(next);
      setCursorDate(next);
    } else {
      setCursorDate((d) => addDays(d, dir * 7));
    }
  };

  const getEventsForDate = (dateKey: string) =>
    data.events.filter(
      (ev) =>
        isDateInRange(dateKey, ev.date, ev.endDate) &&
        (ev.scope === 'family' || activeChildIds.includes(ev.scope))
    );

  const getSlotsForDate = (dateKey: string) => {
    const dow = getDayOfWeek(dateKey);
    return data.timetable
      .filter(
        (s) =>
          s.dayOfWeek === dow &&
          isTimetableSlotActiveOnDate(s, dateKey) &&
          (s.childId === 'all' || activeChildIds.includes(s.childId))
      )
      .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));
  };

  const getTimedTasksForDate = (dateKey: string) =>
    data.tasks
      .filter(
        (t) =>
          t.date === dateKey &&
          activeChildIds.includes(t.childId) &&
          Boolean(t.timeHint?.trim())
      )
      .sort((a, b) => timeToMinutes(a.timeHint || '') - timeToMinutes(b.timeHint || ''));

  const getMergedTimelineForDate = (dateKey: string) => {
    const slots = getSlotsForDate(dateKey);
    const timedTasks = getTimedTasksForDate(dateKey);
    const events = getEventsForDate(dateKey);
    return [
      ...slots.map((slot) => ({
        kind: 'slot' as const,
        sortMin: timeToMinutes(slot.startTime),
        slot,
      })),
      ...timedTasks.map((task) => ({
        kind: 'task' as const,
        sortMin: timeToMinutes(task.timeHint || ''),
        task,
      })),
      ...events.map((ev) => ({
        kind: 'event' as const,
        sortMin: ev.startTime?.trim() ? timeToMinutes(ev.startTime) : -1,
        ev,
      })),
    ].sort((a, b) => a.sortMin - b.sortMin);
  };

  const weekDates = useMemo(() => getWeekDateKeys(cursorDate), [cursorDate]);

  const visibleWeekDates = useMemo(() => {
    if (!showWeekendCheckboxes) return weekDates;
    return weekDates.filter((dk) => {
      const dow = getDayOfWeek(dk);
      if (dow === 6 && !includeSat) return false;
      if (dow === 0 && !includeSun) return false;
      return true;
    });
  }, [weekDates, showWeekendCheckboxes, includeSat, includeSun]);

  const activeSelectedDate =
    selectedDate && (!showWeekendCheckboxes || visibleWeekDates.includes(selectedDate))
      ? selectedDate
      : null;

  const weeklyGridColsClass =
    visibleWeekDates.length === 5
      ? 'md:grid-cols-5 print-cols-5'
      : visibleWeekDates.length === 6
        ? 'md:grid-cols-6 print-cols-6'
        : 'md:grid-cols-7 print-cols-7';

  const dayBarColsClass =
    visibleWeekDates.length === 5
      ? 'grid-cols-6'
      : visibleWeekDates.length === 6
        ? 'grid-cols-7'
        : 'grid-cols-8';

  const headerLabel = useMemo(() => {
    if (activeSelectedDate) return formatKoreanFullDate(activeSelectedDate);
    return `${formatKoreanDate(visibleWeekDates[0])} – ${formatKoreanDate(
      visibleWeekDates[visibleWeekDates.length - 1]
    )}`;
  }, [activeSelectedDate, visibleWeekDates]);

  return (
    <div className="space-y-4">
      {/* Print-only date range subtitle */}
      <div className="hidden print-only text-xs font-bold text-slate-600">
        {headerLabel}
      </div>

      {/* Toolbar: Week Nav + Optional Sat/Sun Checkboxes + Clickable Weekday Selector */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-card p-3 space-y-2.5 no-print">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => moveCursor(-1)}
            className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 shrink-0"
            aria-label="이전"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div className="text-sm font-bold text-slate-800 text-center truncate">
            {headerLabel}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => moveCursor(1)}
              className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600"
              aria-label="다음"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setCursorDate(todayKey);
                if (activeSelectedDate) setSelectedDate(todayKey);
              }}
              className="px-3 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800"
            >
              {activeSelectedDate ? '오늘' : '이번주'}
            </button>
          </div>
        </div>

        {showWeekendCheckboxes && (
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2.5 py-1.5 rounded-xl bg-slate-100 text-xs font-bold text-slate-700">
              평일 (월–금)
            </span>
            <label
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-bold cursor-pointer select-none transition-colors ${
                includeSat
                  ? 'bg-sky-50 border-sky-200 text-sky-700'
                  : 'bg-white border-slate-200 text-slate-400'
              }`}
            >
              <input
                type="checkbox"
                checked={includeSat}
                onChange={(e) => setIncludeSat(e.target.checked)}
                className="rounded border-slate-300 text-sky-600 focus:ring-sky-500"
              />
              <span>토</span>
            </label>
            <label
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-bold cursor-pointer select-none transition-colors ${
                includeSun
                  ? 'bg-rose-50 border-rose-200 text-rose-700'
                  : 'bg-white border-slate-200 text-slate-400'
              }`}
            >
              <input
                type="checkbox"
                checked={includeSun}
                onChange={(e) => setIncludeSun(e.target.checked)}
                className="rounded border-slate-300 text-rose-600 focus:ring-rose-500"
              />
              <span>일</span>
            </label>
          </div>
        )}

        {/* Clickable Day Bar: 전체 + visible weekdays */}
        <div className={`grid ${dayBarColsClass} gap-1`}>
          <button
            type="button"
            onClick={() => setSelectedDate(null)}
            className={`py-1.5 px-1 rounded-xl text-[11px] font-bold border flex flex-col items-center justify-center transition-colors ${
              activeSelectedDate === null
                ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
            }`}
          >
            <span>전체</span>
            <span
              className={`text-[10px] font-medium ${
                activeSelectedDate === null ? 'text-slate-300' : 'text-slate-400'
              }`}
            >
              주간
            </span>
          </button>
          {visibleWeekDates.map((dk) => {
            const d = parseDateKey(dk);
            const dow = d.getDay();
            const isToday = dk === todayKey;
            const isSelected = activeSelectedDate === dk;
            return (
              <button
                key={dk}
                type="button"
                onClick={() =>
                  setSelectedDate((prev) => (prev === dk ? null : dk))
                }
                className={`py-1.5 px-1 rounded-xl text-xs font-bold border flex flex-col items-center justify-center gap-0.5 transition-colors ${
                  isSelected
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                    : isToday
                      ? 'bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <span
                  className={`text-[11px] leading-none ${
                    isSelected
                      ? 'text-indigo-100'
                      : dow === 0
                        ? 'text-rose-500'
                        : dow === 6
                          ? 'text-sky-600'
                          : 'text-slate-500'
                  }`}
                >
                  {DAY_LABELS[dow]}
                </span>
                <span className="text-xs leading-none tabular-nums">{d.getDate()}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* DAILY VIEW (when a specific weekday is clicked) */}
      {activeSelectedDate && (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
          <div className="md:col-span-6 bg-white rounded-2xl border border-slate-200 shadow-card p-4 space-y-3">
            <h3 className="text-sm font-bold text-slate-700 flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-slate-400" />
              시간표 & 일정
            </h3>

            {/* Unified Chronological Timeline (Timetable + Events + Timed Tasks) */}
            <div className="space-y-1.5">
              {getMergedTimelineForDate(activeSelectedDate).length === 0 ? (
                <p className="text-xs text-slate-400 py-4 text-center">
                  이 날의 시간표가 없습니다.
                </p>
              ) : (
                getMergedTimelineForDate(activeSelectedDate).map((entry) => {
                  if (entry.kind === 'event') {
                    const { ev } = entry;
                    const meta = EVENT_CATEGORY_META[ev.category];
                    const customColor = ev.color ? ITEM_COLOR_THEMES[ev.color] : undefined;
                    const owner =
                      ev.scope === 'family' ? '가족' : childMap.get(ev.scope)?.name || '';
                    return (
                      <div
                        key={`daily_ev_${ev.id}`}
                        className={`flex items-center gap-2.5 p-2.5 rounded-xl border ${
                          customColor ? customColor.card : meta.chip
                        }`}
                      >
                        <div
                          className={`w-1.5 self-stretch rounded-full shrink-0 ${
                            customColor ? customColor.bar : meta.dot
                          }`}
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-semibold text-slate-800 truncate">
                              {ev.title}
                            </span>
                            <span className="text-[11px] font-medium px-1.5 py-0.5 rounded bg-white/80 text-slate-700 shrink-0">
                              이벤트{owner ? ` · ${owner}` : ''}
                            </span>
                          </div>
                          <div className="text-xs text-slate-600 mt-0.5">
                            {ev.startTime
                              ? `${ev.startTime}${ev.endTime ? ` – ${ev.endTime}` : ''}`
                              : '종일'}
                            {ev.memo ? ` · ${ev.memo}` : ''}
                          </div>
                        </div>
                      </div>
                    );
                  }
                  if (entry.kind === 'task') {
                    const { task } = entry;
                    const customColor = task.color
                      ? ITEM_COLOR_THEMES[task.color]
                      : undefined;
                    const owner = childMap.get(task.childId)?.name;
                    return (
                      <div
                        key={`daily_task_${task.id}`}
                        className={`flex items-center gap-2.5 p-2.5 rounded-xl border ${
                          customColor
                            ? `${customColor.card} ${task.completed ? 'opacity-60' : ''}`
                            : 'border-indigo-200 bg-indigo-50/40'
                        }`}
                      >
                        <div
                          className={`w-1.5 self-stretch rounded-full shrink-0 ${
                            customColor ? customColor.bar : 'bg-indigo-500'
                          }`}
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`text-sm font-semibold truncate ${
                                task.completed
                                  ? 'line-through text-slate-400'
                                  : 'text-slate-800'
                              }`}
                            >
                              {task.title}
                            </span>
                            <span className="text-[11px] font-medium px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-700 shrink-0">
                              할 일{owner ? ` · ${owner}` : ''}
                            </span>
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            시작 {task.timeHint}
                          </div>
                        </div>
                      </div>
                    );
                  }
                  const { slot } = entry;
                  const meta = TIMETABLE_CATEGORY_META[slot.category];
                  const customColor = slot.color
                    ? ITEM_COLOR_THEMES[slot.color]
                    : undefined;
                  const owner =
                    slot.childId === 'all' ? '공통' : childMap.get(slot.childId)?.name;
                  return (
                    <div
                      key={slot.id}
                      className={`flex items-center gap-2.5 p-2.5 rounded-xl border ${
                        customColor ? customColor.card : 'border-slate-200 bg-white'
                      }`}
                    >
                      <div
                        className={`w-1.5 self-stretch rounded-full shrink-0 ${
                          customColor ? customColor.bar : meta.bar
                        }`}
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-slate-800 truncate">
                            {slot.title}
                          </span>
                          <span className="text-[11px] text-slate-500 shrink-0">
                            {owner}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5">
                          <span>
                            {slot.startTime} – {slot.endTime}
                          </span>
                          {slot.location && (
                            <span className="inline-flex items-center gap-0.5 truncate">
                              <MapPin className="w-3 h-3" /> {slot.location}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="md:col-span-6 bg-white rounded-2xl border border-slate-200 shadow-card p-4 space-y-4">
            <h3 className="text-sm font-bold text-slate-700">
              {formatKoreanDate(activeSelectedDate)} 할 일
            </h3>
            {activeChildIds.map((cid) => {
              const child = childMap.get(cid);
              if (!child) return null;
              const theme = CHILD_COLOR_THEMES[child.color];
              const daily = getDailyItemsForChild(data, cid, activeSelectedDate);
              const isAllDone =
                daily.totalCount > 0 && daily.completedCount === daily.totalCount;
              const placed = data.placedStickers.find(
                (p) => p.childId === cid && p.date === activeSelectedDate
              );
              const doneSticker =
                isAllDone && placed ? stickerMap.get(placed.stickerId) : undefined;
              return (
                <div key={cid} className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-bold text-slate-600 flex items-center gap-1.5">
                      <ChildAvatar child={child} size="sm" /> {child.name} (
                      {daily.completedCount}/{daily.totalCount})
                    </div>
                    {isAllDone && (
                      <button
                        type="button"
                        onClick={() => onOpenCompletionSticker(cid, activeSelectedDate)}
                        className="px-2.5 py-1 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold inline-flex items-center gap-1.5"
                      >
                        {doneSticker ? (
                          <>
                            <img
                              src={doneSticker.dataUrl}
                              alt={doneSticker.name}
                              className="w-8 h-8 object-contain"
                            />
                            <span>스티커 변경</span>
                          </>
                        ) : (
                          <>
                            <Sticker className="w-3.5 h-3.5" />
                            <span>완료 스티커 고르기</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                  {daily.totalCount === 0 ? (
                    <p className="text-xs text-slate-400">할 일이 없습니다.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {daily.routines.map(({ template, completed }) => {
                        const customColor = template.color
                          ? ITEM_COLOR_THEMES[template.color]
                          : undefined;
                        return (
                          <button
                            key={template.id}
                            type="button"
                            onClick={() =>
                              onToggleRoutine(cid, activeSelectedDate, template)
                            }
                            className={`w-full text-left flex items-center gap-2.5 p-2.5 rounded-xl border transition-colors ${
                              customColor
                                ? `${customColor.card} ${completed ? 'opacity-60' : ''}`
                                : 'border-slate-200 hover:bg-slate-50'
                            }`}
                          >
                            <span
                              className={`w-5 h-5 rounded-md flex items-center justify-center border shrink-0 ${
                                completed
                                  ? `${theme.bg} border-transparent text-white`
                                  : 'border-slate-300 bg-white'
                              }`}
                            >
                              {completed && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                            </span>
                            <span
                              className={`text-sm flex-1 min-w-0 truncate ${
                                completed ? 'line-through text-slate-400' : 'text-slate-800'
                              }`}
                            >
                              {template.title}
                            </span>
                            {template.timeHint && (
                              <span className="text-xs text-slate-400 shrink-0">
                                {template.timeHint}
                              </span>
                            )}
                          </button>
                        );
                      })}
                      {daily.tasks.map((task) => {
                        const customColor = task.color
                          ? ITEM_COLOR_THEMES[task.color]
                          : undefined;
                        return (
                          <button
                            key={task.id}
                            type="button"
                            onClick={() => onToggleTask(task.id)}
                            className={`w-full text-left flex items-center gap-2.5 p-2.5 rounded-xl border transition-colors ${
                              customColor
                                ? `${customColor.card} ${task.completed ? 'opacity-60' : ''}`
                                : 'border-slate-200 hover:bg-slate-50'
                            }`}
                          >
                            <span
                              className={`w-5 h-5 rounded-md flex items-center justify-center border shrink-0 ${
                                task.completed
                                  ? `${theme.bg} border-transparent text-white`
                                  : 'border-slate-300 bg-white'
                              }`}
                            >
                              {task.completed && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                            </span>
                            <span
                              className={`text-sm flex-1 min-w-0 truncate ${
                                task.completed
                                  ? 'line-through text-slate-400'
                                  : 'text-slate-800'
                              }`}
                            >
                              {task.timeHint && (
                                <span className="text-xs font-bold text-indigo-600 mr-1.5">
                                  {task.timeHint}
                                </span>
                              )}
                              {task.title}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* WEEKLY VIEW (Default: visible days; click any day to jump into that day) */}
      {!activeSelectedDate && (
        <div
          className={`grid grid-cols-1 gap-2.5 print-timetable-grid ${weeklyGridColsClass}`}
        >
          {visibleWeekDates.map((dk) => {
            const isToday = dk === todayKey;
            const d = parseDateKey(dk);
            const dow = d.getDay();
            const timeline = getMergedTimelineForDate(dk);
            const doneStickers = getCompletedStickersForDate(dk);

            const taskSummary = activeChildIds.reduce(
              (acc, cid) => {
                const daily = getDailyItemsForChild(data, cid, dk);
                return {
                  done: acc.done + daily.completedCount,
                  total: acc.total + daily.totalCount,
                };
              },
              { done: 0, total: 0 }
            );

            return (
              <div
                key={dk}
                className={`rounded-2xl border p-3 flex flex-col gap-2 bg-white shadow-card ${
                  isToday ? 'border-indigo-400 ring-1 ring-indigo-300' : 'border-slate-200'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setCursorDate(dk);
                    setSelectedDate(dk);
                  }}
                  className="flex items-center justify-between pb-2 border-b border-slate-100 text-left"
                >
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`text-xs font-bold ${
                        dow === 0
                          ? 'text-rose-500'
                          : dow === 6
                            ? 'text-sky-600'
                            : 'text-slate-600'
                      }`}
                    >
                      {DAY_LABELS[dow]}
                    </span>
                    <span
                      className={`text-sm font-bold px-1.5 py-0.5 rounded-md ${
                        isToday ? 'bg-indigo-600 text-white' : 'text-slate-800'
                      }`}
                    >
                      {d.getMonth() + 1}/{d.getDate()}
                    </span>
                  </div>
                  {taskSummary.total > 0 && (
                    <span className="text-[11px] font-semibold text-slate-400">
                      {taskSummary.done}/{taskSummary.total}
                    </span>
                  )}
                </button>

                {/* Completion Stickers (only if 100% done) */}
                {doneStickers.length > 0 && (
                  <div className="flex items-center justify-center gap-1.5 py-1 rounded-xl bg-amber-50/70 border border-amber-100">
                    {doneStickers.map((entry) => (
                      <img
                        key={entry.childId}
                        src={entry.sticker.dataUrl}
                        alt={`${entry.childName} 완료 스티커`}
                        title={`${entry.childName} 완료 스티커`}
                        className="w-10 h-10 object-contain"
                      />
                    ))}
                  </div>
                )}

                {/* Unified Chronological Timeline (Timetable + Events + Timed Tasks) */}
                <div className="space-y-1.5 flex-1">
                  {timeline.map((entry) => {
                    if (entry.kind === 'event') {
                      const { ev } = entry;
                      const meta = EVENT_CATEGORY_META[ev.category];
                      const customColor = ev.color
                        ? ITEM_COLOR_THEMES[ev.color]
                        : undefined;
                      const childLabel =
                        selectedChildId === 'both'
                          ? ev.scope === 'family'
                            ? '가족'
                            : childMap.get(ev.scope)?.name
                          : null;
                      return (
                        <div
                          key={`wk_ev_${ev.id}`}
                          className={`p-1.5 rounded-lg border text-[11px] leading-snug ${
                            customColor ? customColor.card : meta.chip
                          }`}
                        >
                          <div className="font-bold truncate">{ev.title}</div>
                          <div className="opacity-80 text-[10px] flex items-center justify-between gap-1">
                            <span>
                              {ev.startTime
                                ? `${ev.startTime}${ev.endTime ? `–${ev.endTime}` : ''}`
                                : '종일'}
                            </span>
                            {childLabel && <span className="shrink-0">{childLabel}</span>}
                          </div>
                          {ev.memo && (
                            <div className="opacity-70 text-[10px] truncate mt-0.5">
                              {ev.memo}
                            </div>
                          )}
                        </div>
                      );
                    }
                    if (entry.kind === 'task') {
                      const { task } = entry;
                      const customColor = task.color
                        ? ITEM_COLOR_THEMES[task.color]
                        : undefined;
                      const childLabel =
                        selectedChildId === 'both'
                          ? childMap.get(task.childId)?.name
                          : null;
                      return (
                        <div
                          key={`wk_task_${task.id}`}
                          className={`p-1.5 rounded-lg border text-[11px] leading-snug ${
                            customColor
                              ? `${customColor.card} ${task.completed ? 'opacity-60' : ''}`
                              : 'bg-indigo-50/60 border-indigo-200 text-indigo-950'
                          }`}
                        >
                          <div
                            className={`font-bold truncate ${
                              task.completed ? 'line-through opacity-70' : ''
                            }`}
                          >
                            {task.title}
                          </div>
                          <div className="opacity-75 text-[10px] flex items-center justify-between">
                            <span>{task.timeHint} 할일</span>
                            {childLabel && <span>{childLabel}</span>}
                          </div>
                        </div>
                      );
                    }
                    const { slot } = entry;
                    const meta = TIMETABLE_CATEGORY_META[slot.category];
                    const customColor = slot.color
                      ? ITEM_COLOR_THEMES[slot.color]
                      : undefined;
                    const childLabel =
                      selectedChildId === 'both' && slot.childId !== 'all'
                        ? childMap.get(slot.childId)?.name
                        : null;
                    return (
                      <div
                        key={slot.id}
                        className={`p-1.5 rounded-lg border text-[11px] leading-snug ${
                          customColor ? customColor.card : meta.card
                        }`}
                      >
                        <div className="font-bold truncate">{slot.title}</div>
                        <div className="opacity-75 text-[10px] flex items-center justify-between gap-1">
                          <span>
                            {slot.startTime}–{slot.endTime}
                          </span>
                          {childLabel && <span className="shrink-0">{childLabel}</span>}
                        </div>
                        {slot.location && (
                          <div className="opacity-70 text-[10px] truncate mt-0.5">
                            {slot.location}
                          </div>
                        )}
                      </div>
                    );
                  })}
                  {timeline.length === 0 && (
                    <div className="text-[11px] text-slate-300 py-2 text-center">일정 없음</div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
