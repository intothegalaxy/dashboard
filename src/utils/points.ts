import { DashboardData, RoutineTemplate, TodoTask } from '../types/dashboard';
import { addDays, getDayOfWeek } from './date';

export function routineAppliesToDate(
  routine: RoutineTemplate,
  childId: string,
  dateKey: string
): boolean {
  if (!routine.active) return false;
  if (routine.childId !== 'all' && routine.childId !== childId) return false;
  if (routine.daysOfWeek.length === 0) return true;
  const dow = getDayOfWeek(dateKey);
  return routine.daysOfWeek.includes(dow);
}

export function getRoutineCompletionKey(
  dateKey: string,
  childId: string,
  routineId: string
): string {
  return `${dateKey}::${childId}::${routineId}`;
}

export interface ChildPointsSummary {
  totalBalance: number;
  availableBalance: number; // totalBalance minus pending redemptions
  pendingRedeemPoints: number;
  todayEarned: number;
  totalEarnedFromTasks: number;
}

export function calculateChildPoints(
  data: DashboardData,
  childId: string,
  todayKey: string
): ChildPointsSummary {
  let routineEarned = 0;
  let todayEarned = 0;

  for (const comp of Object.values(data.routineCompletions)) {
    if (comp.childId === childId && comp.completed) {
      routineEarned += comp.pointsAwarded;
      if (comp.date === todayKey) {
        todayEarned += comp.pointsAwarded;
      }
    }
  }

  let taskEarned = 0;
  for (const task of data.tasks) {
    if (task.childId === childId && task.completed) {
      taskEarned += task.points;
      if (task.date === todayKey) {
        todayEarned += task.points;
      }
    }
  }

  let logDelta = 0;
  let pendingRedeemPoints = 0;
  for (const log of data.pointLogs) {
    if (log.childId !== childId) continue;
    if (log.type === 'redeem') {
      if (log.status === 'approved') {
        logDelta += log.delta; // negative
      } else if (log.status === 'pending') {
        pendingRedeemPoints += Math.abs(log.delta);
      }
    } else {
      logDelta += log.delta;
    }
  }

  const totalBalance = routineEarned + taskEarned + logDelta;
  const availableBalance = totalBalance - pendingRedeemPoints;

  return {
    totalBalance,
    availableBalance,
    pendingRedeemPoints,
    todayEarned,
    totalEarnedFromTasks: routineEarned + taskEarned,
  };
}

export function getDailyItemsForChild(
  data: DashboardData,
  childId: string,
  dateKey: string
): {
  routines: { template: RoutineTemplate; completed: boolean }[];
  tasks: TodoTask[];
  completedCount: number;
  totalCount: number;
} {
  const routines = data.routines
    .filter((r) => routineAppliesToDate(r, childId, dateKey))
    .sort((a, b) => (a.timeHint || '99:99').localeCompare(b.timeHint || '99:99'))
    .map((template) => {
      const key = getRoutineCompletionKey(dateKey, childId, template.id);
      const comp = data.routineCompletions[key];
      return { template, completed: Boolean(comp?.completed) };
    });

  const tasks = data.tasks
    .filter((t) => t.childId === childId && t.date === dateKey)
    .sort((a, b) => (a.timeHint || '99:99').localeCompare(b.timeHint || '99:99'));

  const completedCount =
    routines.filter((r) => r.completed).length + tasks.filter((t) => t.completed).length;
  const totalCount = routines.length + tasks.length;

  return { routines, tasks, completedCount, totalCount };
}

export function isDateCompletedForChild(
  data: DashboardData,
  childId: string,
  dateKey: string
): boolean {
  const daily = getDailyItemsForChild(data, childId, dateKey);
  return daily.totalCount > 0 && daily.completedCount === daily.totalCount;
}

/**
 * Counts consecutive completed days up to `todayKey`.
 * If today isn't finished yet, counts the active streak ending yesterday so
 * kids don't lose sight of their streak in the morning.
 * Skips days with 0 scheduled tasks.
 */
export function calculateChildStreak(
  data: DashboardData,
  childId: string,
  todayKey: string
): number {
  let streak = 0;
  const todayDaily = getDailyItemsForChild(data, childId, todayKey);
  const startOffset =
    todayDaily.totalCount > 0 && todayDaily.completedCount === todayDaily.totalCount
      ? 0
      : -1;

  for (let offset = startOffset; offset >= -60; offset--) {
    const dk = addDays(todayKey, offset);
    const daily = getDailyItemsForChild(data, childId, dk);
    if (daily.totalCount === 0) continue;
    if (daily.completedCount === daily.totalCount) {
      streak++;
    } else {
      break;
    }
  }
  return streak;
}
