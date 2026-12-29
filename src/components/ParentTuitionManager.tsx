import React, { useMemo, useState } from 'react';
import {
  Building2,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Pencil,
  PenLine,
  Plus,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import {
  CHILD_COLOR_THEMES,
  DashboardData,
  TuitionPayment,
} from '../types/dashboard';
import { DAY_LABELS, getDayOfWeek } from '../utils/date';
import { ChildAvatar } from './ChildAvatar';

type PeriodMode = 'month' | 'year' | 'all';

interface ParentTuitionManagerProps {
  data: DashboardData;
  todayKey: string;
  onNotice: (msg: string) => void;
  onAddTuitionPayment: (
    input: Omit<TuitionPayment, 'id' | 'createdAt' | 'updatedAt'>
  ) => void;
  onUpdateTuitionPayment: (payment: TuitionPayment) => void;
  onDeleteTuitionPayment: (id: string) => void;
}

function formatWon(amount: number): string {
  return `${Math.round(amount).toLocaleString('ko-KR')}원`;
}

function formatAmountInput(digits: string): string {
  const clean = digits.replace(/[^\d]/g, '');
  if (!clean) return '';
  return Number(clean).toLocaleString('ko-KR');
}

function parseAmountInput(formatted: string): number {
  const clean = formatted.replace(/[^\d]/g, '');
  return clean ? Number(clean) : 0;
}

function formatPaidDateLabel(dateKey: string): string {
  const parts = dateKey.split('-');
  if (parts.length !== 3) return dateKey;
  const dow = getDayOfWeek(dateKey);
  return `${parts[0]}.${parts[1]}.${parts[2]} (${DAY_LABELS[dow]})`;
}

function shiftMonth(yearMonth: string, delta: number): string {
  const [y, m] = yearMonth.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  const ny = d.getFullYear();
  const nm = String(d.getMonth() + 1).padStart(2, '0');
  return `${ny}-${nm}`;
}

export const ParentTuitionManager: React.FC<ParentTuitionManagerProps> = ({
  data,
  todayKey,
  onNotice,
  onAddTuitionPayment,
  onUpdateTuitionPayment,
  onDeleteTuitionPayment,
}) => {
  const currentMonthKey = todayKey.slice(0, 7); // YYYY-MM
  const currentYear = todayKey.slice(0, 4); // YYYY

  const [childFilter, setChildFilter] = useState<string>('all');
  const [periodMode, setPeriodMode] = useState<PeriodMode>('month');
  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonthKey);
  const [selectedYear, setSelectedYear] = useState<string>(currentYear);
  const [selectedAcademy, setSelectedAcademy] = useState<string>('all');

  // Input / Edit form state
  const [showForm, setShowForm] = useState(false);
  const [editingPayment, setEditingPayment] = useState<TuitionPayment | null>(null);
  const [formChildId, setFormChildId] = useState<string>(
    data.children[0]?.id || 'child_1'
  );
  const [formAcademy, setFormAcademy] = useState('');
  const [formAmountStr, setFormAmountStr] = useState('');
  const [formPaidDate, setFormPaidDate] = useState(todayKey);
  const [formMemo, setFormMemo] = useState('');
  const [autoFilledHint, setAutoFilledHint] = useState<string | null>(null);

  const payments = data.tuitionPayments || [];

  // Sort all payments newest-first once
  const sortedAllPayments = useMemo(() => {
    return [...payments].sort((a, b) => {
      if (a.paidDate !== b.paidDate) return b.paidDate.localeCompare(a.paidDate);
      if (a.createdAt !== b.createdAt) return b.createdAt.localeCompare(a.createdAt);
      return b.updatedAt.localeCompare(a.updatedAt);
    });
  }, [payments]);

  // Known academies from history (most recent first, with last amount per child & overall)
  const academyHistory = useMemo(() => {
    const map = new Map<
      string,
      {
        name: string;
        lastAmount: number;
        lastAmountByChild: Record<string, number>;
        count: number;
        childrenUsed: Set<string>;
      }
    >();

    for (const p of sortedAllPayments) {
      const name = p.academyName.trim();
      if (!name) continue;
      const existing = map.get(name);
      if (!existing) {
        map.set(name, {
          name,
          lastAmount: p.amount,
          lastAmountByChild: { [p.childId]: p.amount },
          count: 1,
          childrenUsed: new Set([p.childId]),
        });
      } else {
        existing.count += 1;
        existing.childrenUsed.add(p.childId);
        if (existing.lastAmountByChild[p.childId] === undefined) {
          existing.lastAmountByChild[p.childId] = p.amount;
        }
      }
    }

    return Array.from(map.values());
  }, [sortedAllPayments]);

  // Suggestions for the input form: history first (matching selected child prioritized),
  // plus timetable academy/exercise titles as secondary suggestions
  const formAcademySuggestions = useMemo(() => {
    const historyForChild = academyHistory.filter((a) =>
      a.childrenUsed.has(formChildId)
    );
    const historyOthers = academyHistory.filter(
      (a) => !a.childrenUsed.has(formChildId)
    );
    const orderedHistory = [...historyForChild, ...historyOthers];
    const seen = new Set(orderedHistory.map((a) => a.name));

    const timetableSuggestions: { name: string; amount?: number; fromHistory: boolean }[] =
      [];
    for (const slot of data.timetable) {
      if (slot.category !== 'academy' && slot.category !== 'exercise') continue;
      if (slot.childId !== 'all' && slot.childId !== formChildId) continue;
      const title = slot.title.trim();
      if (!title || seen.has(title)) continue;
      seen.add(title);
      timetableSuggestions.push({ name: title, fromHistory: false });
    }

    return [
      ...orderedHistory.map((h) => ({
        name: h.name,
        amount: h.lastAmountByChild[formChildId] ?? h.lastAmount,
        fromHistory: true,
      })),
      ...timetableSuggestions,
    ];
  }, [academyHistory, data.timetable, formChildId]);

  // Payments filtered by child + period (before academy filter)
  const childPayments = useMemo(() => {
    if (childFilter === 'all') return sortedAllPayments;
    return sortedAllPayments.filter((p) => p.childId === childFilter);
  }, [sortedAllPayments, childFilter]);

  const periodPayments = useMemo(() => {
    if (periodMode === 'all') return childPayments;
    if (periodMode === 'month') {
      return childPayments.filter((p) => p.paidDate.startsWith(selectedMonth));
    }
    return childPayments.filter((p) => p.paidDate.startsWith(`${selectedYear}-`));
  }, [childPayments, periodMode, selectedMonth, selectedYear]);

  // Per-academy totals for the active child + period
  const academyBreakdown = useMemo(() => {
    const map = new Map<string, { name: string; total: number; count: number }>();
    for (const p of periodPayments) {
      const name = p.academyName.trim();
      const prev = map.get(name);
      if (prev) {
        prev.total += p.amount;
        prev.count += 1;
      } else {
        map.set(name, { name, total: p.amount, count: 1 });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [periodPayments]);

  // Also list all academies ever entered for this child so the user can filter across periods
  const allChildAcademies = useMemo(() => {
    const set = new Set<string>();
    for (const p of childPayments) {
      const n = p.academyName.trim();
      if (n) set.add(n);
    }
    return Array.from(set);
  }, [childPayments]);

  // Final filtered list shown below (newest first)
  const visiblePayments = useMemo(() => {
    if (selectedAcademy === 'all') return periodPayments;
    return periodPayments.filter((p) => p.academyName.trim() === selectedAcademy);
  }, [periodPayments, selectedAcademy]);

  const totalAmount = useMemo(
    () => visiblePayments.reduce((sum, p) => sum + p.amount, 0),
    [visiblePayments]
  );

  // Per-child split when viewing 'all' children
  const perChildTotals = useMemo(() => {
    if (childFilter !== 'all') return [];
    return data.children.map((child) => {
      const sum = visiblePayments
        .filter((p) => p.childId === child.id)
        .reduce((acc, p) => acc + p.amount, 0);
      return { child, total: sum };
    });
  }, [childFilter, data.children, visiblePayments]);

  // Monthly breakdown when in Year mode (respecting active academy filter too)
  const monthlyBreakdownInYear = useMemo(() => {
    if (periodMode !== 'year') return [];
    const map = new Map<string, { monthKey: string; monthNum: number; total: number; count: number }>();
    for (const p of visiblePayments) {
      const mk = p.paidDate.slice(0, 7);
      const monthNum = Number(mk.slice(5, 7));
      const prev = map.get(mk);
      if (prev) {
        prev.total += p.amount;
        prev.count += 1;
      } else {
        map.set(mk, { monthKey: mk, monthNum, total: p.amount, count: 1 });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.monthKey.localeCompare(a.monthKey));
  }, [periodMode, visiblePayments]);

  const openNewForm = () => {
    setEditingPayment(null);
    setFormChildId(
      childFilter !== 'all' ? childFilter : data.children[0]?.id || 'child_1'
    );
    setFormAcademy(selectedAcademy !== 'all' ? selectedAcademy : '');
    if (selectedAcademy !== 'all') {
      const hist = academyHistory.find((a) => a.name === selectedAcademy);
      const targetChild =
        childFilter !== 'all' ? childFilter : data.children[0]?.id || 'child_1';
      const recentAmt = hist
        ? hist.lastAmountByChild[targetChild] ?? hist.lastAmount
        : undefined;
      setFormAmountStr(recentAmt ? formatAmountInput(String(recentAmt)) : '');
      setAutoFilledHint(recentAmt ? '최근 납부 금액이 자동 입력되었어요' : null);
    } else {
      setFormAmountStr('');
      setAutoFilledHint(null);
    }
    setFormPaidDate(todayKey);
    setFormMemo('');
    setShowForm(true);
  };

  const openEditForm = (payment: TuitionPayment) => {
    setEditingPayment(payment);
    setFormChildId(payment.childId);
    setFormAcademy(payment.academyName);
    setFormAmountStr(formatAmountInput(String(payment.amount)));
    setFormPaidDate(payment.paidDate);
    setFormMemo(payment.memo || '');
    setAutoFilledHint(null);
    setShowForm(true);
  };

  const handleSelectAcademySuggestion = (
    name: string,
    suggestedAmount?: number,
    targetChildId = formChildId
  ) => {
    setFormAcademy(name);
    if (suggestedAmount && suggestedAmount > 0) {
      setFormAmountStr(formatAmountInput(String(suggestedAmount)));
      setAutoFilledHint(`"${name}" 최근 납부 금액(${formatWon(suggestedAmount)}) 자동 입력`);
    } else {
      const hist = academyHistory.find((h) => h.name === name);
      if (hist) {
        const amt = hist.lastAmountByChild[targetChildId] ?? hist.lastAmount;
        setFormAmountStr(formatAmountInput(String(amt)));
        setAutoFilledHint(`"${name}" 최근 납부 금액(${formatWon(amt)}) 자동 입력`);
      } else {
        setAutoFilledHint(null);
      }
    }
  };

  const handleAcademyInputChange = (val: string) => {
    setFormAcademy(val);
    setAutoFilledHint(null);
    const trimmed = val.trim();
    if (!trimmed) return;
    // Exact match against previously entered academy -> auto-fill recent amount if empty
    const hist = academyHistory.find((h) => h.name === trimmed);
    if (hist && !formAmountStr.trim()) {
      const amt = hist.lastAmountByChild[formChildId] ?? hist.lastAmount;
      setFormAmountStr(formatAmountInput(String(amt)));
      setAutoFilledHint(`"${trimmed}" 최근 납부 금액(${formatWon(amt)}) 자동 입력`);
    }
  };

  const handleFormChildChange = (nextChildId: string) => {
    setFormChildId(nextChildId);
    const trimmed = formAcademy.trim();
    if (trimmed && !editingPayment) {
      const hist = academyHistory.find((h) => h.name === trimmed);
      const childAmt = hist?.lastAmountByChild[nextChildId];
      if (childAmt) {
        setFormAmountStr(formatAmountInput(String(childAmt)));
        setAutoFilledHint(`"${trimmed}" 최근 납부 금액(${formatWon(childAmt)}) 자동 입력`);
      }
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const academyName = formAcademy.trim();
    const amount = parseAmountInput(formAmountStr);
    if (!academyName) {
      onNotice('학원 이름을 입력해 주세요.');
      return;
    }
    if (!amount || amount <= 0) {
      onNotice('금액을 1원 이상 입력해 주세요.');
      return;
    }
    if (!formPaidDate) {
      onNotice('결제일을 선택해 주세요.');
      return;
    }

    if (editingPayment) {
      onUpdateTuitionPayment({
        ...editingPayment,
        childId: formChildId,
        academyName,
        amount,
        paidDate: formPaidDate,
        memo: formMemo.trim() || undefined,
      });
      onNotice('수업료 납부내역이 수정되었습니다.');
    } else {
      onAddTuitionPayment({
        childId: formChildId,
        academyName,
        amount,
        paidDate: formPaidDate,
        memo: formMemo.trim() || undefined,
      });
      onNotice(`${academyName} ${formatWon(amount)} 저장되었습니다.`);
    }

    // Ensure the saved payment is immediately visible in the active period
    if (periodMode === 'month') {
      setSelectedMonth(formPaidDate.slice(0, 7));
    } else if (periodMode === 'year') {
      setSelectedYear(formPaidDate.slice(0, 4));
    }
    if (childFilter !== 'all' && childFilter !== formChildId) {
      setChildFilter('all');
    }
    if (selectedAcademy !== 'all' && selectedAcademy !== academyName) {
      setSelectedAcademy('all');
    }

    setEditingPayment(null);
    setShowForm(false);
    setAutoFilledHint(null);
  };

  const handleDelete = (payment: TuitionPayment) => {
    const childName =
      data.children.find((c) => c.id === payment.childId)?.name || '아이';
    const ok = window.confirm(
      `${childName} · ${payment.academyName} (${formatWon(payment.amount)}) 내역을 삭제할까요?`
    );
    if (!ok) return;
    onDeleteTuitionPayment(payment.id);
    if (editingPayment?.id === payment.id) {
      setEditingPayment(null);
      setShowForm(false);
    }
    onNotice('납부내역이 삭제되었습니다.');
  };

  const handleChildFilterChange = (nextId: string) => {
    setChildFilter(nextId);
    if (selectedAcademy !== 'all') {
      const existsForNext = sortedAllPayments.some(
        (p) =>
          (nextId === 'all' || p.childId === nextId) &&
          p.academyName.trim() === selectedAcademy
      );
      if (!existsForNext) {
        setSelectedAcademy('all');
      }
    }
  };

  const periodTitleLabel =
    periodMode === 'month'
      ? `${selectedMonth.slice(0, 4)}년 ${Number(selectedMonth.slice(5, 7))}월`
      : periodMode === 'year'
        ? `${selectedYear}년`
        : '전체 기간';

  const activeChildLabel =
    childFilter === 'all'
      ? '전체'
      : data.children.find((c) => c.id === childFilter)?.name || '아이';

  return (
    <div className="space-y-4">
      {/* 1. Top Filter Bar: 전체 / 후니 / 효니 + 입력 아이콘 버튼 */}
      <section className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-card flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          <button
            type="button"
            onClick={() => handleChildFilterChange('all')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold border shrink-0 transition-colors ${
              childFilter === 'all'
                ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            전체
          </button>
          {data.children.map((child) => {
            const active = childFilter === child.id;
            const theme = CHILD_COLOR_THEMES[child.color];
            return (
              <button
                key={child.id}
                type="button"
                onClick={() => handleChildFilterChange(child.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 border shrink-0 transition-colors ${
                  active
                    ? `${theme.pillActive} border-transparent`
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <ChildAvatar child={child} size="sm" />
                <span>{child.name}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => (showForm && !editingPayment ? setShowForm(false) : openNewForm())}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 shrink-0 transition-colors ${
            showForm && !editingPayment
              ? 'bg-slate-200 text-slate-700 hover:bg-slate-300'
              : 'bg-indigo-600 text-white hover:bg-indigo-700 shadow-sm'
          }`}
        >
          {showForm && !editingPayment ? (
            <>
              <X className="w-4 h-4" />
              닫기
            </>
          ) : (
            <>
              <PenLine className="w-4 h-4" />
              수업료 입력
            </>
          )}
        </button>
      </section>

      {/* 2. Collapsible Input / Edit Form */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-white rounded-2xl border-2 border-indigo-200 p-4 shadow-card space-y-3.5 overflow-hidden"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <Wallet className="w-4 h-4 text-indigo-600" />
              {editingPayment ? '수업료 내역 수정' : '수업료 납부 입력'}
            </h2>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditingPayment(null);
              }}
              className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
              aria-label="입력창 닫기"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Child selector inside form */}
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              아이 선택
            </label>
            <div className="grid grid-cols-2 gap-2">
              {data.children.map((child) => {
                const active = formChildId === child.id;
                const theme = CHILD_COLOR_THEMES[child.color];
                return (
                  <button
                    key={child.id}
                    type="button"
                    onClick={() => handleFormChildChange(child.id)}
                    className={`p-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition-colors ${
                      active
                        ? `${theme.pillActive} border-transparent`
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <ChildAvatar child={child} size="sm" />
                    <span>{child.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Academy Name + Auto-fill chips */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-600">
              학원 이름
            </label>
            <input
              type="text"
              list="tuition-academy-suggestions"
              value={formAcademy}
              onChange={(e) => handleAcademyInputChange(e.target.value)}
              placeholder="예: 영어학원, 수학학원, 태권도"
              className="w-full min-w-0 rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <datalist id="tuition-academy-suggestions">
              {formAcademySuggestions.map((s) => (
                <option key={s.name} value={s.name} />
              ))}
            </datalist>

            {formAcademySuggestions.length > 0 && (
              <div className="space-y-1">
                <div className="text-[11px] font-medium text-slate-400">
                  등록된 학원 빠르게 선택 (누르면 이름·최근 금액 자동 입력)
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {formAcademySuggestions.slice(0, 12).map((item) => {
                    const selected = formAcademy.trim() === item.name;
                    return (
                      <button
                        key={item.name}
                        type="button"
                        onClick={() =>
                          handleSelectAcademySuggestion(item.name, item.amount)
                        }
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors ${
                          selected
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : item.fromHistory
                              ? 'bg-indigo-50/70 text-indigo-700 border-indigo-200 hover:bg-indigo-100'
                              : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {item.name}
                        {item.amount ? (
                          <span className="ml-1 opacity-75 text-[11px]">
                            {Math.round(item.amount / 10000) >= 1 &&
                            item.amount % 10000 === 0
                              ? `${item.amount / 10000}만`
                              : formatWon(item.amount)}
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Amount & Paid Date */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="min-w-0">
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                금액
              </label>
              <div className="relative">
                <input
                  type="text"
                  inputMode="numeric"
                  value={formAmountStr}
                  onChange={(e) => {
                    setFormAmountStr(formatAmountInput(e.target.value));
                    setAutoFilledHint(null);
                  }}
                  placeholder="예: 180,000"
                  className="w-full min-w-0 rounded-xl border border-slate-200 pl-3 pr-9 py-2.5 text-sm font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                  원
                </span>
              </div>
              {autoFilledHint && (
                <p className="text-[11px] font-medium text-emerald-600 mt-1">
                  ✓ {autoFilledHint}
                </p>
              )}
            </div>

            <div className="min-w-0">
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                결제일
              </label>
              <input
                type="date"
                value={formPaidDate}
                onChange={(e) => setFormPaidDate(e.target.value)}
                className="w-full min-w-0 rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          {/* Optional memo */}
          <div className="min-w-0">
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              메모 (선택)
            </label>
            <input
              type="text"
              value={formMemo}
              onChange={(e) => setFormMemo(e.target.value)}
              placeholder="예: 1월분, 교재비 포함, 카드결제"
              className="w-full min-w-0 rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditingPayment(null);
              }}
              className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50"
            >
              취소
            </button>
            <button
              type="submit"
              className="flex-1 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold shadow-sm"
            >
              {editingPayment ? '수정 저장' : '납부내역 저장'}
            </button>
          </div>
        </form>
      )}

      {/* 3. Summary Section: 월별 / 년도별 / 전체 합계 + 학원 이름별 합계 */}
      <section className="bg-white rounded-2xl border border-slate-200 p-4 shadow-card space-y-4">
        {/* Period mode switch + Date navigator */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex bg-slate-100 p-1 rounded-xl">
            {(
              [
                { id: 'month', label: '월별 합계' },
                { id: 'year', label: '년도별 합계' },
                { id: 'all', label: '전체 기간' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPeriodMode(opt.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  periodMode === opt.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {periodMode === 'month' && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedMonth((m) => shiftMonth(m, -1))}
                className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                aria-label="이전 달"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-sm font-extrabold text-slate-800 min-w-[96px] text-center tabular-nums">
                {selectedMonth.slice(0, 4)}년 {Number(selectedMonth.slice(5, 7))}월
              </span>
              <button
                type="button"
                onClick={() => setSelectedMonth((m) => shiftMonth(m, 1))}
                className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                aria-label="다음 달"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              {selectedMonth !== currentMonthKey && (
                <button
                  type="button"
                  onClick={() => setSelectedMonth(currentMonthKey)}
                  className="px-2 py-1 rounded-lg bg-slate-100 text-[11px] font-bold text-slate-600 hover:bg-slate-200"
                >
                  이번 달
                </button>
              )}
            </div>
          )}

          {periodMode === 'year' && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedYear((y) => String(Number(y) - 1))}
                className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                aria-label="이전 년도"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-sm font-extrabold text-slate-800 min-w-[72px] text-center tabular-nums">
                {selectedYear}년
              </span>
              <button
                type="button"
                onClick={() => setSelectedYear((y) => String(Number(y) + 1))}
                className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                aria-label="다음 년도"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              {selectedYear !== currentYear && (
                <button
                  type="button"
                  onClick={() => setSelectedYear(currentYear)}
                  className="px-2 py-1 rounded-lg bg-slate-100 text-[11px] font-bold text-slate-600 hover:bg-slate-200"
                >
                  올해
                </button>
              )}
            </div>
          )}
        </div>

        {/* Total Banner */}
        <div className="rounded-2xl bg-gradient-to-br from-indigo-50 via-white to-slate-50 border border-indigo-100 p-4">
          <div className="flex items-start justify-between gap-2 flex-wrap">
            <div>
              <div className="text-xs font-semibold text-slate-500 flex items-center gap-1.5 flex-wrap">
                <span>{periodTitleLabel}</span>
                <span>·</span>
                <span className="text-slate-700 font-bold">{activeChildLabel}</span>
                {selectedAcademy !== 'all' && (
                  <>
                    <span>·</span>
                    <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700 font-bold">
                      {selectedAcademy}
                    </span>
                  </>
                )}
              </div>
              <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1 tabular-nums">
                {formatWon(totalAmount)}
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-white border border-slate-200 text-xs font-bold text-slate-600">
              총 {visiblePayments.length}건
            </span>
          </div>

          {childFilter === 'all' && visiblePayments.length > 0 && (
            <div className="mt-3 pt-2.5 border-t border-indigo-100/80 flex flex-wrap gap-3">
              {perChildTotals.map(({ child, total }) => (
                <div
                  key={child.id}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600"
                >
                  <ChildAvatar child={child} size="xs" />
                  <span>{child.name}</span>
                  <span className="font-extrabold text-slate-800 tabular-nums">
                    {formatWon(total)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Yearly -> Monthly Breakdown */}
        {periodMode === 'year' && monthlyBreakdownInYear.length > 0 && (
          <div className="space-y-2">
            <div className="text-xs font-bold text-slate-600 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-slate-400" />
              {selectedYear}년 월별 합계 (누르면 해당 월 상세 보기)
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
              {monthlyBreakdownInYear.map((m) => (
                <button
                  key={m.monthKey}
                  type="button"
                  onClick={() => {
                    setSelectedMonth(m.monthKey);
                    setPeriodMode('month');
                  }}
                  className="p-2.5 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-indigo-50/60 hover:border-indigo-200 text-left transition-colors"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-700">{m.monthNum}월</span>
                    <span className="text-[11px] text-slate-400">{m.count}건</span>
                  </div>
                  <div className="text-sm font-extrabold text-slate-900 mt-0.5 tabular-nums">
                    {formatWon(m.total)}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Academy Breakdown & Filter */}
        {(academyBreakdown.length > 0 || allChildAcademies.length > 0) && (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-bold text-slate-600 flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-slate-400" />
                학원별 합계 (누르면 해당 학원만 보기)
              </div>
              {selectedAcademy !== 'all' && (
                <button
                  type="button"
                  onClick={() => setSelectedAcademy('all')}
                  className="text-[11px] font-bold text-indigo-600 hover:underline"
                >
                  필터 해제
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedAcademy('all')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                  selectedAcademy === 'all'
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                전체 학원
                <span className="ml-1.5 opacity-80 tabular-nums">
                  {formatWon(periodPayments.reduce((s, p) => s + p.amount, 0))}
                </span>
              </button>

              {academyBreakdown.map((ac) => {
                const active = selectedAcademy === ac.name;
                return (
                  <button
                    key={ac.name}
                    type="button"
                    onClick={() =>
                      setSelectedAcademy((prev) => (prev === ac.name ? 'all' : ac.name))
                    }
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                      active
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-indigo-50/70 hover:border-indigo-200'
                    }`}
                  >
                    <span>{ac.name}</span>
                    <span
                      className={`ml-1.5 tabular-nums ${
                        active ? 'text-indigo-100' : 'text-indigo-700'
                      }`}
                    >
                      {formatWon(ac.total)}
                    </span>
                    <span
                      className={`ml-1 text-[10px] ${
                        active ? 'text-indigo-200' : 'text-slate-400'
                      }`}
                    >
                      ({ac.count})
                    </span>
                  </button>
                );
              })}

              {/* Academies from other periods so user can jump/filter even if 0 in current month */}
              {allChildAcademies
                .filter((name) => !academyBreakdown.some((b) => b.name === name))
                .map((name) => {
                  const active = selectedAcademy === name;
                  return (
                    <button
                      key={name}
                      type="button"
                      onClick={() =>
                        setSelectedAcademy((prev) => (prev === name ? 'all' : name))
                      }
                      className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                        active
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-white border-dashed border-slate-200 text-slate-400 hover:text-slate-600 hover:border-slate-300'
                      }`}
                    >
                      {name} (0원)
                    </button>
                  );
                })}
            </div>
          </div>
        )}
      </section>

      {/* 4. Payment History List (Newest First) */}
      <section className="bg-white rounded-2xl border border-slate-200 p-4 shadow-card space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-800">
            납부내역 (최신순 · {visiblePayments.length}건)
          </h3>
          {selectedAcademy !== 'all' && periodMode !== 'all' && (
            <button
              type="button"
              onClick={() => setPeriodMode('all')}
              className="text-xs font-bold text-indigo-600 hover:underline"
            >
              “{selectedAcademy}” 전체 기간 보기
            </button>
          )}
        </div>

        {visiblePayments.length === 0 ? (
          <div className="py-10 text-center space-y-2.5">
            <p className="text-sm text-slate-400">
              {payments.length === 0
                ? '아직 등록된 수업료 납부내역이 없습니다.'
                : '선택한 조건에 해당하는 납부내역이 없습니다.'}
            </p>
            {!showForm && (
              <button
                type="button"
                onClick={openNewForm}
                className="px-3.5 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                수업료 입력하기
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-2">
            {visiblePayments.map((payment) => {
              const child = data.children.find((c) => c.id === payment.childId);
              const theme = child ? CHILD_COLOR_THEMES[child.color] : null;
              return (
                <div
                  key={payment.id}
                  className="p-3 rounded-xl border border-slate-200 bg-slate-50/40 hover:bg-slate-50 flex items-center justify-between gap-3 transition-colors"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-bold border shrink-0 ${
                          theme ? theme.badge : 'bg-slate-100 text-slate-700 border-slate-200'
                        }`}
                      >
                        <ChildAvatar child={child} size="xs" />
                        <span>{child?.name || '아이'}</span>
                      </span>
                      <span className="text-sm font-bold text-slate-900 truncate">
                        {payment.academyName}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-slate-500 flex-wrap">
                      <span className="tabular-nums">
                        {formatPaidDateLabel(payment.paidDate)}
                      </span>
                      {payment.memo && (
                        <span className="text-slate-400 truncate">· {payment.memo}</span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-sm sm:text-base font-extrabold text-slate-900 tabular-nums mr-1">
                      {formatWon(payment.amount)}
                    </span>
                    <button
                      type="button"
                      onClick={() => openEditForm(payment)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50"
                      title="수정"
                      aria-label="수정"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(payment)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                      title="삭제"
                      aria-label="삭제"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
