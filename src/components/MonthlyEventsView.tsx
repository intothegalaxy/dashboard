import React, { useMemo, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, Clock } from 'lucide-react';
import {
  CalendarEvent,
  DashboardData,
  ITEM_COLOR_THEMES,
} from '../types/dashboard';
import {
  DAY_LABELS,
  formatKoreanDate,
  getMonthGrid,
  isDateInRange,
  parseDateKey,
} from '../utils/date';
import { getKoreanHoliday } from '../utils/koreanHolidays';

interface MonthlyEventsViewProps {
  data: DashboardData;
  todayKey: string;
  selectedChildId: string;
}

export const MonthlyEventsView: React.FC<MonthlyEventsViewProps> = ({
  data,
  todayKey,
  selectedChildId,
}) => {
  const initialDate = parseDateKey(todayKey);
  const [viewYear, setViewYear] = useState(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth()); // 0-indexed
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);

  const childMap = useMemo(
    () => new Map(data.children.map((c) => [c.id, c])),
    [data.children]
  );

  // Only show events for the selected child (or all children + family when 'all')
  const childEvents = useMemo(
    () =>
      data.events
        .filter(
          (ev) =>
            selectedChildId === 'all' ||
            ev.scope === 'family' ||
            ev.scope === selectedChildId
        )
        .sort((a, b) => a.date.localeCompare(b.date)),
    [data.events, selectedChildId]
  );

  const cells = useMemo(
    () => getMonthGrid(viewYear, viewMonth),
    [viewYear, viewMonth]
  );

  // Trim trailing 6th week if all 7 cells are outside the current month
  const visibleCells = useMemo(() => {
    if (cells.length === 42 && cells.slice(35).every((c) => !c.inCurrentMonth)) {
      return cells.slice(0, 35);
    }
    return cells;
  }, [cells]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const cell of visibleCells) {
      const matched = childEvents.filter((ev) =>
        isDateInRange(cell.dateKey, ev.date, ev.endDate)
      );
      if (matched.length > 0) {
        map.set(cell.dateKey, matched);
      }
    }
    return map;
  }, [visibleCells, childEvents]);

  const monthPrefix = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}`;
  const monthStartKey = `${monthPrefix}-01`;
  const monthEndKey = `${monthPrefix}-${String(
    new Date(viewYear, viewMonth + 1, 0).getDate()
  ).padStart(2, '0')}`;

  const eventsInCurrentMonth = useMemo(
    () =>
      childEvents.filter((ev) => {
        const end = ev.endDate && ev.endDate >= ev.date ? ev.endDate : ev.date;
        return end >= monthStartKey && ev.date <= monthEndKey;
      }),
    [childEvents, monthStartKey, monthEndKey]
  );

  const displayedEvents = useMemo(() => {
    if (!selectedDateKey) return eventsInCurrentMonth;
    return childEvents.filter((ev) =>
      isDateInRange(selectedDateKey, ev.date, ev.endDate)
    );
  }, [selectedDateKey, eventsInCurrentMonth, childEvents]);

  const moveMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
    setSelectedDateKey(null);
  };

  const goTodayMonth = () => {
    const t = parseDateKey(todayKey);
    setViewYear(t.getFullYear());
    setViewMonth(t.getMonth());
    setSelectedDateKey(null);
  };

  const selectedHoliday = selectedDateKey ? getKoreanHoliday(selectedDateKey) : null;

  return (
    <div className="space-y-4">
      {/* Month Navigation Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-card p-3 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => moveMonth(-1)}
          className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 shrink-0"
          aria-label="이전 달"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <div className="text-base font-extrabold text-slate-900 tabular-nums">
          {viewYear}년 {viewMonth + 1}월
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => moveMonth(1)}
            className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600"
            aria-label="다음 달"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={goTodayMonth}
            className="px-3 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800"
          >
            이번 달
          </button>
        </div>
      </div>

      {/* Monthly Calendar Grid (Events only, Korean public holidays only in red) */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-card p-2.5 sm:p-4">
        {/* Weekday header (neutral so ONLY Korean public holidays are red) */}
        <div className="grid grid-cols-7 gap-1 sm:gap-1.5 mb-1.5">
          {DAY_LABELS.map((label) => (
            <div
              key={label}
              className="text-center text-[11px] sm:text-xs font-bold text-slate-500 py-1"
            >
              {label}
            </div>
          ))}
        </div>

        {/* Date Cells */}
        <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
          {visibleCells.map((cell) => {
            const d = parseDateKey(cell.dateKey);
            const isToday = cell.dateKey === todayKey;
            const isSelected = selectedDateKey === cell.dateKey;
            const holidayName = getKoreanHoliday(cell.dateKey);
            const dayEvents = eventsByDate.get(cell.dateKey) || [];
            const primaryEvent = dayEvents[0];
            const highlightTheme = primaryEvent
              ? ITEM_COLOR_THEMES[primaryEvent.color || 'indigo']
              : null;

            return (
              <button
                key={cell.dateKey}
                type="button"
                onClick={() =>
                  setSelectedDateKey((prev) =>
                    prev === cell.dateKey ? null : cell.dateKey
                  )
                }
                className={`min-h-[64px] sm:min-h-[84px] p-1 sm:p-1.5 rounded-xl border text-left flex flex-col gap-0.5 transition-all overflow-hidden ${
                  highlightTheme
                    ? `${highlightTheme.card} ${
                        !cell.inCurrentMonth ? 'opacity-45' : ''
                      }`
                    : cell.inCurrentMonth
                      ? 'bg-white border-slate-100 hover:border-slate-200'
                      : 'bg-slate-50/50 border-slate-100/60 opacity-40'
                } ${
                  isSelected
                    ? 'ring-2 ring-slate-900'
                    : isToday
                      ? 'ring-2 ring-indigo-500'
                      : ''
                }`}
              >
                <div className="flex items-center justify-between gap-0.5 w-full">
                  <span
                    className={`text-xs sm:text-sm leading-none tabular-nums ${
                      holidayName
                        ? 'text-rose-600 font-extrabold'
                        : isToday
                          ? 'text-indigo-700 font-extrabold'
                          : 'text-slate-800 font-bold'
                    }`}
                  >
                    {d.getDate()}
                  </span>
                  {isToday && (
                    <span className="w-1.5 h-1.5 rounded-full bg-indigo-600 shrink-0" />
                  )}
                </div>

                {/* Korean public holiday name (red) */}
                {holidayName && (
                  <span className="text-[9px] sm:text-[10px] font-bold text-rose-600 leading-tight truncate w-full">
                    {holidayName}
                  </span>
                )}

                {/* Event chips */}
                {dayEvents.length > 0 && (
                  <div className="mt-auto space-y-0.5 w-full">
                    {dayEvents.slice(0, 2).map((ev) => {
                      const evTheme = ITEM_COLOR_THEMES[ev.color || 'indigo'];
                      return (
                        <div
                          key={ev.id}
                          className="flex items-center gap-1 text-[9px] sm:text-[11px] font-bold leading-tight truncate w-full"
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${evTheme.bar}`}
                          />
                          <span className="truncate">{ev.title}</span>
                        </div>
                      );
                    })}
                    {dayEvents.length > 2 && (
                      <div className="text-[9px] font-bold opacity-70 pl-2">
                        +{dayEvents.length - 2}
                      </div>
                    )}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Day / Monthly Event List */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-card p-4 space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 flex-wrap">
            <Calendar className="w-4 h-4 text-indigo-500 shrink-0" />
            <h3 className="text-sm font-bold text-slate-800">
              {selectedDateKey
                ? `${formatKoreanDate(selectedDateKey)} 이벤트`
                : `${viewMonth + 1}월 이벤트 (${eventsInCurrentMonth.length})`}
            </h3>
            {selectedHoliday && (
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-rose-50 text-rose-600 border border-rose-200">
                {selectedHoliday}
              </span>
            )}
          </div>

          {selectedDateKey && (
            <button
              type="button"
              onClick={() => setSelectedDateKey(null)}
              className="text-xs font-bold text-indigo-600 hover:underline"
            >
              {viewMonth + 1}월 전체 보기
            </button>
          )}
        </div>

        {displayedEvents.length === 0 ? (
          <p className="text-xs text-slate-400 py-5 text-center">
            {selectedDateKey
              ? '이 날에 등록된 이벤트가 없습니다.'
              : `${viewMonth + 1}월에 등록된 이벤트가 없습니다.`}
          </p>
        ) : (
          <div className="space-y-2">
            {displayedEvents.map((ev) => {
              const evTheme = ITEM_COLOR_THEMES[ev.color || 'indigo'];
              const owner =
                ev.scope === 'family'
                  ? '가족 공통'
                  : childMap.get(ev.scope)?.name || '';
              return (
                <div
                  key={ev.id}
                  className={`flex items-center gap-2.5 p-3 rounded-xl border ${evTheme.card}`}
                >
                  <div
                    className={`w-1.5 self-stretch rounded-full shrink-0 ${evTheme.bar}`}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold truncate">{ev.title}</span>
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-white/80 text-slate-700 shrink-0">
                        {formatKoreanDate(ev.date)}
                        {ev.endDate && ev.endDate > ev.date
                          ? ` ~ ${formatKoreanDate(ev.endDate)}`
                          : ''}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-xs opacity-80 mt-0.5 flex-wrap">
                      <span>{owner}</span>
                      {ev.startTime && (
                        <span className="inline-flex items-center gap-0.5">
                          <Clock className="w-3 h-3" />
                          {ev.startTime}
                          {ev.endTime ? `–${ev.endTime}` : ''}
                        </span>
                      )}
                      {ev.memo && <span className="truncate">· {ev.memo}</span>}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
