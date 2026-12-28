export type ChildColorKey = 'indigo' | 'emerald' | 'amber' | 'rose' | 'sky' | 'violet';

export interface ChildProfile {
  id: string;
  name: string;
  emoji: string;
  color: ChildColorKey;
  grade?: string;
}

export type TaskCategory =
  | 'study'
  | 'reading'
  | 'habit'
  | 'chore'
  | 'academy'
  | 'exercise'
  | 'etc';

export interface RoutineTemplate {
  id: string;
  childId: string; // childId or 'all'
  title: string;
  category: TaskCategory;
  points: number;
  /** 0=일, 1=월, 2=화, 3=수, 4=목, 5=금, 6=토. 빈 배열이면 매일 반복 */
  daysOfWeek: number[];
  timeHint?: string;
  stickerId?: string;
  active: boolean;
  updatedAt: string;
}

export interface RoutineCompletion {
  key: string; // `${date}::${childId}::${routineId}`
  date: string; // YYYY-MM-DD
  childId: string;
  routineId: string;
  completed: boolean;
  pointsAwarded: number;
  completedAt?: string;
  updatedAt: string;
}

export interface TodoTask {
  id: string;
  childId: string;
  date: string; // YYYY-MM-DD
  title: string;
  category: TaskCategory;
  points: number;
  timeHint?: string;
  stickerId?: string;
  completed: boolean;
  completedAt?: string;
  updatedAt: string;
}

export type TimetableCategory =
  | 'school'
  | 'academy'
  | 'study'
  | 'exercise'
  | 'routine'
  | 'etc';

export interface TimetableSlot {
  id: string;
  childId: string; // childId or 'all'
  dayOfWeek: number; // 0=일..6=토
  startTime: string; // "HH:mm"
  endTime: string; // "HH:mm"
  title: string;
  location?: string;
  category: TimetableCategory;
  note?: string;
  stickerId?: string;
  updatedAt: string;
}

export type EventCategory = 'school' | 'academy' | 'exam' | 'family' | 'holiday' | 'etc';

export interface CalendarEvent {
  id: string;
  scope: 'family' | string; // 'family' or childId
  title: string;
  date: string; // YYYY-MM-DD
  endDate?: string; // YYYY-MM-DD
  startTime?: string; // optional "HH:mm"
  endTime?: string;
  category: EventCategory;
  memo?: string;
  stickerId?: string;
  updatedAt: string;
}

export interface RewardItem {
  id: string;
  title: string;
  description?: string;
  cost: number;
  emoji: string;
  active: boolean;
  updatedAt: string;
}

export interface PointLog {
  id: string;
  childId: string;
  delta: number; // + for bonus, - for deduct/redeem
  reason: string;
  type: 'bonus' | 'deduct' | 'redeem';
  status?: 'pending' | 'approved' | 'rejected';
  rewardId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StickerFolder {
  id: string;
  name: string;
  emoji?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CustomSticker {
  id: string;
  name: string;
  folderId?: string;
  /** Static resized PNG/WebP data URL (animated GIF/WebP converted to still image) */
  dataUrl: string;
  createdAt: string;
  updatedAt: string;
}

export interface PlacedSticker {
  id: string;
  childId: string; // childId or 'family'
  date: string; // YYYY-MM-DD
  stickerId: string;
  createdAt: string;
  updatedAt: string;
}

export interface DashboardSettings {
  parentPin: string;
  familyTitle: string;
  syncIntervalSec: number;
  updatedAt: string;
}

export interface DashboardData {
  version: 1;
  updatedAt: string;
  settings: DashboardSettings;
  children: ChildProfile[];
  routines: RoutineTemplate[];
  routineCompletions: Record<string, RoutineCompletion>;
  tasks: TodoTask[];
  timetable: TimetableSlot[];
  events: CalendarEvent[];
  rewards: RewardItem[];
  pointLogs: PointLog[];
  stickerFolders: StickerFolder[];
  stickers: CustomSticker[];
  placedStickers: PlacedSticker[];
  deletedIds: Record<string, string>;
}

export interface GistSyncConfig {
  enabled: boolean;
  token: string;
  gistId: string;
  filename: string;
}

export type SyncStatus = 'local' | 'syncing' | 'synced' | 'error' | 'offline';

export interface ColorThemeClasses {
  label: string;
  bg: string;
  bgSoft: string;
  text: string;
  border: string;
  ring: string;
  dot: string;
  badge: string;
  progress: string;
  pillActive: string;
}

export const CHILD_COLOR_THEMES: Record<ChildColorKey, ColorThemeClasses> = {
  indigo: {
    label: '인디고',
    bg: 'bg-indigo-600',
    bgSoft: 'bg-indigo-50',
    text: 'text-indigo-700',
    border: 'border-indigo-200',
    ring: 'ring-indigo-500',
    dot: 'bg-indigo-500',
    badge: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    progress: 'bg-indigo-600',
    pillActive: 'bg-indigo-600 text-white shadow-sm',
  },
  emerald: {
    label: '에메랄드',
    bg: 'bg-emerald-600',
    bgSoft: 'bg-emerald-50',
    text: 'text-emerald-700',
    border: 'border-emerald-200',
    ring: 'ring-emerald-500',
    dot: 'bg-emerald-500',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    progress: 'bg-emerald-600',
    pillActive: 'bg-emerald-600 text-white shadow-sm',
  },
  sky: {
    label: '스카이',
    bg: 'bg-sky-600',
    bgSoft: 'bg-sky-50',
    text: 'text-sky-700',
    border: 'border-sky-200',
    ring: 'ring-sky-500',
    dot: 'bg-sky-500',
    badge: 'bg-sky-50 text-sky-700 border-sky-200',
    progress: 'bg-sky-600',
    pillActive: 'bg-sky-600 text-white shadow-sm',
  },
  violet: {
    label: '바이올렛',
    bg: 'bg-violet-600',
    bgSoft: 'bg-violet-50',
    text: 'text-violet-700',
    border: 'border-violet-200',
    ring: 'ring-violet-500',
    dot: 'bg-violet-500',
    badge: 'bg-violet-50 text-violet-700 border-violet-200',
    progress: 'bg-violet-600',
    pillActive: 'bg-violet-600 text-white shadow-sm',
  },
  amber: {
    label: '앰버',
    bg: 'bg-amber-600',
    bgSoft: 'bg-amber-50',
    text: 'text-amber-700',
    border: 'border-amber-200',
    ring: 'ring-amber-500',
    dot: 'bg-amber-500',
    badge: 'bg-amber-50 text-amber-700 border-amber-200',
    progress: 'bg-amber-500',
    pillActive: 'bg-amber-600 text-white shadow-sm',
  },
  rose: {
    label: '로즈',
    bg: 'bg-rose-600',
    bgSoft: 'bg-rose-50',
    text: 'text-rose-700',
    border: 'border-rose-200',
    ring: 'ring-rose-500',
    dot: 'bg-rose-500',
    badge: 'bg-rose-50 text-rose-700 border-rose-200',
    progress: 'bg-rose-600',
    pillActive: 'bg-rose-600 text-white shadow-sm',
  },
};

export const TASK_CATEGORY_META: Record<
  TaskCategory,
  { label: string; badge: string }
> = {
  study: { label: '공부', badge: 'bg-blue-50 text-blue-700 border-blue-200' },
  reading: { label: '독서', badge: 'bg-violet-50 text-violet-700 border-violet-200' },
  habit: { label: '생활습관', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  chore: { label: '집안일', badge: 'bg-amber-50 text-amber-700 border-amber-200' },
  academy: { label: '학원숙제', badge: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  exercise: { label: '운동', badge: 'bg-teal-50 text-teal-700 border-teal-200' },
  etc: { label: '기타', badge: 'bg-slate-100 text-slate-600 border-slate-200' },
};

export const TIMETABLE_CATEGORY_META: Record<
  TimetableCategory,
  { label: string; card: string; badge: string; bar: string }
> = {
  school: {
    label: '학교',
    card: 'bg-sky-50/70 border-sky-200 text-sky-900',
    badge: 'bg-sky-100 text-sky-700',
    bar: 'bg-sky-500',
  },
  academy: {
    label: '학원',
    card: 'bg-indigo-50/70 border-indigo-200 text-indigo-900',
    badge: 'bg-indigo-100 text-indigo-700',
    bar: 'bg-indigo-500',
  },
  study: {
    label: '자기주도',
    card: 'bg-violet-50/70 border-violet-200 text-violet-900',
    badge: 'bg-violet-100 text-violet-700',
    bar: 'bg-violet-500',
  },
  exercise: {
    label: '운동/예체능',
    card: 'bg-emerald-50/70 border-emerald-200 text-emerald-900',
    badge: 'bg-emerald-100 text-emerald-700',
    bar: 'bg-emerald-500',
  },
  routine: {
    label: '생활루틴',
    card: 'bg-amber-50/70 border-amber-200 text-amber-900',
    badge: 'bg-amber-100 text-amber-700',
    bar: 'bg-amber-500',
  },
  etc: {
    label: '기타',
    card: 'bg-slate-50 border-slate-200 text-slate-800',
    badge: 'bg-slate-200 text-slate-700',
    bar: 'bg-slate-400',
  },
};

export const EVENT_CATEGORY_META: Record<
  EventCategory,
  { label: string; chip: string; dot: string }
> = {
  school: { label: '학교', chip: 'bg-sky-100 text-sky-800 border-sky-200', dot: 'bg-sky-500' },
  academy: { label: '학원', chip: 'bg-indigo-100 text-indigo-800 border-indigo-200', dot: 'bg-indigo-500' },
  exam: { label: '시험/평가', chip: 'bg-rose-100 text-rose-800 border-rose-200', dot: 'bg-rose-500' },
  family: { label: '가족', chip: 'bg-emerald-100 text-emerald-800 border-emerald-200', dot: 'bg-emerald-500' },
  holiday: { label: '휴일/방학', chip: 'bg-amber-100 text-amber-800 border-amber-200', dot: 'bg-amber-500' },
  etc: { label: '기타', chip: 'bg-slate-100 text-slate-700 border-slate-200', dot: 'bg-slate-400' },
};
