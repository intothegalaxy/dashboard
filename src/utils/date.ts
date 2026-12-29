export const DAY_LABELS = ['일', '월', '화', '수', '목', '금', '토'] as const;
export const WEEK_ORDER_MON_FIRST = [1, 2, 3, 4, 5, 6, 0] as const;

export function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addDays(dateKey: string, delta: number): string {
  const d = parseDateKey(dateKey);
  d.setDate(d.getDate() + delta);
  return toDateKey(d);
}

export function getDayOfWeek(dateKey: string): number {
  return parseDateKey(dateKey).getDay();
}

export function formatKoreanDate(dateKey: string): string {
  const d = parseDateKey(dateKey);
  const month = d.getMonth() + 1;
  const day = d.getDate();
  const dow = DAY_LABELS[d.getDay()];
  return `${month}월 ${day}일 (${dow})`;
}

export function formatKoreanFullDate(dateKey: string): string {
  const d = parseDateKey(dateKey);
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 (${DAY_LABELS[d.getDay()]})`;
}

export function formatClock(now: Date): string {
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

/** Returns 7 dateKeys (Mon..Sun) for the week containing `dateKey` */
export function getWeekDateKeys(dateKey: string): string[] {
  const d = parseDateKey(dateKey);
  const day = d.getDay();
  // Shift so Monday is index 0
  const diffToMon = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diffToMon);
  const result: string[] = [];
  for (let i = 0; i < 7; i++) {
    const cur = new Date(d.getFullYear(), d.getMonth(), d.getDate() + i);
    result.push(toDateKey(cur));
  }
  return result;
}

/** Returns 42 dateKeys (6 weeks, Sun..Sat) for calendar grid */
export function getMonthGrid(year: number, monthIndex: number): {
  dateKey: string;
  inCurrentMonth: boolean;
}[] {
  const firstOfMonth = new Date(year, monthIndex, 1);
  const startDow = firstOfMonth.getDay(); // 0=Sun
  const gridStart = new Date(year, monthIndex, 1 - startDow);
  const cells: { dateKey: string; inCurrentMonth: boolean }[] = [];
  for (let i = 0; i < 42; i++) {
    const cur = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
    cells.push({
      dateKey: toDateKey(cur),
      inCurrentMonth: cur.getMonth() === monthIndex,
    });
  }
  return cells;
}

export function isDateInRange(target: string, start: string, end?: string): boolean {
  const effectiveEnd = end && end >= start ? end : start;
  return target >= start && target <= effectiveEnd;
}

/** Checks whether a schedule with optional startDate/endDate is active on `dateKey`. */
export function isTimetableSlotActiveOnDate(
  slot: { startDate?: string; endDate?: string },
  dateKey: string
): boolean {
  if (slot.startDate && dateKey < slot.startDate) return false;
  if (slot.endDate && dateKey > slot.endDate) return false;
  return true;
}

/** Checks whether two optional [startDate, endDate] ranges overlap. */
export function doOptionalDateRangesOverlap(
  a: { startDate?: string; endDate?: string },
  b: { startDate?: string; endDate?: string }
): boolean {
  if (a.endDate && b.startDate && a.endDate < b.startDate) return false;
  if (b.endDate && a.startDate && b.endDate < a.startDate) return false;
  return true;
}

export function timeToMinutes(hhmm: string): number {
  const m = hhmm.match(/^(\d{1,2}):(\d{2})/);
  if (!m) return 24 * 60 + 1;
  return Number(m[1]) * 60 + Number(m[2]);
}

export function getSlotStatus(
  dateKey: string,
  todayKey: string,
  startTime: string,
  endTime: string,
  now: Date
): 'past' | 'current' | 'upcoming' {
  if (dateKey < todayKey) return 'past';
  if (dateKey > todayKey) return 'upcoming';
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const s = timeToMinutes(startTime);
  const e = timeToMinutes(endTime);
  if (nowMin >= s && nowMin < e) return 'current';
  if (nowMin >= e) return 'past';
  return 'upcoming';
}

export function createId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}
