import { DashboardData, GistSyncConfig } from '../types/dashboard';
import { createInitialSeedData, DEFAULT_EPOCH } from '../data/seedData';

const DATA_STORAGE_KEY = 'kids_dashboard_data_v1';
const SYNC_CONFIG_KEY = 'kids_dashboard_gist_config_v1';
export const DEFAULT_GIST_FILENAME = 'family-dashboard-data.json';

export function loadLocalData(): DashboardData {
  try {
    const raw = localStorage.getItem(DATA_STORAGE_KEY);
    if (!raw) {
      const seed = createInitialSeedData();
      saveLocalData(seed);
      return seed;
    }
    const parsed = JSON.parse(raw) as Partial<DashboardData>;
    if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.children)) {
      const seed = createInitialSeedData();
      saveLocalData(seed);
      return seed;
    }
    return normalizeDashboardData(parsed);
  } catch {
    return createInitialSeedData();
  }
}

export function saveLocalData(data: DashboardData): void {
  try {
    localStorage.setItem(DATA_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadSyncConfig(): GistSyncConfig {
  try {
    const raw = localStorage.getItem(SYNC_CONFIG_KEY);
    if (!raw) {
      return { enabled: false, token: '', gistId: '', filename: DEFAULT_GIST_FILENAME };
    }
    const parsed = JSON.parse(raw) as Partial<GistSyncConfig>;
    return {
      enabled: Boolean(parsed.enabled && parsed.token && parsed.gistId),
      token: parsed.token || '',
      gistId: parsed.gistId || '',
      filename: parsed.filename || DEFAULT_GIST_FILENAME,
    };
  } catch {
    return { enabled: false, token: '', gistId: '', filename: DEFAULT_GIST_FILENAME };
  }
}

export function saveSyncConfig(config: GistSyncConfig): void {
  localStorage.setItem(SYNC_CONFIG_KEY, JSON.stringify(config));
}

export function normalizeDashboardData(raw: Partial<DashboardData>): DashboardData {
  const seed = createInitialSeedData();
  return {
    version: 1,
    updatedAt: raw.updatedAt || seed.updatedAt,
    settings: {
      parentPin:
        !raw.settings?.parentPin || raw.settings.parentPin === '0000'
          ? '000000'
          : raw.settings.parentPin,
      familyTitle: raw.settings?.familyTitle || seed.settings.familyTitle,
      syncIntervalSec: raw.settings?.syncIntervalSec || 30,
      timetablePrintMemos: raw.settings?.timetablePrintMemos || {},
      timetablePrintMemosRight: raw.settings?.timetablePrintMemosRight || {},
      timetablePrintMemoSplit: raw.settings?.timetablePrintMemoSplit || {},
      updatedAt: raw.settings?.updatedAt || raw.updatedAt || seed.updatedAt,
    },
    children:
      Array.isArray(raw.children) && raw.children.length > 0
        ? raw.children.map((c) => {
            if (c.id === 'child_1') {
              const nextAvatar =
                !c.avatarUrl || c.avatarUrl === './tony.png'
                  ? './tony.png?v=2'
                  : c.avatarUrl;
              return {
                ...c,
                name: c.name === '첫째' ? '후니' : c.name,
                avatarUrl: nextAvatar,
              };
            }
            if (c.id === 'child_2') {
              const nextAvatar =
                !c.avatarUrl ||
                c.avatarUrl === './christine.png' ||
                c.avatarUrl === './chris.png'
                  ? './chris.png?v=2'
                  : c.avatarUrl;
              return {
                ...c,
                name: c.name === '둘째' ? '효니' : c.name,
                avatarUrl: nextAvatar,
              };
            }
            return c;
          })
        : seed.children,
    routines: Array.isArray(raw.routines) ? raw.routines : [],
    routineCompletions: raw.routineCompletions || {},
    tasks: Array.isArray(raw.tasks) ? raw.tasks : [],
    timetable: Array.isArray(raw.timetable) ? raw.timetable : [],
    events: Array.isArray(raw.events) ? raw.events : [],
    rewards: Array.isArray(raw.rewards) ? raw.rewards : [],
    pointLogs: Array.isArray(raw.pointLogs) ? raw.pointLogs : [],
    stickerFolders: Array.isArray(raw.stickerFolders) ? raw.stickerFolders : [],
    stickers: Array.isArray(raw.stickers) ? raw.stickers : [],
    placedStickers: Array.isArray(raw.placedStickers) ? raw.placedStickers : [],
    tuitionPayments: Array.isArray(raw.tuitionPayments) ? raw.tuitionPayments : [],
    deletedIds: raw.deletedIds || {},
  };
}

/**
 * Conflict-safe item-level merge between local and remote DashboardData.
 * Uses each item's `updatedAt` timestamp and `deletedIds` tombstones so
 * simultaneous edits on SM-T380, iPhone XS, and Parents' phones merge cleanly.
 */
function mergeById<T extends { id: string; updatedAt?: string }>(
  localItems: T[],
  remoteItems: T[],
  deletedIds: Record<string, string>
): T[] {
  const map = new Map<string, T>();
  for (const item of remoteItems) {
    map.set(item.id, item);
  }
  for (const item of localItems) {
    const existing = map.get(item.id);
    if (!existing) {
      map.set(item.id, item);
    } else {
      const localTs = item.updatedAt || '';
      const remoteTs = existing.updatedAt || '';
      if (localTs >= remoteTs) {
        map.set(item.id, item);
      }
    }
  }
  return Array.from(map.values()).filter((item) => {
    const delTs = deletedIds[item.id];
    if (!delTs) return true;
    const itemTs = item.updatedAt || '';
    return itemTs > delTs;
  });
}

export function mergeDashboardData(
  local: DashboardData,
  remote: DashboardData
): DashboardData {
  // Merge tombstones (keep newest deletion timestamp per id)
  const deletedIds: Record<string, string> = { ...remote.deletedIds };
  for (const [id, ts] of Object.entries(local.deletedIds)) {
    if (!deletedIds[id] || ts > deletedIds[id]) {
      deletedIds[id] = ts;
    }
  }

  // Merge routineCompletions by key using updatedAt
  const routineCompletions = { ...remote.routineCompletions };
  for (const [key, comp] of Object.entries(local.routineCompletions)) {
    const existing = routineCompletions[key];
    if (!existing || (comp.updatedAt || '') >= (existing.updatedAt || '')) {
      routineCompletions[key] = comp;
    }
  }

  // Settings & children: pick whichever settings.updatedAt is newer
  const localSettingsNewer =
    (local.settings.updatedAt || local.updatedAt) >=
    (remote.settings.updatedAt || remote.updatedAt);

  const mergedUpdatedAt =
    local.updatedAt >= remote.updatedAt ? local.updatedAt : remote.updatedAt;

  return {
    version: 1,
    updatedAt: mergedUpdatedAt,
    settings: localSettingsNewer ? local.settings : remote.settings,
    children: localSettingsNewer ? local.children : remote.children,
    routines: mergeById(local.routines, remote.routines, deletedIds),
    routineCompletions,
    tasks: mergeById(local.tasks, remote.tasks, deletedIds),
    timetable: mergeById(local.timetable, remote.timetable, deletedIds),
    events: mergeById(local.events, remote.events, deletedIds),
    rewards: mergeById(local.rewards, remote.rewards, deletedIds),
    pointLogs: mergeById(local.pointLogs, remote.pointLogs, deletedIds),
    stickerFolders: mergeById(local.stickerFolders, remote.stickerFolders, deletedIds),
    stickers: mergeById(local.stickers, remote.stickers, deletedIds),
    placedStickers: mergeById(local.placedStickers, remote.placedStickers, deletedIds),
    tuitionPayments: mergeById(
      local.tuitionPayments || [],
      remote.tuitionPayments || [],
      deletedIds
    ),
    deletedIds,
  };
}

function gistHeaders(token: string): Record<string, string> {
  return {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token.trim()}`,
    'Content-Type': 'application/json',
    'X-GitHub-Api-Version': '2022-11-28',
  };
}

export async function createSecretGist(
  token: string,
  initialData: DashboardData,
  filename = DEFAULT_GIST_FILENAME
): Promise<{ gistId: string; htmlUrl: string }> {
  const res = await fetch('https://api.github.com/gists', {
    method: 'POST',
    headers: gistHeaders(token),
    body: JSON.stringify({
      description: '우리집 플래너 (아이 대시보드) 동기화 데이터',
      public: false,
      files: {
        [filename]: {
          content: JSON.stringify(initialData, null, 2),
        },
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Gist 생성 실패 (${res.status}): ${extractGitHubError(errText)}`);
  }

  const json = await res.json();
  return { gistId: json.id as string, htmlUrl: json.html_url as string };
}

export async function fetchFromGist(
  config: GistSyncConfig
): Promise<{ data: DashboardData | null; gistUpdatedAt: string }> {
  const res = await fetch(
    `https://api.github.com/gists/${encodeURIComponent(config.gistId.trim())}?_t=${Date.now()}`,
    {
      method: 'GET',
      headers: gistHeaders(config.token),
      cache: 'no-store',
    }
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Gist 불러오기 실패 (${res.status}): ${extractGitHubError(errText)}`);
  }

  const json = await res.json();
  const files = json.files as Record<string, { content?: string; raw_url?: string; truncated?: boolean }> | undefined;
  const targetFile =
    files?.[config.filename] ||
    (files ? Object.values(files)[0] : undefined);

  if (!targetFile) {
    return { data: null, gistUpdatedAt: json.updated_at || '' };
  }

  let rawContent = targetFile.content || '';
  if (targetFile.truncated && targetFile.raw_url) {
    const rawRes = await fetch(targetFile.raw_url);
    rawContent = await rawRes.text();
  }

  if (!rawContent.trim()) {
    return { data: null, gistUpdatedAt: json.updated_at || '' };
  }

  const parsed = JSON.parse(rawContent) as Partial<DashboardData>;
  return {
    data: normalizeDashboardData(parsed),
    gistUpdatedAt: json.updated_at || '',
  };
}

export async function pushToGist(
  config: GistSyncConfig,
  data: DashboardData
): Promise<void> {
  const res = await fetch(
    `https://api.github.com/gists/${encodeURIComponent(config.gistId.trim())}`,
    {
      method: 'PATCH',
      headers: gistHeaders(config.token),
      body: JSON.stringify({
        files: {
          [config.filename]: {
            content: JSON.stringify(data, null, 2),
          },
        },
      }),
    }
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Gist 저장 실패 (${res.status}): ${extractGitHubError(errText)}`);
  }
}

/**
 * Pull -> Merge (against latest local state via getter) -> Push if changed.
 * Prevents stale in-flight polls from clobbering concurrent user edits/deletes,
 * and prevents uninitialized default devices (DEFAULT_EPOCH) from polluting remote Gist.
 */
export async function syncWithGist(
  config: GistSyncConfig,
  getLocalData: () => DashboardData,
  pushLocalChanges: boolean
): Promise<{ merged: DashboardData; pushed: boolean }> {
  const { data: remoteData } = await fetchFromGist(config);
  const localData = getLocalData();

  if (!remoteData) {
    await pushToGist(config, localData);
    return { merged: localData, pushed: true };
  }

  // Fresh, uninitialized device: adopt remote directly without merging or pushing
  if (localData.updatedAt === DEFAULT_EPOCH && !pushLocalChanges) {
    return { merged: remoteData, pushed: false };
  }

  const merged = mergeDashboardData(localData, remoteData);

  const remoteStr = JSON.stringify(remoteData);
  const mergedStr = JSON.stringify(merged);

  if (pushLocalChanges || remoteStr !== mergedStr) {
    await pushToGist(config, merged);
    return { merged, pushed: true };
  }

  return { merged, pushed: false };
}

/** Encode/decode setup code so parents can transfer Gist settings to SM-T380 & iPhone XS easily */
export function encodeSetupCode(config: GistSyncConfig): string {
  const payload = JSON.stringify({
    t: config.token.trim(),
    g: config.gistId.trim(),
    f: config.filename || DEFAULT_GIST_FILENAME,
  });
  return btoa(unescape(encodeURIComponent(payload)));
}

export function decodeSetupCode(code: string): GistSyncConfig | null {
  try {
    const decoded = decodeURIComponent(escape(atob(code.trim())));
    const parsed = JSON.parse(decoded) as { t?: string; g?: string; f?: string };
    if (!parsed.t || !parsed.g) return null;
    return {
      enabled: true,
      token: parsed.t,
      gistId: parsed.g,
      filename: parsed.f || DEFAULT_GIST_FILENAME,
    };
  } catch {
    return null;
  }
}

function extractGitHubError(raw: string): string {
  try {
    const parsed = JSON.parse(raw) as { message?: string };
    return parsed.message || raw.slice(0, 120);
  } catch {
    return raw.slice(0, 120) || '네트워크 또는 토큰 권한을 확인하세요';
  }
}
