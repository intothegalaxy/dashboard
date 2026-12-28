import React, { useState } from 'react';
import { Award, CheckCircle2, Clock, Gift, Star, XCircle } from 'lucide-react';
import {
  CHILD_COLOR_THEMES,
  DashboardData,
  RewardItem,
} from '../types/dashboard';
import { calculateChildPoints, getDailyItemsForChild } from '../utils/points';
import { ChildAvatar } from './ChildAvatar';

interface RewardsViewProps {
  data: DashboardData;
  todayKey: string;
  selectedChildId: string | 'both';
  onSelectChild: (childId: string) => void;
  onRequestReward: (childId: string, reward: RewardItem) => void;
}

export const RewardsView: React.FC<RewardsViewProps> = ({
  data,
  todayKey,
  selectedChildId,
  onSelectChild,
  onRequestReward,
}) => {
  const [confirmReward, setConfirmReward] = useState<RewardItem | null>(null);

  const activeChild =
    data.children.find((c) => c.id === selectedChildId) || data.children[0];
  if (!activeChild) return null;

  const theme = CHILD_COLOR_THEMES[activeChild.color];
  const summary = calculateChildPoints(data, activeChild.id, todayKey);
  const todayDaily = getDailyItemsForChild(data, activeChild.id, todayKey);
  const todayPossiblePoints =
    todayDaily.routines.reduce((acc, r) => acc + r.template.points, 0) +
    todayDaily.tasks.reduce((acc, t) => acc + t.points, 0);
  const todayRemainingPoints = Math.max(0, todayPossiblePoints - summary.todayEarned);
  const activeRewards = data.rewards
    .filter((r) => r.active)
    .sort((a, b) => a.cost - b.cost);

  const logs = data.pointLogs
    .filter((l) => l.childId === activeChild.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const handleConfirmRequest = () => {
    if (!confirmReward) return;
    onRequestReward(activeChild.id, confirmReward);
    setConfirmReward(null);
  };

  return (
    <div className="space-y-4">
      {/* If currently in 'both' mode, show quick child picker */}
      {selectedChildId === 'both' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-3 flex items-center gap-2">
          <span className="text-xs font-semibold text-slate-500">아이 선택:</span>
          {data.children.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => onSelectChild(c.id)}
              className={`px-3 py-1 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 ${
                c.id === activeChild.id
                  ? CHILD_COLOR_THEMES[c.color].pillActive + ' border-transparent'
                  : 'bg-white border-slate-200 text-slate-600'
              }`}
            >
              <ChildAvatar child={c} size="xs" /> {c.name}
            </button>
          ))}
        </div>
      )}

      {/* Points Summary Banner */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-card p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div
              className={`w-12 h-12 rounded-2xl flex items-center justify-center ${theme.bgSoft}`}
            >
              <ChildAvatar child={activeChild} size="lg" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                {activeChild.name}의 포인트 통장
              </h2>
              <p className="text-xs text-slate-500">
                할 일을 완료하면 자동으로 포인트가 쌓이고, 원하는 보상을 신청할 수 있어요.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            <div className={`px-3 py-2 rounded-xl border ${theme.badge} text-center`}>
              <div className="text-[11px] font-medium opacity-80">사용 가능</div>
              <div className="text-lg font-extrabold">{summary.availableBalance}P</div>
            </div>
            <div className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-center">
              <div className="text-[11px] font-medium opacity-80">오늘 획득</div>
              <div className="text-lg font-extrabold">+{summary.todayEarned}P</div>
            </div>
            <div className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 text-center">
              <div className="text-[11px] font-medium opacity-80">승인 대기</div>
              <div className="text-lg font-extrabold">
                {summary.pendingRedeemPoints}P
              </div>
            </div>
          </div>
        </div>

        {todayDaily.totalCount > 0 && (
          <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-600 font-medium">
              오늘 할 일 진행: <b>{todayDaily.completedCount}/{todayDaily.totalCount}</b> 완료 (오늘 <b>+{summary.todayEarned}P</b> / 최대 {todayPossiblePoints}P)
            </span>
            {todayRemainingPoints > 0 ? (
              <span className={`font-bold ${theme.text}`}>
                남은 할 일 완료 시 +{todayRemainingPoints}P 더 받을 수 있어요!
              </span>
            ) : (
              <span className="font-bold text-emerald-600">
                🎉 오늘 포인트를 모두 받았어요!
              </span>
            )}
          </div>
        )}
      </div>

      {/* Rewards Catalog */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-card p-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
            <Gift className="w-4 h-4 text-amber-500" />
            보상 목록
          </h3>
          <span className="text-xs text-slate-400">
            신청하면 부모님 확인 후 사용돼요
          </span>
        </div>

        {activeRewards.length === 0 ? (
          <p className="text-xs text-slate-400 py-8 text-center">
            등록된 보상이 없습니다. 부모 모드에서 보상을 추가해 보세요.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {activeRewards.map((reward) => {
              const canAfford = summary.availableBalance >= reward.cost;
              const pct = Math.min(
                100,
                Math.max(0, Math.round((summary.availableBalance / reward.cost) * 100))
              );
              return (
                <div
                  key={reward.id}
                  className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 ${
                    canAfford
                      ? 'border-amber-300 bg-amber-50/30'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-2xl">{reward.emoji}</span>
                      <span className="text-xs font-extrabold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                        {reward.cost}P
                      </span>
                    </div>
                    <h4 className="text-sm font-bold text-slate-900">
                      {reward.title}
                    </h4>
                    {reward.description && (
                      <p className="text-xs text-slate-500 mt-1">
                        {reward.description}
                      </p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          canAfford ? 'bg-amber-500' : theme.progress
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <button
                      type="button"
                      disabled={!canAfford}
                      onClick={() => setConfirmReward(reward)}
                      className={`w-full py-2 rounded-xl text-xs font-bold transition-colors ${
                        canAfford
                          ? `${theme.bg} text-white hover:opacity-95`
                          : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                      }`}
                    >
                      {canAfford
                        ? '보상 신청하기'
                        : `${reward.cost - summary.availableBalance}P 더 필요`}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Point Logs */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-card p-4">
        <h3 className="text-sm font-bold text-slate-800 flex items-center gap-1.5 mb-3">
          <Award className="w-4 h-4 text-slate-400" />
          포인트 보너스 · 보상 사용 내역
        </h3>

        {logs.length === 0 ? (
          <p className="text-xs text-slate-400 py-6 text-center">
            아직 보너스나 보상 신청 내역이 없습니다.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {logs.slice(0, 20).map((log) => (
              <div
                key={log.id}
                className="py-2.5 flex items-center justify-between gap-3 text-sm"
              >
                <div className="min-w-0">
                  <div className="font-medium text-slate-800 flex items-center gap-1.5 flex-wrap">
                    <span>{log.reason}</span>
                    {log.type === 'redeem' && log.status === 'pending' && (
                      <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                        <Clock className="w-3 h-3" /> 부모 승인 대기
                      </span>
                    )}
                    {log.type === 'redeem' && log.status === 'approved' && (
                      <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700">
                        <CheckCircle2 className="w-3 h-3" /> 승인 완료
                      </span>
                    )}
                    {log.type === 'redeem' && log.status === 'rejected' && (
                      <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-500">
                        <XCircle className="w-3 h-3" /> 취소됨
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    {new Date(log.createdAt).toLocaleString('ko-KR', {
                      month: 'numeric',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </div>
                </div>
                <span
                  className={`text-sm font-bold shrink-0 ${
                    log.status === 'rejected'
                      ? 'text-slate-400 line-through'
                      : log.delta >= 0
                        ? 'text-emerald-600'
                        : 'text-rose-600'
                  }`}
                >
                  {log.delta >= 0 ? `+${log.delta}P` : `${log.delta}P`}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Confirm Request Modal */}
      {confirmReward && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-xl space-y-4">
            <div className="flex items-center gap-2.5">
              <span className="text-3xl">{confirmReward.emoji}</span>
              <div>
                <h4 className="text-base font-bold text-slate-900">
                  보상을 신청할까요?
                </h4>
                <p className="text-xs text-slate-500">{confirmReward.title}</p>
              </div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 text-xs text-slate-600 flex items-center justify-between">
              <span className="inline-flex items-center gap-1">
                <Star className="w-3.5 h-3.5 text-amber-500" /> 필요 포인트
              </span>
              <span className="font-bold text-slate-900">
                -{confirmReward.cost}P (남는 포인트: {summary.availableBalance - confirmReward.cost}P)
              </span>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmReward(null)}
                className="flex-1 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600"
              >
                취소
              </button>
              <button
                type="button"
                onClick={handleConfirmRequest}
                className={`flex-1 py-2.5 rounded-xl text-sm font-bold text-white ${theme.bg}`}
              >
                신청하기
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
