import React, { useState } from 'react';
import { Delete, Lock, X } from 'lucide-react';

interface PinModalProps {
  expectedPin: string;
  onSuccess: () => void;
  onClose: () => void;
}

export const PinModal: React.FC<PinModalProps> = ({
  expectedPin,
  onSuccess,
  onClose,
}) => {
  const [digits, setDigits] = useState('');
  const [error, setError] = useState(false);
  const pinLength = expectedPin.length || 6;

  const pressDigit = (d: string) => {
    if (digits.length >= pinLength) return;
    const next = digits + d;
    setDigits(next);
    setError(false);
    if (next.length === pinLength) {
      if (next === expectedPin) {
        onSuccess();
      } else {
        setError(true);
        window.setTimeout(() => {
          setDigits('');
        }, 450);
      }
    }
  };

  const backspace = () => {
    setDigits((prev) => prev.slice(0, -1));
    setError(false);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-xs w-full p-6 shadow-2xl relative">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 p-1.5 rounded-full text-slate-400 hover:bg-slate-100"
          aria-label="닫기"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="text-center mb-5">
          <div className="w-11 h-11 rounded-2xl bg-slate-100 text-slate-700 flex items-center justify-center mx-auto mb-2.5">
            <Lock className="w-5 h-5" />
          </div>
          <h3 className="text-base font-bold text-slate-900">부모 모드 PIN 입력</h3>
          <p className="text-xs text-slate-500 mt-1">
            {expectedPin === '000000'
              ? '초기 비밀번호는 000000 입니다'
              : `${pinLength}자리 비밀번호를 입력해 주세요`}
          </p>
        </div>

        {/* PIN dots */}
        <div className="flex items-center justify-center gap-2.5 mb-5">
          {Array.from({ length: pinLength }).map((_, idx) => (
            <div
              key={idx}
              className={`w-3.5 h-3.5 rounded-full transition-colors ${
                error
                  ? 'bg-rose-500'
                  : idx < digits.length
                    ? 'bg-indigo-600'
                    : 'bg-slate-200'
              }`}
            />
          ))}
        </div>

        {error && (
          <p className="text-center text-xs font-semibold text-rose-600 -mt-2 mb-3">
            PIN이 일치하지 않습니다
          </p>
        )}

        {/* Keypad */}
        <div className="grid grid-cols-3 gap-2.5">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((num) => (
            <button
              key={num}
              type="button"
              onClick={() => pressDigit(num)}
              className="h-12 rounded-2xl bg-slate-50 hover:bg-slate-100 active:bg-slate-200 text-lg font-bold text-slate-800 transition-colors"
            >
              {num}
            </button>
          ))}
          <div />
          <button
            type="button"
            onClick={() => pressDigit('0')}
            className="h-12 rounded-2xl bg-slate-50 hover:bg-slate-100 active:bg-slate-200 text-lg font-bold text-slate-800 transition-colors"
          >
            0
          </button>
          <button
            type="button"
            onClick={backspace}
            className="h-12 rounded-2xl bg-slate-50 hover:bg-slate-100 active:bg-slate-200 flex items-center justify-center text-slate-600"
            aria-label="지우기"
          >
            <Delete className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
};
