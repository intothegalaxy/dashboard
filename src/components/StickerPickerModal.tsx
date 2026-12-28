import React, { useState } from 'react';
import { ImagePlus, Sticker, Trash2, X } from 'lucide-react';
import { CustomSticker, StickerFolder } from '../types/dashboard';

interface StickerPickerModalProps {
  title: string;
  folders: StickerFolder[];
  stickers: CustomSticker[];
  selectedStickerId?: string;
  onSelect: (stickerId: string | undefined) => void;
  onClose: () => void;
}

export const StickerPickerModal: React.FC<StickerPickerModalProps> = ({
  title,
  folders,
  stickers,
  selectedStickerId,
  onSelect,
  onClose,
}) => {
  const [selectedFolder, setSelectedFolder] = useState<string>('all');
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
              오늘 할 일을 모두 완료했어요! 달력에 붙일 스티커를 골라주세요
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

        {/* Clear current sticker */}
        {selectedStickerId && (
          <button
            type="button"
            onClick={() => {
              onSelect(undefined);
              onClose();
            }}
            className="w-full py-2 px-3 rounded-xl border border-rose-200 bg-rose-50/70 text-rose-700 text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:bg-rose-100/70"
          >
            <Trash2 className="w-3.5 h-3.5" /> 스티커 빼기 (없음으로 설정)
          </button>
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
                아직 등록된 스티커가 없어요
              </div>
              <p className="text-xs text-slate-500 leading-relaxed">
                부모 모드 → <b>스티커</b> 탭에서 이미지를 먼저 올려주시면
                완료한 날에 여기서 스티커를 골라 붙일 수 있어요!
              </p>
            </div>
          ) : filteredStickers.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-400">
              이 폴더에 등록된 스티커가 없습니다.
            </p>
          ) : (
            <div className="grid grid-cols-4 gap-2.5">
              {filteredStickers.map((st) => {
                const isSelected = st.id === selectedStickerId;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => {
                      onSelect(st.id);
                      onClose();
                    }}
                    className={`p-2 rounded-2xl border transition-all flex flex-col items-center gap-1 active:scale-95 ${
                      isSelected
                        ? 'border-indigo-500 bg-indigo-50 ring-2 ring-indigo-300'
                        : 'border-slate-200 bg-white hover:border-indigo-400 hover:bg-indigo-50/40'
                    }`}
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
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
