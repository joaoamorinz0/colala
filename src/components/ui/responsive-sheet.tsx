"use client";

import type { ReactNode } from "react";
import { X } from "lucide-react";

type ResponsiveSheetProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
};

/**
 * Bottom sheet no mobile, dialog centrado no desktop — mesmo markup,
 * só classes responsivas (padrão simplificado do FilterSheet).
 */
export function ResponsiveSheet({
  open,
  onClose,
  title,
  children,
}: ResponsiveSheetProps) {
  if (!open) return null;

  return (
    <>
      <div
        className="fixed inset-0 z-50 bg-black/40"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="fixed inset-x-0 bottom-0 z-50 max-h-[90dvh] overflow-y-auto rounded-t-2xl bg-white shadow-[0_-8px_30px_rgba(0,0,0,0.15)] md:inset-0 md:m-auto md:h-fit md:max-h-[85dvh] md:w-full md:max-w-lg md:rounded-2xl">
        <div className="flex justify-center pt-3 pb-1 md:hidden">
          <div className="h-1 w-10 rounded-full bg-gray-300" />
        </div>
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#EDE6DC] bg-white px-5 py-4">
          <h2 className="text-base font-extrabold text-[#241F1C]">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="flex size-8 items-center justify-center rounded-full text-[#6B625B] transition-colors hover:bg-[#F6F2EC]"
          >
            <X className="size-5" />
          </button>
        </div>
        <div className="px-5 pt-4 pb-8">{children}</div>
      </div>
    </>
  );
}
