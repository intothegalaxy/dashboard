import React from 'react';
import {
  CalendarDays,
  Check,
  Clock,
  Flame,
  Gift,
  MapPin,
  Repeat,
  Sparkles,
  Star,
  Sticker,
} from 'lucide-react';
import {
  CHILD_COLOR_THEMES,
  ChildProfile,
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
  calculateChildPoints,
  calculateChildStreak,
  getDailyItemsForChild,
  isDateCompletedForChild,
} from '../utils/points';
import { ChildAvatar } from './ChildAvatar';

interface TodayDashboardProps {
  data: DashboardData;
  todayKey: string;
  now: Date;
  selectedChildId: string | 'both';
  onToggleRoutine: (childId: string, dateKey: string, routine: RoutineTemplate) => void;
  onToggleTask: (taskId: string) => void;
  onOpenRewards: (childId: string) => void;
  onOpenCompletionSticker: (childId: string, dateKey: string) => void;
}

export const TodayDashboard: React.FC<TodayDashboardProps> = ({
  data,
  todayKey,
  now,
  selectedChildId,
  onToggleRoutine,
  onToggleTask,
  onOpenRewards,
  onOpenCompletionSticker,
}) => {
  const dow = getDayOfWeek(todayKey);
  const stickerMap = new Map(data.stickers.map((s) => [s.id, s]));

  if (selectedChildId === 'both') {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {data.children.map((child) => (
          <ChildCompactColumn
            key={child.id}
            child={child}
            data={data}
            todayKey={todayKey}
            dow={dow}
            now={now}
            stickerMap={stickerMap}
            onToggleRoutine={onToggleRoutine}
            onToggleTask={onToggleTask}
            onOpenRewards={onOpenRewards}
            onOpenCompletionSticker={onOpenCompletionSticker}
          />
        ))}
      </div>
    );
  }

  const child = data.children.find((c) => c.id === selectedChildId) || data.children[0];
  if (!child) return null;

  const theme = CHILD_COLOR_THEMES[child.color];
  const daily = getDailyItemsForChild(data, child.id, todayKey);
  const points = calculateChildPoints(data, child.id, todayKey);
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

  const activeRewards = data.rewards
    .filter((r) => r.active)
    .sort((a, b) => a.cost - b.cost);
  const nextReward =
    activeRewards.find((r) => r.cost > points.availableBalance) || activeRewards[0];

  return (
    <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
      {/* Left main column: Today's checklist (7 cols on tablet/desktop) */}
      <section className="md:col-span-7 flex flex-col gap-4">
        {/* Progress summary banner */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-card p-4">
          <div className="flex items-center justify-between gap-3 mb-3">
            <div className="flex items-center gap-2.5">
              <ChildAvatar child={child} size="lg" />
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-bold text-slate-900">
                    {child.name}의 오늘 할 일
                  </h2>
                  {child.grade && (
                    <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                      {child.grade}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  {daily.totalCount === 0
                    ? '등록된 할 일이 없습니다.'
                    : daily.completedCount === daily.totalCount
                      ? '오늘 할 일을 모두 완료했어요!'
                      : `${daily.totalCount}개 중 ${daily.completedCount}개 완료 (${progressPct}%)`}
                </p>
              </div>
            </div>
            <div className="text-right shrink-0">
              <div className={`text-sm font-bold ${theme.text}`}>
                오늘 +{points.todayEarned}P
              </div>
              <div className="text-xs text-slate-500">
                보유 {points.availableBalance}P
              </div>
            </div>
          </div>

          <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${theme.progress}`}
              style={{ width: `${progressPct}%` }}
            />
          </div>

          {/* Completion Reward Sticker Row */}
          {daily.totalCount > 0 && (
            <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
              {isAllCompleted ? (
                <>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold text-emerald-700">
                      🎉 오늘 할 일 100% 완료!
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {completionSticker
                        ? '월별 캘린더에 오늘의 완료 스티커가 붙었어요.'
                        : '완료 스티커를 골라 달력에 붙여보세요!'}
                    </p>
                  </div>
                  {completionSticker ? (
                    <button
                      type="button"
                      onClick={() => onOpenCompletionSticker(child.id, todayKey)}
                      className="flex items-center gap-2 px-2.5 py-1.5 rounded-2xl bg-amber-50 border border-amber-200 hover:border-amber-300 shrink-0"
                      title="눌러서 스티커 바꾸기"
                    >
                      <img
                        src={completionSticker.dataUrl}
                        alt={completionSticker.name}
                        className="w-14 h-14 object-contain"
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
                </>
              ) : (
                <p className="text-xs text-slate-400">
                  오늘 할 일을 모두 완료하면 달력에 붙일 스티커를 고를 수 있어요
                </p>
              )}
            </div>
          )}

          {/* Weekly (Mon–Sun) Sticker Board & Streak */}
          <div className="mt-3 pt-3 border-t border-slate-100 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-600">
                이번 주 스티커 도장판 (월–일)
              </span>
              {streak > 0 ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-orange-50 text-orange-700 border border-orange-200">
                  <Flame className="w-3.5 h-3.5 text-orange-500 fill-orange-400" />
                  {streak}일 연속 달성!
                </span>
              ) : (
                <span className="text-[11px] text-slate-400">
                  오늘 완료하면 연속 기록 시작!
                </span>
              )}
            </div>
            <div className="grid grid-cols-7 gap-1.5">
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
                    className={`rounded-xl border p-1.5 flex flex-col items-center justify-center gap-1 min-h-[64px] transition-colors ${
                      done
                        ? 'bg-amber-50/70 border-amber-200 hover:border-amber-300'
                        : isTodayCell
                          ? 'bg-indigo-50/40 border-indigo-200 border-dashed'
                          : 'bg-slate-50/60 border-slate-100'
                    }`}
                    title={done ? `${formatKoreanDate(dk)} 완료 스티커 변경` : formatKoreanDate(dk)}
                  >
                    <span
                      className={`text-[10px] font-bold ${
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
                        className="w-9 h-9 object-contain"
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
        </div>

        {/* Checklist card */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-card p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-slate-700 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-slate-400" />
              체크리스트
            </h3>
            <span className="text-xs text-slate-400">
              완료하면 포인트가 바로 적립돼요
            </span>
          </div>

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

      {/* Right column: Today's timetable, upcoming events, points goal (5 cols on tablet/desktop) */}
      <section className="md:col-span-5 flex flex-col gap-4">
        {/* Today's Timetable */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-card p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-slate-700 flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-slate-400" />
              오늘 시간표
            </h3>
            <span className="text-xs text-slate-400">{formatKoreanDate(todayKey)}</span>
          </div>

          {todayTimeline.length === 0 ? (
            <p className="text-xs text-slate-400 py-4 text-center">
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

        {/* Points & Next Reward */}
        <button
          type="button"
          onClick={() => onOpenRewards(child.id)}
          className="text-left bg-white rounded-2xl border border-slate-200 shadow-card p-4 hover:border-slate-300 transition-colors"
        >
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-bold text-slate-700 flex items-center gap-1.5">
              <Star className="w-4 h-4 text-amber-500 fill-amber-400" />
              포인트 & 보상 목표
            </h3>
            <span className={`text-base font-extrabold ${theme.text}`}>
              {points.availableBalance} P
            </span>
          </div>

          {nextReward ? (
            <div className="mt-2">
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="font-medium text-slate-700 flex items-center gap-1">
                  <Gift className="w-3.5 h-3.5 text-slate-400" />
                  {nextReward.emoji} {nextReward.title}
                </span>
                <span className="text-slate-500 font-semibold">
                  {Math.min(points.availableBalance, nextReward.cost)} / {nextReward.cost}P
                </span>
              </div>
              <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-amber-400 rounded-full transition-all"
                  style={{
                    width: `${Math.min(
                      100,
                      Math.max(0, Math.round((points.availableBalance / nextReward.cost) * 100))
                    )}%`,
                  }}
                />
              </div>
              <p className="text-[11px] text-slate-400 mt-1.5">
                {points.availableBalance >= nextReward.cost
                  ? '보상을 신청할 수 있어요! 눌러서 확인하기 →'
                  : `목표까지 ${nextReward.cost - points.availableBalance}P 남았어요`}
              </p>
            </div>
          ) : (
            <p className="text-xs text-slate-400">등록된 보상이 없습니다.</p>
          )}
        </button>

        {/* Upcoming Events (Next 7 days) */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-card p-4">
          <h3 className="text-sm font-bold text-slate-700 flex items-center gap-1.5 mb-3">
            <CalendarDays className="w-4 h-4 text-slate-400" />
            다가오는 일정 (7일 이내)
          </h3>

          {upcomingEvents.length === 0 ? (
            <p className="text-xs text-slate-400 py-3 text-center">
              예정된 특별 일정이 없습니다.
            </p>
          ) : (
            <div className="space-y-2">
              {upcomingEvents.slice(0, 5).map((ev) => {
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
          )}
        </div>
      </section>
    </div>
  );
};

interface ChildCompactColumnProps {
  child: ChildProfile;
  data: DashboardData;
  todayKey: string;
  dow: number;
  now: Date;
  stickerMap: Map<string, DashboardData['stickers'][number]>;
  onToggleRoutine: (childId: string, dateKey: string, routine: RoutineTemplate) => void;
  onToggleTask: (taskId: string) => void;
  onOpenRewards: (childId: string) => void;
  onOpenCompletionSticker: (childId: string, dateKey: string) => void;
}

const ChildCompactColumn: React.FC<ChildCompactColumnProps> = ({
  child,
  data,
  todayKey,
  dow,
  now,
  stickerMap,
  onToggleRoutine,
  onToggleTask,
  onOpenRewards,
  onOpenCompletionSticker,
}) => {
  const theme = CHILD_COLOR_THEMES[child.color];
  const daily = getDailyItemsForChild(data, child.id, todayKey);
  const points = calculateChildPoints(data, child.id, todayKey);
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

  const compactTimeline = [
    ...todaySlots.map((slot) => ({
      kind: 'slot' as const,
      sortMin: timeToMinutes(slot.startTime),
      slot,
    })),
    ...daily.tasks
      .filter((t) => Boolean(t.timeHint?.trim()))
      .map((task) => ({
        kind: 'task' as const,
        sortMin: timeToMinutes(task.timeHint || ''),
        task,
      })),
    ...data.events
      .filter(
        (ev) =>
          isDateInRange(todayKey, ev.date, ev.endDate) &&
          (ev.scope === 'family' || ev.scope === child.id) &&
          Boolean(ev.startTime?.trim())
      )
      .map((ev) => ({
        kind: 'event' as const,
        sortMin: timeToMinutes(ev.startTime || ''),
        ev,
      })),
  ].sort((a, b) => a.sortMin - b.sortMin);

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-card p-4 flex flex-col gap-3">
      {/* Child Header */}
      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
        <div className="flex items-center gap-2">
          <ChildAvatar child={child} size="md" />
          <div>
            <h2 className="text-base font-bold text-slate-900 leading-tight">
              {child.name}
            </h2>
            <span className="text-[11px] text-slate-500">
              {daily.completedCount}/{daily.totalCount} 완료 ({progressPct}%)
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onOpenRewards(child.id)}
          className={`px-2.5 py-1 rounded-xl text-xs font-bold border ${theme.badge}`}
        >
          ★ {points.availableBalance}P
        </button>
      </div>

      {/* Progress Bar */}
      <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all ${theme.progress}`}
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* Compact Weekly Sticker Strip & Streak */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-bold text-slate-500">이번 주 스티커</span>
          {streak > 0 && (
            <span className="inline-flex items-center gap-0.5 font-bold text-orange-600">
              <Flame className="w-3 h-3 text-orange-500 fill-orange-400" />
              {streak}일 연속
            </span>
          )}
        </div>
        <div className="grid grid-cols-7 gap-1">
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
                className={`rounded-lg border py-1 flex flex-col items-center justify-center gap-0.5 min-h-[48px] ${
                  done
                    ? 'bg-amber-50/70 border-amber-200'
                    : isTodayCell
                      ? 'bg-indigo-50/40 border-indigo-200 border-dashed'
                      : 'bg-slate-50 border-slate-100'
                }`}
              >
                <span className="text-[9px] font-bold text-slate-500">
                  {DAY_LABELS[dayDow]}
                </span>
                {st ? (
                  <img
                    src={st.dataUrl}
                    alt={st.name}
                    className="w-7 h-7 object-contain"
                  />
                ) : done ? (
                  <span className="w-5 h-5 rounded-full bg-emerald-500 text-white flex items-center justify-center">
                    <Check className="w-3 h-3 stroke-[3]" />
                  </span>
                ) : (
                  <span className="w-5 h-5 rounded-full border border-dashed border-slate-200" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Completion Sticker Banner */}
      {isAllCompleted && (
        <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-amber-50 border border-amber-200">
          <div className="text-xs font-bold text-amber-900">
            🎉 오늘 할 일 모두 완료!
          </div>
          {completionSticker ? (
            <button
              type="button"
              onClick={() => onOpenCompletionSticker(child.id, todayKey)}
              className="flex items-center gap-1.5 px-2 py-1 rounded-xl bg-white border border-amber-200 shrink-0"
              title="완료 스티커 변경"
            >
              <img
                src={completionSticker.dataUrl}
                alt={completionSticker.name}
                className="w-11 h-11 object-contain"
              />
              <span className="text-[11px] font-bold text-amber-800">변경</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onOpenCompletionSticker(child.id, todayKey)}
              className="px-2.5 py-1.5 rounded-xl bg-amber-500 text-white text-xs font-bold inline-flex items-center gap-1 shrink-0"
            >
              <Sticker className="w-3.5 h-3.5" /> 스티커 고르기
            </button>
          )}
        </div>
      )}

      {/* Checklist */}
      <div className="space-y-1.5">
        <div className="text-xs font-bold text-slate-500">오늘 할 일</div>
        {daily.totalCount === 0 && (
          <p className="text-xs text-slate-400 py-2">등록된 할 일이 없습니다.</p>
        )}
        {daily.routines.map(({ template, completed }) => {
          const customColor = template.color
            ? ITEM_COLOR_THEMES[template.color]
            : undefined;
          return (
            <button
              key={template.id}
              type="button"
              onClick={() => onToggleRoutine(child.id, todayKey, template)}
              className={`w-full text-left flex items-center gap-2 px-2.5 py-2 rounded-xl border text-sm transition-colors ${
                completed
                  ? customColor
                    ? `${customColor.card} opacity-60 text-slate-400`
                    : 'bg-slate-50 border-slate-100 text-slate-400'
                  : customColor
                    ? customColor.card
                    : 'bg-white border-slate-200 hover:border-slate-300 text-slate-800'
              }`}
            >
              <span
                className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 border ${
                  completed
                    ? `${theme.bg} border-transparent text-white`
                    : 'border-slate-300 bg-white'
                }`}
              >
                {completed && <Check className="w-3.5 h-3.5 stroke-[3]" />}
              </span>
              <span className={`flex-1 truncate ${completed ? 'line-through' : 'font-medium'}`}>
                {template.title}
              </span>
              <span className="text-[11px] font-semibold text-slate-500 shrink-0">
                +{template.points}P
              </span>
            </button>
          );
        })}
        {daily.tasks.map((task) => {
          const customColor = task.color ? ITEM_COLOR_THEMES[task.color] : undefined;
          return (
            <button
              key={task.id}
              type="button"
              onClick={() => onToggleTask(task.id)}
              className={`w-full text-left flex items-center gap-2 px-2.5 py-2 rounded-xl border text-sm transition-colors ${
                task.completed
                  ? customColor
                    ? `${customColor.card} opacity-60 text-slate-400`
                    : 'bg-slate-50 border-slate-100 text-slate-400'
                  : customColor
                    ? customColor.card
                    : 'bg-white border-slate-200 hover:border-slate-300 text-slate-800'
              }`}
            >
              <span
                className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 border ${
                  task.completed
                    ? `${theme.bg} border-transparent text-white`
                    : 'border-slate-300 bg-white'
                }`}
              >
                {task.completed && <Check className="w-3.5 h-3.5 stroke-[3]" />}
              </span>
              <span className={`flex-1 truncate ${task.completed ? 'line-through' : 'font-medium'}`}>
                {task.title}
              </span>
              <span className="text-[11px] font-semibold text-indigo-600 shrink-0">
                +{task.points}P
              </span>
            </button>
          );
        })}
      </div>

      {/* Today's Timetable Compact */}
      <div className="pt-2 border-t border-slate-100 space-y-1.5">
        <div className="text-xs font-bold text-slate-500">오늘 시간표</div>
        {compactTimeline.length === 0 ? (
          <p className="text-xs text-slate-400">시간표 없음</p>
        ) : (
          compactTimeline.map((entry) => {
            if (entry.kind === 'event') {
              const { ev } = entry;
              const meta = EVENT_CATEGORY_META[ev.category];
              const customColor = ev.color ? ITEM_COLOR_THEMES[ev.color] : undefined;
              return (
                <div
                  key={`ce_${ev.id}`}
                  className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-xs ${
                    customColor ? customColor.card : meta.chip
                  }`}
                >
                  <span className="truncate flex-1">
                    {ev.startTime} {ev.title}
                  </span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/80 text-slate-700 shrink-0">
                    일정
                  </span>
                </div>
              );
            }
            if (entry.kind === 'task') {
              const { task } = entry;
              const customColor = task.color ? ITEM_COLOR_THEMES[task.color] : undefined;
              return (
                <div
                  key={`ct_${task.id}`}
                  className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-xs ${
                    task.completed
                      ? `${customColor ? customColor.card : 'bg-slate-50 border-slate-100'} opacity-55 line-through text-slate-500`
                      : customColor
                        ? customColor.card
                        : 'bg-indigo-50/50 border-indigo-200 text-slate-800'
                  }`}
                >
                  <span className="truncate flex-1">
                    {task.timeHint} {task.title}
                  </span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-700 shrink-0">
                    할 일
                  </span>
                </div>
              );
            }
            const { slot } = entry;
            const meta = TIMETABLE_CATEGORY_META[slot.category];
            const customColor = slot.color ? ITEM_COLOR_THEMES[slot.color] : undefined;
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
                className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-xs ${
                  status === 'current'
                    ? `${customColor ? customColor.card : meta.card} font-bold`
                    : status === 'past'
                      ? `${customColor ? customColor.card : 'bg-slate-50 border-slate-100'} opacity-55 text-slate-500`
                      : customColor
                        ? customColor.card
                        : 'bg-white border-slate-200 text-slate-700'
                }`}
              >
                <span className="truncate flex-1">
                  {slot.startTime} {slot.title}
                </span>
                {status === 'current' && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-500 text-white shrink-0">
                    진행중
                  </span>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
