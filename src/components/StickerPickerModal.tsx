import React, { useState } from 'react';
import { ImagePlus, Sticker, X } from 'lucide-react';
import {
  CustomSticker,
  PlacedSticker,
  StickerFolder,
} from '../types/dashboard';
import { formatKoreanDate } from '../utils/date';

interface StickerPickerModalProps {
  title: string;
  dateKey: string;
  folders: StickerFolder[];
  stickers: CustomSticker[];
  placedOnDate: PlacedSticker[];
  onPlace: (stickerId: string) => void;
  onRemovePlaced: (placedId: string) => void;
  onClose: () => void;
}

export const StickerPickerModal: React.FC<StickerPickerModalProps> = ({
  title,
  dateKey,
  folders,
  stickers,
  placedOnDate,
  onPlace,
  onRemovePlaced,
  onClose,
}) => {
  const [selectedFolder, setSelectedFolder] = useState<string>('all');
  const stickerMap = new Map(stickers.map((s) => [s.id, s]));

  const hasUncategorized = stickers.some((s) => !s.folderId);
  const filteredStickers = stickers.filter((s) => {
    if (selectedFolder === 'all') return true;
    if (selectedFolder === 'uncategorized') return !s.folderId;
    return s.folderId === selectedFolder;
  });

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-3xl max-w-md w-full p-5 shadow-2xl space-y-4 max-h-[85vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-1.5">
              <Sticker className="w-4 h-4 text-indigo-600" />
              {title}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {formatKoreanDate(dateKey)} · 눌러서 바로 붙이거나 떼어낼 수 있어요
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full text-slate-400 hover:bg-slate-100"
            aria-label="닫기"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Currently placed stickers on this date */}
        {placedOnDate.length > 0 && (
          <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
            <div className="text-[11px] font-bold text-slate-500">
              붙어있는 스티커 ({placedOnDate.length}) — 눌러서 떼기
            </div>
            <div className="flex flex-wrap gap-2">
              {placedOnDate.map((placed) => {
                const st = stickerMap.get(placed.stickerId);
                if (!st) return null;
                return (
                  <button
                    key={placed.id}
                    type="button"
                    onClick={() => onRemovePlaced(placed.id)}
                    className="relative group p-1 rounded-xl bg-white border border-slate-200 hover:border-rose-300"
                    title="눌러서 떼기"
                  >
                    <img
                      src={st.dataUrl}
                      alt={st.name}
                      className="w-12 h-12 object-contain"
                    />
                    <span className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-rose-500 text-white flex items-center justify-center shadow">
                      <X className="w-3 h-3" />
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Folder tabs */}
        {stickers.length > 0 && folders.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSelectedFolder('all')}
              className={`px-3 py-1 rounded-xl text-xs font-bold border shrink-0 transition-colors ${
                selectedFolder === 'all'
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              전체
            </button>
            {folders.map((f) => {
              const count = stickers.filter((s) => s.folderId === f.id).length;
              if (count === 0) return null;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setSelectedFolder(f.id)}
                  className={`px-3 py-1 rounded-xl text-xs font-bold border shrink-0 transition-colors inline-flex items-center gap-1 ${
                    selectedFolder === f.id
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <span>{f.emoji || '📁'}</span>
                  <span>{f.name}</span>
                </button>
              );
            })}
            {hasUncategorized && (
              <button
                type="button"
                onClick={() => setSelectedFolder('uncategorized')}
                className={`px-3 py-1 rounded-xl text-xs font-bold border shrink-0 transition-colors ${
                  selectedFolder === 'uncategorized'
                    ? 'bg-slate-700 text-white border-slate-700'
                    : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'
                }`}
              >
                미분류
              </button>
            )}
          </div>
        )}

        {/* Sticker palette */}
        <div className="overflow-y-auto flex-1 pr-1">
          {stickers.length === 0 ? (
            <div className="py-10 px-4 text-center space-y-2 bg-slate-50 rounded-2xl border border-dashed border-slate-300">
              <ImagePlus className="w-8 h-8 text-slate-400 mx-auto" />
              <div className="text-sm font-bold text-slate-700">
                아직 업로드한 스티커가 없어요
              </div>
              <p className="text-xs text-slate-500 leading-relaxed">
                우측 상단 <b>부모 모드 → 스티커</b> 탭에서 폴더(만화·영화 등)를
                만들고 이미지를 올리면 자동으로 정적 스티커로 변환됩니다!
              </p>
            </div>
          ) : filteredStickers.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-400">
              이 폴더에 등록된 스티커가 없습니다.
            </p>
          ) : (
            <div className="grid grid-cols-4 gap-2.5">
              {filteredStickers.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => onPlace(st.id)}
                  className="p-2 rounded-2xl border border-slate-200 bg-white hover:border-indigo-400 hover:bg-indigo-50/40 active:scale-95 transition-all flex flex-col items-center gap-1"
                >
                  <img
                    src={st.dataUrl}
                    alt={st.name}
                    className="w-14 h-14 object-contain pointer-events-none select-none"
                    loading="lazy"
                  />
                  <span className="text-[10px] text-slate-500 truncate w-full text-center">
                    {st.name}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
