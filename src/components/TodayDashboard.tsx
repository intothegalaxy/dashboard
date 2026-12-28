import React from 'react';
import {
  CalendarDays,
  Check,
  Clock,
  Flame,
  MapPin,
  Repeat,
  Sparkles,
  Sticker,
} from 'lucide-react';
import {
  CHILD_COLOR_THEMES,
  DashboardData,
  EVENT_CATEGORY_META,
  ITEM_COLOR_THEMES,
  RoutineTemplate,
  TASK_CATEGORY_META,
  TIMETABLE_CATEGORY_META,
} from '../types/dashboard';
import {
  DAY_LABELS,
  addDays,
  formatKoreanDate,
  getDayOfWeek,
  getSlotStatus,
  getWeekDateKeys,
  isDateInRange,
  timeToMinutes,
} from '../utils/date';
import {
  calculateChildStreak,
  getDailyItemsForChild,
  isDateCompletedForChild,
} from '../utils/points';
import { ChildAvatar } from './ChildAvatar';

interface TodayDashboardProps {
  data: DashboardData;
  todayKey: string;
  now: Date;
  selectedChildId: string;
  onToggleRoutine: (childId: string, dateKey: string, routine: RoutineTemplate) => void;
  onToggleTask: (taskId: string) => void;
  onOpenCompletionSticker: (childId: string, dateKey: string) => void;
}

export const TodayDashboard: React.FC<TodayDashboardProps> = ({
  data,
  todayKey,
  now,
  selectedChildId,
  onToggleRoutine,
  onToggleTask,
  onOpenCompletionSticker,
}) => {
  const dow = getDayOfWeek(todayKey);
  const stickerMap = new Map(data.stickers.map((s) => [s.id, s]));

  const child = data.children.find((c) => c.id === selectedChildId) || data.children[0];
  if (!child) return null;

  const theme = CHILD_COLOR_THEMES[child.color];
  const daily = getDailyItemsForChild(data, child.id, todayKey);
  const progressPct =
    daily.totalCount > 0 ? Math.round((daily.completedCount / daily.totalCount) * 100) : 0;
  const isAllCompleted =
    daily.totalCount > 0 && daily.completedCount === daily.totalCount;
  const placedToday = data.placedStickers.find(
    (p) => p.childId === child.id && p.date === todayKey
  );
  const completionSticker =
    isAllCompleted && placedToday ? stickerMap.get(placedToday.stickerId) : undefined;
  const streak = calculateChildStreak(data, child.id, todayKey);
  const weekDateKeys = getWeekDateKeys(todayKey);

  const todaySlots = data.timetable
    .filter(
      (s) => s.dayOfWeek === dow && (s.childId === 'all' || s.childId === child.id)
    )
    .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));

  const todayTimedTasks = daily.tasks.filter((t) => Boolean(t.timeHint?.trim()));
  const todayTimedEvents = data.events.filter(
    (ev) =>
      isDateInRange(todayKey, ev.date, ev.endDate) &&
      (ev.scope === 'family' || ev.scope === child.id) &&
      Boolean(ev.startTime?.trim())
  );
  const todayTimeline = [
    ...todaySlots.map((slot) => ({
      kind: 'slot' as const,
      sortMin: timeToMinutes(slot.startTime),
      slot,
    })),
    ...todayTimedTasks.map((task) => ({
      kind: 'task' as const,
      sortMin: timeToMinutes(task.timeHint || ''),
      task,
    })),
    ...todayTimedEvents.map((ev) => ({
      kind: 'event' as const,
      sortMin: timeToMinutes(ev.startTime || ''),
      ev,
    })),
  ].sort((a, b) => a.sortMin - b.sortMin);

  const nextWeekKey = addDays(todayKey, 7);
  const upcomingEvents = data.events
    .filter((ev) => {
      if (ev.scope !== 'family' && ev.scope !== child.id) return false;
      const effectiveEnd = ev.endDate && ev.endDate >= ev.date ? ev.endDate : ev.date;
      return effectiveEnd >= todayKey && ev.date <= nextWeekKey;
    })
    .sort((a, b) => a.date.localeCompare(b.date));

  return (
    <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
      {/* 1. FIRST (Top on mobile, Top-Left on tablet/desktop): Today's Timetable */}
      <section className="md:col-span-5 flex flex-col gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-card p-4">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <ChildAvatar child={child} size="md" />
              <div>
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-indigo-500" />
                  {child.name}의 오늘 시간표
                </h2>
                <p className="text-[11px] text-slate-400">{formatKoreanDate(todayKey)}</p>
              </div>
            </div>
            {child.grade && (
              <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 shrink-0">
                {child.grade}
              </span>
            )}
          </div>

          {todayTimeline.length === 0 ? (
            <p className="text-xs text-slate-400 py-5 text-center">
              오늘 등록된 시간표가 없습니다.
            </p>
          ) : (
            <div className="space-y-2">
              {todayTimeline.map((entry) => {
                if (entry.kind === 'event') {
                  const { ev } = entry;
                  const meta = EVENT_CATEGORY_META[ev.category];
                  const customColor = ev.color ? ITEM_COLOR_THEMES[ev.color] : undefined;
                  return (
                    <div
                      key={`tt_ev_${ev.id}`}
                      className={`flex items-center gap-2.5 p-2.5 rounded-xl border ${
                        customColor ? customColor.card : meta.chip
                      }`}
                    >
                      <div
                        className={`w-1.5 self-stretch rounded-full shrink-0 ${
                          customColor ? customColor.bar : meta.dot
                        }`}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-slate-800 truncate">
                            {ev.title}
                          </span>
                          <span className="text-[11px] font-medium px-1.5 py-0.5 rounded bg-white/80 text-slate-700 shrink-0">
                            일정
                          </span>
                        </div>
                        <div className="text-xs text-slate-600 mt-0.5">
                          {ev.startTime}
                          {ev.endTime ? ` – ${ev.endTime}` : ''}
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
                  return (
                    <button
                      key={`tt_task_${task.id}`}
                      type="button"
                      onClick={() => onToggleTask(task.id)}
                      className={`w-full text-left flex items-center gap-2.5 p-2.5 rounded-xl border transition-opacity ${
                        task.completed
                          ? `${customColor ? customColor.card : 'bg-slate-50 border-slate-100'} opacity-60`
                          : customColor
                            ? customColor.card
                            : 'bg-indigo-50/40 border-indigo-200'
                      }`}
                    >
                      <div
                        className={`w-1.5 self-stretch rounded-full shrink-0 ${
                          customColor ? customColor.bar : 'bg-indigo-500'
                        }`}
                      />
                      <div className="min-w-0 flex-1">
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
                            {task.completed ? '완료' : '할 일'}
                          </span>
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          시작 {task.timeHint} · +{task.points}P
                        </div>
                      </div>
                    </button>
                  );
                }

                const { slot } = entry;
                const meta = TIMETABLE_CATEGORY_META[slot.category];
                const customColor = slot.color
                  ? ITEM_COLOR_THEMES[slot.color]
                  : undefined;
                const status = getSlotStatus(
                  todayKey,
                  todayKey,
                  slot.startTime,
                  slot.endTime,
                  now
                );
                return (
                  <div
                    key={slot.id}
                    className={`flex items-center gap-2.5 p-2.5 rounded-xl border transition-opacity ${
                      status === 'current'
                        ? `${customColor ? customColor.card : meta.card} ring-2 ${theme.ring}`
                        : status === 'past'
                          ? `${customColor ? customColor.card : 'bg-slate-50 border-slate-100'} opacity-55`
                          : customColor
                            ? customColor.card
                            : 'bg-white border-slate-200'
                    }`}
                  >
                    <div
                      className={`w-1.5 self-stretch rounded-full shrink-0 ${
                        customColor ? customColor.bar : meta.bar
                      }`}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-800 truncate">
                          {slot.title}
                        </span>
                        {status === 'current' ? (
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-rose-500 text-white shrink-0">
                            진행 중
                          </span>
                        ) : (
                          <span
                            className={`text-[11px] font-medium px-1.5 py-0.5 rounded shrink-0 ${meta.badge}`}
                          >
                            {meta.label}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-3 text-xs text-slate-500 mt-0.5">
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
              })}
            </div>
          )}
        </div>
      </section>

      {/* 2. SECOND (Below Timetable on mobile, Top-Right on tablet/desktop): Checklist */}
      <section className="md:col-span-7 flex flex-col gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-card p-4">
          <div className="flex items-center justify-between gap-3 mb-3">
            <div>
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-indigo-500" />
                오늘 할 일 체크리스트
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {daily.totalCount === 0
                  ? '등록된 할 일이 없습니다.'
                  : daily.completedCount === daily.totalCount
                    ? '오늘 할 일을 모두 완료했어요!'
                    : `${daily.totalCount}개 중 ${daily.completedCount}개 완료 (${progressPct}%)`}
              </p>
            </div>
            <div className="text-right shrink-0">
              <div className={`text-base font-extrabold ${theme.text}`}>
                {progressPct}%
              </div>
              <div className="text-[11px] text-slate-400">
                {daily.completedCount}/{daily.totalCount} 완료
              </div>
            </div>
          </div>

          <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden mb-3">
            <div
              className={`h-full rounded-full transition-all duration-300 ${theme.progress}`}
              style={{ width: `${progressPct}%` }}
            />
          </div>

          {/* 100% Completion Sticker Action Banner */}
          {isAllCompleted && (
            <div className="mb-3 p-3 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-emerald-700">
                  🎉 오늘 할 일 100% 완료!
                </div>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  {completionSticker
                    ? '주간 시간표와 아래 도장판에 완료 스티커가 붙었어요.'
                    : '완료 스티커를 골라 도장판에 붙여보세요!'}
                </p>
              </div>
              {completionSticker ? (
                <button
                  type="button"
                  onClick={() => onOpenCompletionSticker(child.id, todayKey)}
                  className="flex items-center gap-2 px-2.5 py-1.5 rounded-2xl bg-white border border-amber-200 hover:border-amber-300 shrink-0"
                  title="눌러서 스티커 바꾸기"
                >
                  <img
                    src={completionSticker.dataUrl}
                    alt={completionSticker.name}
                    className="w-12 h-12 object-contain"
                  />
                  <span className="text-[11px] font-bold text-amber-800">변경</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onOpenCompletionSticker(child.id, todayKey)}
                  className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm shrink-0"
                >
                  <Sticker className="w-4 h-4" />
                  완료 스티커 고르기
                </button>
              )}
            </div>
          )}

          {daily.totalCount === 0 ? (
            <div className="py-10 text-center text-sm text-slate-400">
              오늘 예정된 할 일이 없습니다. 부모 모드에서 추가할 수 있어요.
            </div>
          ) : (
            <div className="space-y-2">
              {daily.routines.map(({ template, completed }) => {
                const cat = TASK_CATEGORY_META[template.category];
                const customColor = template.color
                  ? ITEM_COLOR_THEMES[template.color]
                  : undefined;
                return (
                  <button
                    key={template.id}
                    type="button"
                    onClick={() => onToggleRoutine(child.id, todayKey, template)}
                    className={`w-full text-left flex items-center gap-3 p-3 rounded-xl border transition-colors ${
                      completed
                        ? customColor
                          ? `${customColor.card} opacity-60`
                          : 'bg-slate-50/80 border-slate-200/80'
                        : customColor
                          ? `${customColor.card} hover:brightness-[0.98]`
                          : 'bg-white border-slate-200 hover:border-slate-300 active:bg-slate-50'
                    }`}
                  >
                    <span
                      className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 border transition-colors ${
                        completed
                          ? `${theme.bg} border-transparent text-white`
                          : 'border-slate-300 bg-white'
                      }`}
                    >
                      {completed && <Check className="w-4 h-4 stroke-[3]" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div
                        className={`text-[15px] font-medium leading-snug ${
                          completed ? 'line-through text-slate-400' : 'text-slate-800'
                        }`}
                      >
                        {template.title}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 mt-1">
                        <span
                          className={`text-[11px] font-medium px-1.5 py-0.5 rounded border ${cat.badge}`}
                        >
                          {cat.label}
                        </span>
                        <span className="text-[11px] text-slate-500 inline-flex items-center gap-0.5">
                          <Repeat className="w-3 h-3" /> 루틴
                        </span>
                        {template.timeHint && (
                          <span className="text-[11px] text-slate-500 inline-flex items-center gap-0.5">
                            <Clock className="w-3 h-3" /> {template.timeHint}
                          </span>
                        )}
                      </div>
                    </div>
                    <span
                      className={`text-xs font-bold px-2 py-1 rounded-lg shrink-0 ${
                        completed
                          ? 'bg-white/70 text-slate-400'
                          : customColor
                            ? 'bg-white/80 text-slate-700'
                            : `${theme.bgSoft} ${theme.text}`
                      }`}
                    >
                      +{template.points}P
                    </span>
                  </button>
                );
              })}

              {daily.tasks.map((task) => {
                const cat = TASK_CATEGORY_META[task.category];
                const customColor = task.color ? ITEM_COLOR_THEMES[task.color] : undefined;
                return (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => onToggleTask(task.id)}
                    className={`w-full text-left flex items-center gap-3 p-3 rounded-xl border transition-colors ${
                      task.completed
                        ? customColor
                          ? `${customColor.card} opacity-60`
                          : 'bg-slate-50/80 border-slate-200/80'
                        : customColor
                          ? `${customColor.card} hover:brightness-[0.98]`
                          : 'bg-white border-slate-200 hover:border-slate-300 active:bg-slate-50'
                    }`}
                  >
                    <span
                      className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 border transition-colors ${
                        task.completed
                          ? `${theme.bg} border-transparent text-white`
                          : 'border-slate-300 bg-white'
                      }`}
                    >
                      {task.completed && <Check className="w-4 h-4 stroke-[3]" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div
                        className={`text-[15px] font-medium leading-snug ${
                          task.completed
                            ? 'line-through text-slate-400'
                            : 'text-slate-800'
                        }`}
                      >
                        {task.title}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 mt-1">
                        <span
                          className={`text-[11px] font-medium px-1.5 py-0.5 rounded border ${cat.badge}`}
                        >
                          {cat.label}
                        </span>
                        <span className="text-[11px] font-medium text-indigo-600 bg-white/80 px-1.5 py-0.5 rounded">
                          오늘 할 일
                        </span>
                        {task.timeHint && (
                          <span className="text-[11px] text-slate-500 inline-flex items-center gap-0.5">
                            <Clock className="w-3 h-3" /> {task.timeHint}
                          </span>
                        )}
                      </div>
                    </div>
                    <span
                      className={`text-xs font-bold px-2 py-1 rounded-lg shrink-0 ${
                        task.completed
                          ? 'bg-white/70 text-slate-400'
                          : customColor
                            ? 'bg-white/80 text-slate-700'
                            : `${theme.bgSoft} ${theme.text}`
                      }`}
                    >
                      +{task.points}P
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* 3. THIRD (Optional): Upcoming Events (Next 7 days) */}
      {upcomingEvents.length > 0 && (
        <section className="md:col-span-12">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-card p-4">
            <h3 className="text-sm font-bold text-slate-700 flex items-center gap-1.5 mb-3">
              <CalendarDays className="w-4 h-4 text-slate-400" />
              다가오는 일정 (7일 이내)
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {upcomingEvents.slice(0, 6).map((ev) => {
                const meta = EVENT_CATEGORY_META[ev.category];
                const customColor = ev.color ? ITEM_COLOR_THEMES[ev.color] : undefined;
                const isToday = isDateInRange(todayKey, ev.date, ev.endDate);
                return (
                  <div
                    key={ev.id}
                    className={`flex items-center gap-2.5 p-2.5 rounded-xl border ${
                      customColor
                        ? customColor.card
                        : 'bg-slate-50/70 border-slate-100'
                    }`}
                  >
                    <span
                      className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                        customColor ? customColor.bar : meta.dot
                      }`}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-800 truncate">
                          {ev.title}
                        </span>
                        <span
                          className={`text-[11px] font-semibold px-1.5 py-0.5 rounded shrink-0 ${
                            isToday
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-white/80 text-slate-600'
                          }`}
                        >
                          {isToday ? '오늘' : formatKoreanDate(ev.date)}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5">
                        <span>{ev.scope === 'family' ? '가족 공통' : child.name}</span>
                        {ev.startTime && (
                          <span>
                            · {ev.startTime}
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
          </div>
        </section>
      )}

      {/* 4. BOTTOM (Always at the very bottom): Weekly Sticker Board & Streak */}
      <section className="md:col-span-12">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-card p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-sm font-bold text-slate-700">
              이번 주 스티커 도장판 (월–일)
            </span>
            {streak > 0 ? (
              <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-0.5 rounded-full bg-orange-50 text-orange-700 border border-orange-200">
                <Flame className="w-3.5 h-3.5 text-orange-500 fill-orange-400" />
                {streak}일 연속 달성!
              </span>
            ) : (
              <span className="text-xs text-slate-400">
                오늘 할 일을 모두 완료하면 스티커를 붙일 수 있어요
              </span>
            )}
          </div>
          <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
            {weekDateKeys.map((dk) => {
              const dayDow = getDayOfWeek(dk);
              const isTodayCell = dk === todayKey;
              const done = isDateCompletedForChild(data, child.id, dk);
              const placed = data.placedStickers.find(
                (p) => p.childId === child.id && p.date === dk
              );
              const st = done && placed ? stickerMap.get(placed.stickerId) : undefined;
              return (
                <button
                  key={dk}
                  type="button"
                  disabled={!done}
                  onClick={() => done && onOpenCompletionSticker(child.id, dk)}
                  className={`rounded-xl border p-1.5 flex flex-col items-center justify-center gap-1 min-h-[68px] transition-colors ${
                    done
                      ? 'bg-amber-50/70 border-amber-200 hover:border-amber-300'
                      : isTodayCell
                        ? 'bg-indigo-50/40 border-indigo-200 border-dashed'
                        : 'bg-slate-50/60 border-slate-100'
                  }`}
                  title={
                    done
                      ? `${formatKoreanDate(dk)} 완료 스티커 변경`
                      : formatKoreanDate(dk)
                  }
                >
                  <span
                    className={`text-[11px] font-bold ${
                      isTodayCell
                        ? 'text-indigo-600'
                        : dayDow === 0
                          ? 'text-rose-500'
                          : dayDow === 6
                            ? 'text-sky-600'
                            : 'text-slate-500'
                    }`}
                  >
                    {DAY_LABELS[dayDow]}
                  </span>
                  {st ? (
                    <img
                      src={st.dataUrl}
                      alt={st.name}
                      className="w-10 h-10 object-contain"
                    />
                  ) : done ? (
                    <span className="w-7 h-7 rounded-full bg-emerald-500 text-white flex items-center justify-center">
                      <Check className="w-4 h-4 stroke-[3]" />
                    </span>
                  ) : (
                    <span className="w-7 h-7 rounded-full border border-dashed border-slate-200" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
};
