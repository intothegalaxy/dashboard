import React, { useEffect, useState } from 'react';
import {
  Clock,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import {
  GateDeviceRole,
  GateDeviceStatus,
  bootstrapAdminDevice,
  checkDeviceStatus,
  getOrCreateDeviceCredentials,
  requestDeviceAccess,
} from '../services/workerGate';

interface DeviceLockScreenProps {
  status: GateDeviceStatus | 'checking';
  initialDeviceName?: string;
  onApproved: (role: GateDeviceRole, name?: string) => void;
  onStatusChange: (status: GateDeviceStatus, name?: string) => void;
}

export const DeviceLockScreen: React.FC<DeviceLockScreenProps> = ({
  status,
  initialDeviceName,
  onApproved,
  onStatusChange,
}) => {
  const savedName = initialDeviceName || getOrCreateDeviceCredentials().name || '';
  const [deviceName, setDeviceName] = useState(savedName);
  const [showAdminMode, setShowAdminMode] = useState(false);
  const [adminPasscode, setAdminPasscode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Auto-poll every 4 seconds while waiting for parent approval
  useEffect(() => {
    if (status !== 'pending') return;
    let active = true;

    const poll = async () => {
      try {
        const res = await checkDeviceStatus();
        if (!active) return;
        if (res.status === 'approved') {
          onApproved(res.role || 'member', res.name);
        } else if (res.status !== 'pending') {
          onStatusChange(res.status, res.name);
        }
      } catch {
        // retry silently
      }
    };

    const id = window.setInterval(() => void poll(), 4000);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, [status, onApproved, onStatusChange]);

  const handleRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deviceName.trim()) {
      setError('기기 이름을 입력해 주세요. (예: 효니 아이폰)');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await requestDeviceAccess(deviceName.trim());
      if (res.status === 'approved') {
        onApproved(res.role || 'member', res.name);
      } else {
        onStatusChange(res.status, res.name || deviceName.trim());
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '접속 요청 중 오류가 발생했습니다.');
    } finally {
      setBusy(false);
    }
  };

  const handleAdminBootstrap = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminPasscode.trim()) {
      setError('관리자 암호를 입력해 주세요.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await bootstrapAdminDevice(
        deviceName.trim() || '부모 기기',
        adminPasscode.trim()
      );
      if (res.status === 'approved') {
        onApproved(res.role || 'parent', res.name);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '관리자 등록에 실패했습니다.');
    } finally {
      setBusy(false);
    }
  };

  const handleManualCheck = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await checkDeviceStatus();
      if (res.status === 'approved') {
        onApproved(res.role || 'member', res.name);
      } else {
        onStatusChange(res.status, res.name);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '상태 확인 실패');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4 safe-top safe-bottom">
      <div className="w-full max-w-sm bg-white rounded-3xl border border-slate-200 shadow-xl p-6 space-y-5">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto">
            {status === 'pending' ? (
              <Clock className="w-6 h-6" />
            ) : showAdminMode ? (
              <KeyRound className="w-6 h-6" />
            ) : (
              <Lock className="w-6 h-6" />
            )}
          </div>
          <h1 className="text-lg font-extrabold text-slate-900">가족 전용 플래너</h1>
          <p className="text-xs text-slate-500 leading-relaxed">
            {status === 'checking'
              ? '기기 승인 상태를 확인하고 있습니다...'
              : status === 'pending'
                ? '부모님 기기에서 승인해 주시면 자동으로 열립니다.'
                : status === 'revoked'
                  ? '이 기기의 접속 권한이 해제되었습니다. 다시 사용하려면 접속을 요청해 주세요.'
                  : showAdminMode
                    ? '관리자 암호로 첫 부모 기기를 등록합니다.'
                    : '승인된 가족 기기만 접속할 수 있습니다.'}
          </p>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700 text-center">
            {error}
          </div>
        )}

        {status === 'checking' ? (
          <div className="py-6 flex justify-center">
            <RefreshCw className="w-6 h-6 text-indigo-500 animate-spin" />
          </div>
        ) : status === 'pending' && !showAdminMode ? (
          <div className="space-y-3">
            <div className="p-4 rounded-2xl bg-indigo-50/70 border border-indigo-200 text-center space-y-1.5">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-700">
                <Smartphone className="w-4 h-4" />
                <span>요청한 기기: {savedName || deviceName || '내 기기'}</span>
              </div>
              <p className="text-[11px] text-slate-600">
                부모 폰의 <b>부모 모드 → 설정 → 기기 관리</b>에서 승인 버튼을 눌러주세요.
              </p>
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={() => void handleManualCheck()}
              className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-bold inline-flex items-center justify-center gap-1.5"
            >
              <RefreshCw className={`w-4 h-4 ${busy ? 'animate-spin' : ''}`} />
              승인 상태 확인
            </button>

            <button
              type="button"
              onClick={() => onStatusChange('unknown', savedName)}
              className="w-full py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-500 hover:bg-slate-50"
            >
              기기 이름 다시 입력
            </button>
          </div>
        ) : showAdminMode ? (
          <form onSubmit={handleAdminBootstrap} className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                부모 기기 이름
              </label>
              <input
                type="text"
                value={deviceName}
                onChange={(e) => setDeviceName(e.target.value)}
                placeholder="예: 아빠 아이폰, 엄마 아이폰"
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                관리자 등록 암호
              </label>
              <input
                type="password"
                value={adminPasscode}
                onChange={(e) => setAdminPasscode(e.target.value)}
                placeholder="설정해 둔 관리자 암호 입력"
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-sm font-bold inline-flex items-center justify-center gap-1.5"
            >
              <ShieldCheck className="w-4 h-4" />
              {busy ? '등록 중...' : '부모 기기로 바로 등록'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleRequestSubmit} className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                기기 이름
              </label>
              <input
                type="text"
                value={deviceName}
                onChange={(e) => setDeviceName(e.target.value)}
                placeholder="예: 엄마 아이폰, 효니 아이폰, 거실 탭"
                maxLength={30}
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-bold"
            >
              {busy ? '요청 중...' : '접속 요청하기'}
            </button>
          </form>
        )}

        {status !== 'checking' && (
          <div className="pt-2 border-t border-slate-100 text-center">
            <button
              type="button"
              onClick={() => {
                setShowAdminMode((v) => !v);
                setError(null);
              }}
              className="text-xs font-semibold text-slate-400 hover:text-indigo-600"
            >
              {showAdminMode
                ? '← 가족 기기 접속 요청으로 돌아가기'
                : '관리자(부모) 첫 기기 등록'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
