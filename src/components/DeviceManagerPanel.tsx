import React, { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  Check,
  RefreshCw,
  Shield,
  ShieldCheck,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import {
  GateDeviceRole,
  ManagedDevice,
  listManagedDevices,
  manageDeviceAction,
} from '../services/workerGate';

interface DeviceManagerPanelProps {
  gateRole: GateDeviceRole | null;
  onNotice: (msg: string) => void;
  onPendingCountChange?: (count: number) => void;
}

function formatShortTime(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const m = d.getMonth() + 1;
  const day = d.getDate();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${m}/${day} ${hh}:${mm}`;
}

export const DeviceManagerPanel: React.FC<DeviceManagerPanelProps> = ({
  gateRole,
  onNotice,
  onPendingCountChange,
}) => {
  const [devices, setDevices] = useState<ManagedDevice[]>([]);
  const [currentDeviceId, setCurrentDeviceId] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadList = useCallback(async () => {
    if (gateRole !== 'parent') return;
    setLoading(true);
    setError(null);
    try {
      const res = await listManagedDevices();
      setDevices(res.devices);
      setCurrentDeviceId(res.currentDeviceId);
      const pending = res.devices.filter((d) => d.status === 'pending').length;
      onPendingCountChange?.(pending);
    } catch (err) {
      setError(err instanceof Error ? err.message : '기기 목록 불러오기 실패');
    } finally {
      setLoading(false);
    }
  }, [gateRole, onPendingCountChange]);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  const handleAction = async (
    dev: ManagedDevice,
    action: 'approve_member' | 'approve_parent' | 'reject' | 'revoke'
  ) => {
    if (
      action === 'revoke' &&
      !window.confirm(`"${dev.name}" 기기의 접속을 차단할까요?`)
    ) {
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await manageDeviceAction(dev.id, action);
      setDevices(res.devices);
      setCurrentDeviceId(res.currentDeviceId);
      const pending = res.devices.filter((d) => d.status === 'pending').length;
      onPendingCountChange?.(pending);
      if (action === 'approve_member') {
        onNotice(`"${dev.name}" 기기를 가족 기기로 승인했습니다.`);
      } else if (action === 'approve_parent') {
        onNotice(`"${dev.name}" 기기를 부모 관리 기기로 승인했습니다.`);
      } else if (action === 'revoke') {
        onNotice(`"${dev.name}" 기기의 접속을 차단했습니다.`);
      } else {
        onNotice(`"${dev.name}" 항목을 삭제했습니다.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '처리 실패');
    } finally {
      setLoading(false);
    }
  };

  const pendingDevices = devices.filter((d) => d.status === 'pending');
  const approvedDevices = devices.filter((d) => d.status === 'approved');
  const revokedDevices = devices.filter((d) => d.status === 'revoked');

  return (
    <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-card space-y-4">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 min-w-0">
          <ShieldCheck className="w-5 h-5 text-indigo-600 shrink-0" />
          <h2 className="text-sm sm:text-base font-bold text-slate-900">
            가족 기기 승인 관리
          </h2>
          {pendingDevices.length > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-rose-500 text-white text-[11px] font-bold">
              대기 {pendingDevices.length}
            </span>
          )}
        </div>
        {gateRole === 'parent' && (
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadList()}
            className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-600 inline-flex items-center gap-1"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            새로고침
          </button>
        )}
      </div>

      {gateRole !== 'parent' ? (
        <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-xl p-3">
          기기 승인·차단은 <b>부모 권한</b>으로 승인된 기기에서만 관리할 수 있습니다.
        </p>
      ) : (
        <>
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
              {error}
            </div>
          )}

          {/* Pending Requests */}
          {pendingDevices.length > 0 && (
            <div className="space-y-2 p-3 rounded-2xl bg-amber-50 border border-amber-200">
              <div className="text-xs font-bold text-amber-900">
                접속 승인 대기 중 ({pendingDevices.length})
              </div>
              {pendingDevices.map((dev) => (
                <div
                  key={dev.id}
                  className="bg-white rounded-xl p-3 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                      <Smartphone className="w-4 h-4 text-amber-600 shrink-0" />
                      <span className="truncate">{dev.name}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      요청 시각: {formatShortTime(dev.createdAt)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => void handleAction(dev, 'approve_member')}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1"
                    >
                      <Check className="w-3.5 h-3.5" /> 가족 승인
                    </button>
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => void handleAction(dev, 'approve_parent')}
                      className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1"
                    >
                      <Shield className="w-3.5 h-3.5" /> 부모 승인
                    </button>
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => void handleAction(dev, 'reject')}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-bold inline-flex items-center gap-1"
                    >
                      <X className="w-3.5 h-3.5" /> 거절
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Approved Devices */}
          <div className="space-y-2">
            <div className="text-xs font-bold text-slate-600">
              승인된 가족 기기 ({approvedDevices.length})
            </div>
            {approvedDevices.length === 0 ? (
              <p className="text-xs text-slate-400 py-2">승인된 기기가 없습니다.</p>
            ) : (
              <div className="space-y-1.5">
                {approvedDevices.map((dev) => {
                  const isMe = dev.id === currentDeviceId;
                  return (
                    <div
                      key={dev.id}
                      className="p-2.5 rounded-xl border border-slate-200 bg-slate-50/60 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold text-slate-800 truncate">
                            {dev.name}
                          </span>
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                              dev.role === 'parent'
                                ? 'bg-indigo-100 text-indigo-700'
                                : 'bg-emerald-100 text-emerald-700'
                            }`}
                          >
                            {dev.role === 'parent' ? '부모' : '가족'}
                          </span>
                          {isMe && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-slate-200 text-slate-700">
                              현재 기기
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          최근 접속: {formatShortTime(dev.lastSeenAt || dev.approvedAt)}
                        </div>
                      </div>
                      {!isMe && (
                        <button
                          type="button"
                          disabled={loading}
                          onClick={() => void handleAction(dev, 'revoke')}
                          className="px-2.5 py-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-bold inline-flex items-center gap-1 shrink-0"
                        >
                          <Ban className="w-3.5 h-3.5" /> 차단
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Revoked Devices */}
          {revokedDevices.length > 0 && (
            <div className="space-y-1.5 pt-2 border-t border-slate-100">
              <div className="text-xs font-bold text-slate-400">
                차단된 기기 ({revokedDevices.length})
              </div>
              {revokedDevices.map((dev) => (
                <div
                  key={dev.id}
                  className="p-2 rounded-xl border border-slate-100 bg-slate-50/40 flex items-center justify-between gap-2 text-xs"
                >
                  <span className="text-slate-400 line-through truncate">{dev.name}</span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => void handleAction(dev, 'approve_member')}
                      className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-emerald-50 text-slate-600 hover:text-emerald-700 text-[11px] font-bold"
                    >
                      다시 승인
                    </button>
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => void handleAction(dev, 'reject')}
                      className="p-1 text-slate-400 hover:text-rose-600"
                      title="기록 삭제"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
};
