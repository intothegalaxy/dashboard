import { DashboardData } from '../types/dashboard';
import { mergeDashboardData, normalizeDashboardData } from './gistSync';
import { DEFAULT_EPOCH } from '../data/seedData';

/**
 * Deployed Cloudflare Worker base URL (no trailing slash).
 * Empty string disables Worker gate and falls back to local/Gist mode.
 */
export const WORKER_GATE_URL =
  'https://family-dashboard-gate.kids-dashboard-worker.workers.dev';

const DEVICE_CRED_KEY = 'kids_dashboard_device_cred_v1';

export type GateDeviceRole = 'parent' | 'member';
export type GateDeviceStatus = 'unknown' | 'pending' | 'approved' | 'revoked';

export interface DeviceCredentials {
  deviceId: string;
  deviceSecret: string;
  name?: string;
}

export interface GateStatusResponse {
  status: GateDeviceStatus;
  role?: GateDeviceRole;
  name?: string;
}

export interface ManagedDevice {
  id: string;
  name: string;
  role: GateDeviceRole;
  status: 'pending' | 'approved' | 'revoked';
  createdAt: string;
  approvedAt?: string;
  lastSeenAt?: string;
}

function randomHex(byteLength: number): string {
  const bytes = new Uint8Array(byteLength);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < byteLength; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function getOrCreateDeviceCredentials(): DeviceCredentials {
  try {
    const raw = localStorage.getItem(DEVICE_CRED_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DeviceCredentials>;
      if (parsed.deviceId && parsed.deviceSecret) {
        return {
          deviceId: parsed.deviceId,
          deviceSecret: parsed.deviceSecret,
          name: parsed.name,
        };
      }
    }
  } catch {
    // fall through
  }

  const fresh: DeviceCredentials = {
    deviceId: `dev_${randomHex(12)}`,
    deviceSecret: randomHex(24),
  };
  saveDeviceCredentials(fresh);
  return fresh;
}

export function saveDeviceCredentials(cred: DeviceCredentials): void {
  try {
    localStorage.setItem(DEVICE_CRED_KEY, JSON.stringify(cred));
  } catch {
    // ignore
  }
}

function authHeaders(cred: DeviceCredentials): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    'X-Device-Id': cred.deviceId,
    'X-Device-Secret': cred.deviceSecret,
  };
}

export async function checkDeviceStatus(
  baseUrl = WORKER_GATE_URL
): Promise<GateStatusResponse> {
  const cred = getOrCreateDeviceCredentials();
  const res = await fetch(`${baseUrl}/api/status?_t=${Date.now()}`, {
    method: 'GET',
    headers: authHeaders(cred),
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error(`상태 확인 실패 (${res.status})`);
  }
  return (await res.json()) as GateStatusResponse;
}

export async function requestDeviceAccess(
  name: string,
  baseUrl = WORKER_GATE_URL
): Promise<GateStatusResponse> {
  const cred = getOrCreateDeviceCredentials();
  const trimmed = name.trim();
  saveDeviceCredentials({ ...cred, name: trimmed });

  const res = await fetch(`${baseUrl}/api/request`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      deviceId: cred.deviceId,
      deviceSecret: cred.deviceSecret,
      name: trimmed,
    }),
  });
  const json = (await res.json().catch(() => ({}))) as GateStatusResponse & {
    error?: string;
  };
  if (!res.ok) {
    throw new Error(json.error || `접속 요청 실패 (${res.status})`);
  }
  return json;
}

export async function bootstrapAdminDevice(
  name: string,
  adminPasscode: string,
  baseUrl = WORKER_GATE_URL
): Promise<GateStatusResponse> {
  const cred = getOrCreateDeviceCredentials();
  const trimmed = name.trim() || '부모 기기';
  saveDeviceCredentials({ ...cred, name: trimmed });

  const res = await fetch(`${baseUrl}/api/admin/bootstrap`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      adminPasscode: adminPasscode.trim(),
      deviceId: cred.deviceId,
      deviceSecret: cred.deviceSecret,
      name: trimmed,
    }),
  });
  const json = (await res.json().catch(() => ({}))) as GateStatusResponse & {
    error?: string;
  };
  if (!res.ok) {
    throw new Error(json.error || `관리자 등록 실패 (${res.status})`);
  }
  return json;
}

export class UnauthorizedDeviceError extends Error {
  status: GateDeviceStatus;
  constructor(message: string, status: GateDeviceStatus) {
    super(message);
    this.name = 'UnauthorizedDeviceError';
    this.status = status;
  }
}

export async function fetchFromWorker(
  baseUrl = WORKER_GATE_URL
): Promise<DashboardData | null> {
  const cred = getOrCreateDeviceCredentials();
  const res = await fetch(`${baseUrl}/api/data?_t=${Date.now()}`, {
    method: 'GET',
    headers: authHeaders(cred),
    cache: 'no-store',
  });
  if (res.status === 401 || res.status === 403) {
    const body = (await res.json().catch(() => ({}))) as {
      error?: string;
      status?: GateDeviceStatus;
    };
    throw new UnauthorizedDeviceError(
      body.error || '승인되지 않은 기기입니다.',
      body.status || 'unknown'
    );
  }
  if (!res.ok) {
    throw new Error(`클라우드 불러오기 실패 (${res.status})`);
  }
  const json = (await res.json()) as { data?: Partial<DashboardData> | null };
  return json.data ? normalizeDashboardData(json.data) : null;
}

export async function pushToWorker(
  data: DashboardData,
  baseUrl = WORKER_GATE_URL
): Promise<void> {
  const cred = getOrCreateDeviceCredentials();
  const res = await fetch(`${baseUrl}/api/data`, {
    method: 'PUT',
    headers: authHeaders(cred),
    body: JSON.stringify({ data }),
  });
  if (res.status === 401 || res.status === 403) {
    const body = (await res.json().catch(() => ({}))) as {
      error?: string;
      status?: GateDeviceStatus;
    };
    throw new UnauthorizedDeviceError(
      body.error || '승인되지 않은 기기입니다.',
      body.status || 'unknown'
    );
  }
  if (!res.ok) {
    throw new Error(`클라우드 저장 실패 (${res.status})`);
  }
}

export async function listManagedDevices(
  baseUrl = WORKER_GATE_URL
): Promise<{ currentDeviceId: string; devices: ManagedDevice[] }> {
  const cred = getOrCreateDeviceCredentials();
  const res = await fetch(`${baseUrl}/api/devices?_t=${Date.now()}`, {
    method: 'GET',
    headers: authHeaders(cred),
    cache: 'no-store',
  });
  const json = (await res.json().catch(() => ({}))) as {
    currentDeviceId?: string;
    devices?: ManagedDevice[];
    error?: string;
  };
  if (!res.ok) {
    throw new Error(json.error || `기기 목록 불러오기 실패 (${res.status})`);
  }
  return {
    currentDeviceId: json.currentDeviceId || cred.deviceId,
    devices: json.devices || [],
  };
}

export async function manageDeviceAction(
  targetDeviceId: string,
  action: 'approve_member' | 'approve_parent' | 'reject' | 'revoke',
  baseUrl = WORKER_GATE_URL
): Promise<{ currentDeviceId: string; devices: ManagedDevice[] }> {
  const cred = getOrCreateDeviceCredentials();
  const res = await fetch(`${baseUrl}/api/devices/action`, {
    method: 'POST',
    headers: authHeaders(cred),
    body: JSON.stringify({ targetDeviceId, action }),
  });
  const json = (await res.json().catch(() => ({}))) as {
    currentDeviceId?: string;
    devices?: ManagedDevice[];
    error?: string;
  };
  if (!res.ok) {
    throw new Error(json.error || `기기 처리 실패 (${res.status})`);
  }
  return {
    currentDeviceId: json.currentDeviceId || cred.deviceId,
    devices: json.devices || [],
  };
}

/**
 * Pull -> Merge against latest local state -> Push if changed via Cloudflare Worker KV.
 */
export async function syncWithWorker(
  getLocalData: () => DashboardData,
  pushLocalChanges: boolean,
  baseUrl = WORKER_GATE_URL
): Promise<{ merged: DashboardData; pushed: boolean }> {
  const remoteData = await fetchFromWorker(baseUrl);
  const localData = getLocalData();

  if (!remoteData) {
    await pushToWorker(localData, baseUrl);
    return { merged: localData, pushed: true };
  }

  if (localData.updatedAt === DEFAULT_EPOCH && !pushLocalChanges) {
    return { merged: remoteData, pushed: false };
  }

  const merged = mergeDashboardData(localData, remoteData);
  const remoteStr = JSON.stringify(remoteData);
  const mergedStr = JSON.stringify(merged);

  if (pushLocalChanges || remoteStr !== mergedStr) {
    await pushToWorker(merged, baseUrl);
    return { merged, pushed: true };
  }

  return { merged, pushed: false };
}
