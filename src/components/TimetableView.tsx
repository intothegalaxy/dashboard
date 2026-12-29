import React, { useMemo, useState } from 'react';
import { Clock, MapPin } from 'lucide-react';
import {
  DashboardData,
  EVENT_CATEGORY_META,
  ITEM_COLOR_THEMES,
  TIMETABLE_CATEGORY_META,
} from '../types/dashboard';
import {
  DAY_LABELS,
  getDayOfWeek,
  getWeekDateKeys,
  isDateInRange,
  isTimetableSlotActiveOnDate,
  timeToMinutes,
} from '../utils/date';

interface TimetableViewProps {
  data: DashboardData;
  todayKey: string;
  selectedChildId: string | 'both';
  /** When true, only show fixed weekly timetable slots (exclude one-off tasks & events) */
  fixedOnly?: boolean;
}

export const TimetableView: React.FC<TimetableViewProps> = ({
  data,
  todayKey,
  selectedChildId,
  fixedOnly = false,
}) => {
  const todayDow = getDayOfWeek(todayKey);
  const [includeSat, setIncludeSat] = useState(true);
  const [includeSun, setIncludeSun] = useState(true);
  const [mobileDay, setMobileDay] = useState<number>(todayDow);

  const visibleDays = useMemo(() => {
    const days = [1, 2, 3, 4, 5];
    if (includeSat) days.push(6);
    if (includeSun) days.push(0);
    return days;
  }, [includeSat, includeSun]);

  const activeMobileDay = visibleDays.includes(mobileDay)
    ? mobileDay
    : visibleDays[0];

  const gridColsClass =
    visibleDays.length === 5
      ? 'grid-cols-5'
      : visibleDays.length === 6
        ? 'grid-cols-6'
        : 'grid-cols-7';

  const activeChildIds = useMemo(
    () =>
      selectedChildId === 'both'
        ? data.children.map((c) => c.id)
        : [selectedChildId],
    [selectedChildId, data.children]
  );

  const childMap = useMemo(
    () => new Map(data.children.map((c) => [c.id, c])),
    [data.children]
  );

  type TimetableEntry =
    | { kind: 'slot'; sortMin: number; slot: DashboardData['timetable'][number] }
    | { kind: 'task'; sortMin: number; task: DashboardData['tasks'][number] }
    | { kind: 'event'; sortMin: number; ev: DashboardData['events'][number] };

  const entriesByDay = useMemo(() => {
    const map = new Map<number, TimetableEntry[]>();
    for (let d = 0; d < 7; d++) map.set(d, []);

    const thisWeekDates = getWeekDateKeys(todayKey);
    const thisWeekDateSet = new Set(thisWeekDates);
    const dateByDow = new Map<number, string>();
    for (const dk of thisWeekDates) {
      dateByDow.set(getDayOfWeek(dk), dk);
    }

    for (const slot of data.timetable) {
      if (slot.childId !== 'all' && !activeChildIds.includes(slot.childId)) continue;
      const dayDateKey = dateByDow.get(slot.dayOfWeek);
      if (dayDateKey && !isTimetableSlotActiveOnDate(slot, dayDateKey)) continue;
      map.get(slot.dayOfWeek)?.push({
        kind: 'slot',
        sortMin: timeToMinutes(slot.startTime),
        slot,
      });
    }

    if (!fixedOnly) {
      for (const task of data.tasks) {
        if (!task.timeHint?.trim()) continue;
        if (!activeChildIds.includes(task.childId)) continue;
        if (!thisWeekDateSet.has(task.date)) continue;
        const dow = getDayOfWeek(task.date);
        map.get(dow)?.push({
          kind: 'task',
          sortMin: timeToMinutes(task.timeHint),
          task,
        });
      }

      for (const ev of data.events) {
        if (!ev.startTime?.trim()) continue;
        if (ev.scope !== 'family' && !activeChildIds.includes(ev.scope)) continue;
        for (const dk of thisWeekDates) {
          if (isDateInRange(dk, ev.date, ev.endDate)) {
            const dow = getDayOfWeek(dk);
            map.get(dow)?.push({
              kind: 'event',
              sortMin: timeToMinutes(ev.startTime),
              ev,
            });
          }
        }
      }
    }

    for (const list of map.values()) {
      list.sort((a, b) => a.sortMin - b.sortMin);
    }
    return map;
  }, [data.timetable, data.tasks, data.events, activeChildIds, todayKey, fixedOnly]);

  return (
    <div className="space-y-4">
      {/* Header Controls */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-card p-3 flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex items-center gap-2">
          <Clock className="w-4 h-4 text-slate-500" />
          <h2 className="text-sm font-bold text-slate-800">요일별 고정 시간표</h2>
        </div>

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
      </div>

      {/* Tablet / Desktop Multi-Column Grid (always shown when printing) */}
      <div className={`hidden md:grid print-timetable-grid gap-2.5 ${gridColsClass}`}>
        {visibleDays.map((dow) => {
          const isToday = dow === todayDow;
          const entries = entriesByDay.get(dow) || [];
          return (
            <div
              key={dow}
              className={`bg-white rounded-2xl border p-3 shadow-card flex flex-col gap-2 min-h-[340px] ${
                isToday ? 'border-indigo-400 ring-1 ring-indigo-300' : 'border-slate-200'
              }`}
            >
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <span
                  className={`text-sm font-bold ${
                    dow === 0
                      ? 'text-rose-500'
                      : dow === 6
                        ? 'text-sky-600'
                        : 'text-slate-800'
                  }`}
                >
                  {DAY_LABELS[dow]}요일
                </span>
                {isToday && (
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-indigo-600 text-white">
                    오늘
                  </span>
                )}
              </div>

              {entries.length === 0 ? (
                <div className="flex-1 flex items-center justify-center text-xs text-slate-300">
                  일정 없음
                </div>
              ) : (
                <div className="space-y-2">
                  {entries.map((entry) => {
                    if (entry.kind === 'event') {
                      const { ev } = entry;
                      const meta = EVENT_CATEGORY_META[ev.category];
                      const customColor = ev.color
                        ? ITEM_COLOR_THEMES[ev.color]
                        : undefined;
                      const owner =
                        ev.scope === 'family'
                          ? '가족'
                          : childMap.get(ev.scope)?.name;
                      return (
                        <div
                          key={`ttv_ev_${ev.id}_${dow}`}
                          className={`p-2 rounded-xl border ${
                            customColor ? customColor.card : meta.chip
                          }`}
                        >
                          <div className="text-[11px] font-semibold opacity-80 flex items-center justify-between gap-1">
                            <span>
                              {ev.startTime}
                              {ev.endTime ? `–${ev.endTime}` : ''}
                            </span>
                            <span className="text-[10px] font-bold px-1 rounded bg-white/75 text-slate-700">
                              일정
                            </span>
                          </div>
                          <div className="text-xs font-bold mt-0.5 leading-snug">
                            {ev.title}
                          </div>
                          {selectedChildId === 'both' && owner && (
                            <div className="text-[10px] opacity-80 mt-1 text-right font-semibold">
                              {owner}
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
                      const owner = childMap.get(task.childId)?.name;
                      return (
                        <div
                          key={`ttv_task_${task.id}`}
                          className={`p-2 rounded-xl border ${
                            customColor
                              ? `${customColor.card} ${task.completed ? 'opacity-60' : ''}`
                              : 'bg-indigo-50/60 border-indigo-200 text-indigo-950'
                          }`}
                        >
                          <div className="text-[11px] font-semibold opacity-75 flex items-center justify-between gap-1">
                            <span>시작 {task.timeHint}</span>
                            <span className="text-[10px] font-bold px-1 rounded bg-white/70 text-indigo-700">
                              할 일
                            </span>
                          </div>
                          <div
                            className={`text-xs font-bold mt-0.5 leading-snug ${
                              task.completed ? 'line-through opacity-70' : ''
                            }`}
                          >
                            {task.title}
                          </div>
                          {selectedChildId === 'both' && owner && (
                            <div className="text-[10px] opacity-80 mt-1 text-right font-semibold">
                              {owner}
                            </div>
                          )}
                        </div>
                      );
                    }
                    const { slot } = entry;
                    const meta = TIMETABLE_CATEGORY_META[slot.category];
                    const customColor = slot.color
                      ? ITEM_COLOR_THEMES[slot.color]
                      : undefined;
                    const owner =
                      slot.childId === 'all'
                        ? '공통'
                        : childMap.get(slot.childId)?.name;
                    return (
                      <div
                        key={slot.id}
                        className={`p-2 rounded-xl border ${
                          customColor ? customColor.card : meta.card
                        }`}
                      >
                        <div className="text-[11px] font-semibold opacity-75">
                          {slot.startTime}–{slot.endTime}
                        </div>
                        <div className="text-xs font-bold mt-0.5 leading-snug">
                          {slot.title}
                        </div>
                        <div className="flex items-center justify-between text-[10px] opacity-80 mt-1 gap-1">
                          {slot.location ? (
                            <span className="truncate">{slot.location}</span>
                          ) : (
                            <span />
                          )}
                          {selectedChildId === 'both' && owner && (
                            <span className="font-semibold shrink-0">{owner}</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Mobile (iPhone XS) Day Selector + Chronological Cards */}
      <div className="md:hidden no-print space-y-3">
        <div
          className={`grid ${gridColsClass} gap-1 bg-white p-1.5 rounded-2xl border border-slate-200 shadow-card`}
        >
          {visibleDays.map((dow) => {
            const active = activeMobileDay === dow;
            const isToday = dow === todayDow;
            return (
              <button
                key={dow}
                type="button"
                onClick={() => setMobileDay(dow)}
                className={`py-2 rounded-xl text-xs font-bold flex flex-col items-center gap-0.5 transition-colors ${
                  active
                    ? 'bg-slate-900 text-white'
                    : isToday
                      ? 'bg-indigo-50 text-indigo-700'
                      : 'text-slate-600'
                }`}
              >
                <span>{DAY_LABELS[dow]}</span>
                {isToday && (
                  <span
                    className={`w-1 h-1 rounded-full ${
                      active ? 'bg-white' : 'bg-indigo-500'
                    }`}
                  />
                )}
              </button>
            );
          })}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 shadow-card p-4 space-y-2.5">
          <h3 className="text-sm font-bold text-slate-800">
            {DAY_LABELS[activeMobileDay]}요일 시간표
          </h3>
          {(entriesByDay.get(activeMobileDay) || []).length === 0 ? (
            <p className="text-xs text-slate-400 py-8 text-center">
              등록된 시간표가 없습니다.
            </p>
          ) : (
            (entriesByDay.get(activeMobileDay) || []).map((entry) => {
              if (entry.kind === 'event') {
                const { ev } = entry;
                const meta = EVENT_CATEGORY_META[ev.category];
                const customColor = ev.color
                  ? ITEM_COLOR_THEMES[ev.color]
                  : undefined;
                const owner =
                  ev.scope === 'family' ? '가족' : childMap.get(ev.scope)?.name;
                return (
                  <div
                    key={`m_ev_${ev.id}_${activeMobileDay}`}
                    className={`flex items-center gap-3 p-3 rounded-xl border ${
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
                        <span className="text-sm font-bold text-slate-800 truncate">
                          {ev.title}
                        </span>
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-white/80 text-slate-700 shrink-0">
                          일정
                        </span>
                      </div>
                      <div className="flex items-center gap-3 text-xs text-slate-600 mt-1">
                        <span>
                          {ev.startTime}
                          {ev.endTime ? ` – ${ev.endTime}` : ''}
                        </span>
                        {selectedChildId === 'both' && owner && (
                          <span className="font-semibold">{owner}</span>
                        )}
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
                    key={`m_task_${task.id}`}
                    className={`flex items-center gap-3 p-3 rounded-xl border ${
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
                          className={`text-sm font-bold truncate ${
                            task.completed
                              ? 'line-through text-slate-400'
                              : 'text-slate-800'
                          }`}
                        >
                          {task.title}
                        </span>
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700 shrink-0">
                          할 일
                        </span>
                      </div>
                      <div className="flex items-center gap-3 text-xs text-slate-500 mt-1">
                        <span>시작 {task.timeHint}</span>
                        {selectedChildId === 'both' && owner && (
                          <span className="font-semibold text-slate-600">{owner}</span>
                        )}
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
                  className={`flex items-center gap-3 p-3 rounded-xl border ${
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
                      <span className="text-sm font-bold text-slate-800 truncate">
                        {slot.title}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 text-xs text-slate-500 mt-1">
                      <span>
                        {slot.startTime} – {slot.endTime}
                      </span>
                      {slot.location && (
                        <span className="inline-flex items-center gap-0.5">
                          <MapPin className="w-3 h-3" /> {slot.location}
                        </span>
                      )}
                      {selectedChildId === 'both' && owner && (
                        <span className="font-semibold text-slate-600">{owner}</span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
