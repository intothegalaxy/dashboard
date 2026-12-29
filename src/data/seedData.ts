import { DashboardData } from '../types/dashboard';

/**
 * Fixed ancient epoch timestamp for uninitialized default data.
 * Ensures a brand-new or cache-cleared device NEVER overwrites real user edits
 * or resurrects deleted items during GitHub Gist sync.
 */
export const DEFAULT_EPOCH = '2000-01-01T00:00:00.000Z';

/** Legacy sample item IDs from earlier versions, used by the one-click cleanup tool. */
export const LEGACY_SAMPLE_IDS: readonly string[] = [
  'rt_morning_prep',
  'rt_math_daily',
  'rt_eng_words',
  'rt_reading_1',
  'rt_math_2',
  'rt_bag_pack',
  'tt_c1_school_1',
  'tt_c1_school_2',
  'tt_c1_school_3',
  'tt_c1_school_4',
  'tt_c1_school_5',
  'tt_c2_school_1',
  'tt_c2_school_2',
  'tt_c2_school_3',
  'tt_c2_school_4',
  'tt_c2_school_5',
  'tt_c1_eng_mon',
  'tt_c1_eng_wed',
  'tt_c1_eng_fri',
  'tt_c1_math_tue',
  'tt_c1_math_thu',
  'tt_c2_tkd_mon',
  'tt_c2_tkd_wed',
  'tt_c2_tkd_fri',
  'tt_c2_art_tue',
  'tt_c2_eng_thu',
  'tt_all_sat_study',
  'tt_all_sun_plan',
  'ev_sample_1',
  'ev_sample_2',
  'ev_sample_3',
  'tk_sample_1',
  'tk_sample_2',
  'rw_game_30',
  'rw_snack',
  'rw_movie',
  'rw_book_toy',
  'pl_welcome_1',
  'pl_welcome_2',
];

export function createInitialSeedData(): DashboardData {
  return {
    version: 1,
    updatedAt: DEFAULT_EPOCH,
    settings: {
      parentPin: '000000',
      familyTitle: '우리집 플래너',
      syncIntervalSec: 30,
      updatedAt: DEFAULT_EPOCH,
    },
    children: [
      {
        id: 'child_1',
        name: '후니',
        emoji: '🦸',
        avatarUrl: './tony.png?v=2',
        color: 'indigo',
        grade: '초등 5학년',
      },
      {
        id: 'child_2',
        name: '효니',
        emoji: '🐰',
        avatarUrl: './chris.png?v=2',
        color: 'emerald',
        grade: '초등 3학년',
      },
    ],
    routines: [],
    routineCompletions: {},
    tasks: [],
    timetable: [],
    events: [],
    rewards: [],
    pointLogs: [],
    stickerFolders: [
      { id: 'sf_cartoon', name: '만화', emoji: '🎨', createdAt: DEFAULT_EPOCH, updatedAt: DEFAULT_EPOCH },
      { id: 'sf_movie', name: '영화', emoji: '🎬', createdAt: DEFAULT_EPOCH, updatedAt: DEFAULT_EPOCH },
      { id: 'sf_praise', name: '칭찬', emoji: '⭐', createdAt: DEFAULT_EPOCH, updatedAt: DEFAULT_EPOCH },
    ],
    stickers: [],
    placedStickers: [],
    tuitionPayments: [],
    deletedIds: {},
  };
}
