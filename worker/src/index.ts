export interface Env {
  DASHBOARD_KV: KVNamespace;
  ADMIN_PASSCODE: string;
  ALLOWED_ORIGINS?: string;
}

type DeviceRole = 'parent' | 'member';
type DeviceStatus = 'pending' | 'approved' | 'revoked';

interface StoredDevice {
  id: string;
  name: string;
  secretHash: string;
  role: DeviceRole;
  status: DeviceStatus;
  createdAt: string;
  approvedAt?: string;
  lastSeenAt?: string;
}

type DeviceMap = Record<string, StoredDevice>;

const DEVICES_KV_KEY = 'family_devices_v1';
const DATA_KV_KEY = 'family_dashboard_data_v1';
const MAX_PENDING_REQUESTS = 15;

function getAllowedOrigins(env: Env): string[] {
  return (env.ALLOWED_ORIGINS || 'https://intothegalaxy.github.io')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function corsHeaders(request: Request, env: Env): Record<string, string> {
  const origin = request.headers.get('Origin') || '';
  const allowed = getAllowedOrigins(env);
  const matchedOrigin = allowed.includes(origin) ? origin : allowed[0] || '*';
  return {
    'Access-Control-Allow-Origin': matchedOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Device-Id, X-Device-Secret',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function jsonResponse(
  body: unknown,
  status: number,
  request: Request,
  env: Env
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...corsHeaders(request, env),
    },
  });
}

async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function loadDevices(env: Env): Promise<DeviceMap> {
  const raw = await env.DASHBOARD_KV.get(DEVICES_KV_KEY);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as DeviceMap;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

async function saveDevices(env: Env, devices: DeviceMap): Promise<void> {
  await env.DASHBOARD_KV.put(DEVICES_KV_KEY, JSON.stringify(devices));
}

function sanitizeDevicesForAdmin(devices: DeviceMap) {
  return Object.values(devices)
    .map((d) => ({
      id: d.id,
      name: d.name,
      role: d.role,
      status: d.status,
      createdAt: d.createdAt,
      approvedAt: d.approvedAt,
      lastSeenAt: d.lastSeenAt,
    }))
    .sort((a, b) => {
      const order: Record<DeviceStatus, number> = {
        pending: 0,
        approved: 1,
        revoked: 2,
      };
      if (order[a.status] !== order[b.status]) {
        return order[a.status] - order[b.status];
      }
      return b.createdAt.localeCompare(a.createdAt);
    });
}

async function authenticateDevice(
  request: Request,
  env: Env,
  devices: DeviceMap
): Promise<StoredDevice | null> {
  const deviceId = (request.headers.get('X-Device-Id') || '').trim();
  const deviceSecret = (request.headers.get('X-Device-Secret') || '').trim();
  if (!deviceId || !deviceSecret) return null;
  const record = devices[deviceId];
  if (!record) return null;
  const hash = await sha256Hex(deviceSecret);
  if (!timingSafeEqual(hash, record.secretHash)) return null;
  return record;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(request, env) });
    }

    const url = new URL(request.url);
    const path = url.pathname;

    try {
      // Health check
      if (path === '/api/health' && request.method === 'GET') {
        return jsonResponse({ ok: true }, 200, request, env);
      }

      // 1. Device requests access (unauthenticated, rate-limited by max pending cap)
      if (path === '/api/request' && request.method === 'POST') {
        const body = (await request.json().catch(() => null)) as {
          deviceId?: string;
          deviceSecret?: string;
          name?: string;
        } | null;

        const deviceId = (body?.deviceId || '').trim();
        const deviceSecret = (body?.deviceSecret || '').trim();
        const name = (body?.name || '').trim().slice(0, 30);

        if (deviceId.length < 12 || deviceId.length > 80) {
          return jsonResponse({ error: '잘못된 기기 ID입니다.' }, 400, request, env);
        }
        if (deviceSecret.length < 24 || deviceSecret.length > 128) {
          return jsonResponse({ error: '잘못된 기기 키입니다.' }, 400, request, env);
        }
        if (!name) {
          return jsonResponse({ error: '기기 이름을 입력해 주세요.' }, 400, request, env);
        }

        const devices = await loadDevices(env);
        const secretHash = await sha256Hex(deviceSecret);
        const existing = devices[deviceId];
        const nowIso = new Date().toISOString();

        if (existing && timingSafeEqual(existing.secretHash, secretHash)) {
          if (existing.status === 'approved') {
            return jsonResponse(
              { status: 'approved', role: existing.role, name: existing.name },
              200,
              request,
              env
            );
          }
          if (existing.status === 'pending') {
            existing.name = name;
            await saveDevices(env, devices);
            return jsonResponse({ status: 'pending', name }, 200, request, env);
          }
        }

        const pendingCount = Object.values(devices).filter(
          (d) => d.status === 'pending'
        ).length;
        if (pendingCount >= MAX_PENDING_REQUESTS) {
          return jsonResponse(
            { error: '대기 중인 요청이 너무 많습니다. 부모님에게 먼저 정리를 요청해 주세요.' },
            429,
            request,
            env
          );
        }

        devices[deviceId] = {
          id: deviceId,
          name,
          secretHash,
          role: 'member',
          status: 'pending',
          createdAt: nowIso,
        };
        await saveDevices(env, devices);
        return jsonResponse({ status: 'pending', name }, 200, request, env);
      }

      // 2. First parent / recovery bootstrap with ADMIN_PASSCODE
      if (path === '/api/admin/bootstrap' && request.method === 'POST') {
        if (!env.ADMIN_PASSCODE) {
          return jsonResponse(
            { error: '서버에 관리자 암호가 설정되지 않았습니다.' },
            500,
            request,
            env
          );
        }
        const body = (await request.json().catch(() => null)) as {
          adminPasscode?: string;
          deviceId?: string;
          deviceSecret?: string;
          name?: string;
        } | null;

        const passcode = (body?.adminPasscode || '').trim();
        const deviceId = (body?.deviceId || '').trim();
        const deviceSecret = (body?.deviceSecret || '').trim();
        const name = (body?.name || '').trim().slice(0, 30) || '부모 기기';

        if (!passcode || deviceId.length < 12 || deviceSecret.length < 24) {
          return jsonResponse({ error: '입력값을 확인해 주세요.' }, 400, request, env);
        }

        const [inputHash, expectedHash] = await Promise.all([
          sha256Hex(passcode),
          sha256Hex(env.ADMIN_PASSCODE.trim()),
        ]);

        if (!timingSafeEqual(inputHash, expectedHash)) {
          return jsonResponse(
            { error: '관리자 암호가 일치하지 않습니다.' },
            403,
            request,
            env
          );
        }

        const devices = await loadDevices(env);
        const secretHash = await sha256Hex(deviceSecret);
        const nowIso = new Date().toISOString();

        devices[deviceId] = {
          id: deviceId,
          name,
          secretHash,
          role: 'parent',
          status: 'approved',
          createdAt: devices[deviceId]?.createdAt || nowIso,
          approvedAt: nowIso,
          lastSeenAt: nowIso,
        };
        await saveDevices(env, devices);
        return jsonResponse(
          { status: 'approved', role: 'parent', name },
          200,
          request,
          env
        );
      }

      // 3. Check current device status (polled while waiting for approval)
      if (path === '/api/status' && request.method === 'GET') {
        const devices = await loadDevices(env);
        const device = await authenticateDevice(request, env, devices);
        if (!device) {
          return jsonResponse({ status: 'unknown' }, 200, request, env);
        }
        return jsonResponse(
          {
            status: device.status,
            role: device.role,
            name: device.name,
          },
          200,
          request,
          env
        );
      }

      // 4. Read shared family dashboard data (approved devices only)
      if (path === '/api/data' && request.method === 'GET') {
        const devices = await loadDevices(env);
        const device = await authenticateDevice(request, env, devices);
        if (!device || device.status !== 'approved') {
          return jsonResponse(
            { error: '승인되지 않은 기기입니다.', status: device?.status || 'unknown' },
            401,
            request,
            env
          );
        }

        const raw = await env.DASHBOARD_KV.get(DATA_KV_KEY);
        const data = raw ? JSON.parse(raw) : null;

        // Touch lastSeenAt at most once every 5 minutes to minimize KV writes
        const nowMs = Date.now();
        const lastMs = device.lastSeenAt ? Date.parse(device.lastSeenAt) : 0;
        if (!lastMs || nowMs - lastMs > 5 * 60 * 1000) {
          device.lastSeenAt = new Date(nowMs).toISOString();
          await saveDevices(env, devices);
        }

        return jsonResponse({ data }, 200, request, env);
      }

      // 5. Save shared family dashboard data (approved devices only)
      if (path === '/api/data' && request.method === 'PUT') {
        const devices = await loadDevices(env);
        const device = await authenticateDevice(request, env, devices);
        if (!device || device.status !== 'approved') {
          return jsonResponse(
            { error: '승인되지 않은 기기입니다.', status: device?.status || 'unknown' },
            401,
            request,
            env
          );
        }

        const body = (await request.json().catch(() => null)) as {
          data?: { version?: number; children?: unknown[]; updatedAt?: string };
        } | null;

        if (
          !body?.data ||
          body.data.version !== 1 ||
          !Array.isArray(body.data.children)
        ) {
          return jsonResponse({ error: '잘못된 데이터 형식입니다.' }, 400, request, env);
        }

        await env.DASHBOARD_KV.put(DATA_KV_KEY, JSON.stringify(body.data));
        return jsonResponse(
          { ok: true, updatedAt: body.data.updatedAt || new Date().toISOString() },
          200,
          request,
          env
        );
      }

      // 6. List devices (approved parent devices only)
      if (path === '/api/devices' && request.method === 'GET') {
        const devices = await loadDevices(env);
        const device = await authenticateDevice(request, env, devices);
        if (!device || device.status !== 'approved' || device.role !== 'parent') {
          return jsonResponse(
            { error: '부모 권한이 필요합니다.' },
            403,
            request,
            env
          );
        }
        return jsonResponse(
          {
            currentDeviceId: device.id,
            devices: sanitizeDevicesForAdmin(devices),
          },
          200,
          request,
          env
        );
      }

      // 7. Approve / Reject / Revoke device (approved parent devices only)
      if (path === '/api/devices/action' && request.method === 'POST') {
        const devices = await loadDevices(env);
        const device = await authenticateDevice(request, env, devices);
        if (!device || device.status !== 'approved' || device.role !== 'parent') {
          return jsonResponse(
            { error: '부모 권한이 필요합니다.' },
            403,
            request,
            env
          );
        }

        const body = (await request.json().catch(() => null)) as {
          targetDeviceId?: string;
          action?: 'approve_member' | 'approve_parent' | 'reject' | 'revoke';
        } | null;

        const targetId = (body?.targetDeviceId || '').trim();
        const action = body?.action;
        const target = devices[targetId];
        if (!target || !action) {
          return jsonResponse({ error: '대상 기기를 찾을 수 없습니다.' }, 404, request, env);
        }

        if (targetId === device.id && (action === 'revoke' || action === 'reject')) {
          return jsonResponse(
            { error: '현재 사용 중인 부모 기기는 스스로 차단할 수 없습니다.' },
            400,
            request,
            env
          );
        }

        const nowIso = new Date().toISOString();
        if (action === 'approve_member') {
          target.status = 'approved';
          target.role = 'member';
          target.approvedAt = nowIso;
        } else if (action === 'approve_parent') {
          target.status = 'approved';
          target.role = 'parent';
          target.approvedAt = nowIso;
        } else if (action === 'reject') {
          delete devices[targetId];
        } else if (action === 'revoke') {
          target.status = 'revoked';
        } else {
          return jsonResponse({ error: '지원하지 않는 작업입니다.' }, 400, request, env);
        }

        await saveDevices(env, devices);
        return jsonResponse(
          {
            ok: true,
            currentDeviceId: device.id,
            devices: sanitizeDevicesForAdmin(devices),
          },
          200,
          request,
          env
        );
      }

      return jsonResponse({ error: 'Not Found' }, 404, request, env);
    } catch (err) {
      return jsonResponse(
        { error: err instanceof Error ? err.message : 'Internal Error' },
        500,
        request,
        env
      );
    }
  },
};
