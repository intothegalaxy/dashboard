import React from 'react';
import { X } from 'lucide-react';

interface Time24InputProps {
  value: string; // "" or "HH:mm"
  onChange: (next: string) => void;
  allowEmpty?: boolean;
  compact?: boolean;
  ariaLabel?: string;
}

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const BASE_MINUTES = [
  '00',
  '05',
  '10',
  '15',
  '20',
  '25',
  '30',
  '35',
  '40',
  '45',
  '50',
  '55',
];

function parseHHMM(raw: string): { h: string; m: string } {
  const match = raw.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return { h: '', m: '' };
  const hNum = Math.min(23, Math.max(0, Number(match[1])));
  const mNum = Math.min(59, Math.max(0, Number(match[2])));
  return {
    h: String(hNum).padStart(2, '0'),
    m: String(mNum).padStart(2, '0'),
  };
}

export const Time24Input: React.FC<Time24InputProps> = ({
  value,
  onChange,
  allowEmpty = false,
  compact = false,
  ariaLabel,
}) => {
  const { h, m } = parseHHMM(value);

  const minuteOptions =
    m && !BASE_MINUTES.includes(m)
      ? [...BASE_MINUTES, m].sort()
      : BASE_MINUTES;

  const handleHourChange = (nextH: string) => {
    if (!nextH) {
      onChange('');
      return;
    }
    onChange(`${nextH}:${m || '00'}`);
  };

  const handleMinuteChange = (nextM: string) => {
    if (!nextM) {
      onChange('');
      return;
    }
    onChange(`${h || '09'}:${nextM}`);
  };

  return (
    <div
      className={`flex items-center rounded-xl border border-slate-200 bg-white min-w-0 w-full focus-within:ring-2 focus-within:ring-indigo-500 ${
        compact ? 'px-1.5 py-1 gap-0.5' : 'px-2 py-1.5 gap-1'
      }`}
    >
      <select
        value={h}
        onChange={(e) => handleHourChange(e.target.value)}
        aria-label={ariaLabel ? `${ariaLabel} 시` : '시 (24시간제)'}
        className={`flex-1 min-w-0 bg-transparent text-center font-bold tabular-nums text-slate-800 focus:outline-none ${
          compact ? 'text-xs py-0.5' : 'text-sm py-0.5'
        }`}
      >
        {allowEmpty && <option value="">시</option>}
        {HOURS.map((hour) => (
          <option key={hour} value={hour}>
            {hour}
          </option>
        ))}
      </select>

      <span className="text-slate-400 font-bold text-xs shrink-0">:</span>

      <select
        value={m}
        onChange={(e) => handleMinuteChange(e.target.value)}
        aria-label={ariaLabel ? `${ariaLabel} 분` : '분'}
        className={`flex-1 min-w-0 bg-transparent text-center font-bold tabular-nums text-slate-800 focus:outline-none ${
          compact ? 'text-xs py-0.5' : 'text-sm py-0.5'
        }`}
      >
        {allowEmpty && <option value="">분</option>}
        {minuteOptions.map((min) => (
          <option key={min} value={min}>
            {min}
          </option>
        ))}
      </select>

      {allowEmpty && value && (
        <button
          type="button"
          onClick={() => onChange('')}
          className="p-0.5 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 shrink-0"
          title="시간 지우기"
          aria-label="시간 지우기"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
};
