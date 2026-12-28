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
  parseDateKey,
  timeToMinutes,
} from '../utils/date';
import { getDailyItemsForChild, isDateCompletedForChild } from '../utils/points';
import { ChildAvatar } from './ChildAvatar';

type ScheduleMode = 'daily' | 'weekly';

interface ScheduleViewProps {
  data: DashboardData;
  todayKey: string;
  selectedChildId: string | 'both';
  onToggleRoutine: (childId: string, dateKey: string, routine: RoutineTemplate) => void;
  onToggleTask: (taskId: string) => void;
  onOpenCompletionSticker: (childId: string, dateKey: string) => void;
}

export const ScheduleView: React.FC<ScheduleViewProps> = ({
  data,
  todayKey,
  selectedChildId,
  onToggleRoutine,
  onToggleTask,
  onOpenCompletionSticker,
}) => {
  const [mode, setMode] = useState<ScheduleMode>('weekly');
  const [cursorDate, setCursorDate] = useState<string>(todayKey);
  const [showWeekend, setShowWeekend] = useState(true);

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
    if (mode === 'daily') {
      setCursorDate((d) => addDays(d, dir));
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
    ].sort((a, b) => a.sortMin - b.sortMin);
  };

  const weekDates = useMemo(() => getWeekDateKeys(cursorDate), [cursorDate]);
  const visibleWeekDates = showWeekend ? weekDates : weekDates.slice(0, 5);

  const headerLabel = useMemo(() => {
    if (mode === 'daily') return formatKoreanFullDate(cursorDate);
    return `${formatKoreanDate(visibleWeekDates[0])} – ${formatKoreanDate(
      visibleWeekDates[visibleWeekDates.length - 1]
    )}`;
  }, [mode, cursorDate, visibleWeekDates]);

  return (
    <div className="space-y-4">
      {/* Toolbar: Daily / Weekly Switch + Date Nav */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-card p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="inline-flex bg-slate-100 p-1 rounded-xl">
            {(
              [
                { id: 'weekly', label: '주간' },
                { id: 'daily', label: '일간' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMode(tab.id)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  mode === tab.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {mode === 'weekly' && (
            <div className="inline-flex bg-slate-100 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setShowWeekend(false)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                  !showWeekend ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
                }`}
              >
                월–금
              </button>
              <button
                type="button"
                onClick={() => setShowWeekend(true)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                  showWeekend ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
                }`}
              >
                월–일
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-2">
          <button
            type="button"
            onClick={() => moveCursor(-1)}
            className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600"
            aria-label="이전"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div className="text-sm font-bold text-slate-800 min-w-[165px] text-center">
            {headerLabel}
          </div>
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
            onClick={() => setCursorDate(todayKey)}
            className="px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
          >
            오늘
          </button>
        </div>
      </div>

      {/* DAILY VIEW */}
      {mode === 'daily' && (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
          <div className="md:col-span-6 bg-white rounded-2xl border border-slate-200 shadow-card p-4 space-y-4">
            <h3 className="text-sm font-bold text-slate-700 flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-slate-400" />
              시간표 & 일정
            </h3>

            {/* Events */}
            {getEventsForDate(cursorDate).length > 0 && (
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-slate-400">특별 일정</div>
                {getEventsForDate(cursorDate).map((ev) => {
                  const meta = EVENT_CATEGORY_META[ev.category];
                  const customColor = ev.color ? ITEM_COLOR_THEMES[ev.color] : undefined;
                  const owner =
                    ev.scope === 'family' ? '가족' : childMap.get(ev.scope)?.name || '';
                  return (
                    <div
                      key={ev.id}
                      className={`p-2.5 rounded-xl border text-sm ${
                        customColor ? customColor.card : meta.chip
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold truncate">{ev.title}</span>
                        <span className="text-[11px] font-semibold opacity-80 shrink-0">
                          {owner}
                        </span>
                      </div>
                      {(ev.startTime || ev.memo) && (
                        <div className="text-xs opacity-80 mt-0.5">
                          {ev.startTime &&
                            `${ev.startTime}${ev.endTime ? `–${ev.endTime}` : ''} `}
                          {ev.memo}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Timetable + Timed Tasks */}
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-slate-400">
                시간표 · 시간 지정 할 일
              </div>
              {getMergedTimelineForDate(cursorDate).length === 0 ? (
                <p className="text-xs text-slate-400 py-4 text-center">
                  이 날의 시간표가 없습니다.
                </p>
              ) : (
                getMergedTimelineForDate(cursorDate).map((entry) => {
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
                            시작 {task.timeHint} · +{task.points}P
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
              {formatKoreanDate(cursorDate)} 할 일
            </h3>
            {activeChildIds.map((cid) => {
              const child = childMap.get(cid);
              if (!child) return null;
              const theme = CHILD_COLOR_THEMES[child.color];
              const daily = getDailyItemsForChild(data, cid, cursorDate);
              const isAllDone =
                daily.totalCount > 0 && daily.completedCount === daily.totalCount;
              const placed = data.placedStickers.find(
                (p) => p.childId === cid && p.date === cursorDate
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
                        onClick={() => onOpenCompletionSticker(cid, cursorDate)}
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
                            onClick={() => onToggleRoutine(cid, cursorDate, template)}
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
                            <span className="text-xs text-slate-500 shrink-0">
                              +{template.points}P
                            </span>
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
                            <span className="text-xs text-indigo-600 shrink-0">
                              +{task.points}P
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

      {/* WEEKLY VIEW (Unified Timetable + Schedule, Printable!) */}
      {mode === 'weekly' && (
        <div
          className={`grid grid-cols-1 gap-2.5 print-timetable-grid ${
            showWeekend ? 'md:grid-cols-7' : 'md:grid-cols-5'
          }`}
        >
          {visibleWeekDates.map((dk) => {
            const isToday = dk === todayKey;
            const d = parseDateKey(dk);
            const dow = d.getDay();
            const timeline = getMergedTimelineForDate(dk);
            const events = getEventsForDate(dk);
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
                    setMode('daily');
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

                {/* Special Events */}
                {events.map((ev) => {
                  const meta = EVENT_CATEGORY_META[ev.category];
                  const customColor = ev.color ? ITEM_COLOR_THEMES[ev.color] : undefined;
                  return (
                    <div
                      key={ev.id}
                      className={`px-2 py-1.5 rounded-lg border text-[11px] leading-tight ${
                        customColor ? customColor.chip : meta.chip
                      }`}
                    >
                      <div className="font-semibold truncate">{ev.title}</div>
                      {ev.startTime && (
                        <div className="text-[10px] opacity-80 mt-0.5">
                          {ev.startTime}
                          {ev.endTime ? `–${ev.endTime}` : ''}
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* Fixed Timetable + Timed Tasks */}
                <div className="space-y-1.5 flex-1">
                  {timeline.map((entry) => {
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
                  {timeline.length === 0 && events.length === 0 && (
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
