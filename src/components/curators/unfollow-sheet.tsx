"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

type UnfollowSheetProps = {
  open: boolean;
  name: string;
  onConfirm: () => void;
  onClose: () => void;
  triggerRef: React.RefObject<HTMLButtonElement | null>;
};

/**
 * Bottom sheet de confirmação renderizado em portal (document.body) para
 * nunca ser cortado por `overflow-hidden` de ancestrais (capa/card).
 * Fecha com clique fora, Esc ou arrastar para baixo; foco volta ao gatilho.
 */
export function UnfollowSheet({
  open,
  name,
  onConfirm,
  onClose,
  triggerRef,
}: UnfollowSheetProps) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const dragStartY = useRef<number | null>(null);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        onClose();
        triggerRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose, triggerRef]);

  if (!open || typeof document === "undefined") return null;

  function handleClose() {
    onClose();
    triggerRef.current?.focus();
  }

  function handleTouchStart(e: React.TouchEvent) {
    dragStartY.current = e.touches[0].clientY;
  }
  function handleTouchEnd(e: React.TouchEvent) {
    if (dragStartY.current == null) return;
    const delta = e.changedTouches[0].clientY - dragStartY.current;
    dragStartY.current = null;
    if (delta > 60) handleClose();
  }

  return createPortal(
    <div className="fixed inset-0 z-[70]">
      <div
        className="absolute inset-0 bg-black/40"
        onClick={handleClose}
        aria-hidden="true"
      />
      <div
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-label={`Deixar de seguir a ${name}?`}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="absolute inset-x-0 bottom-0 rounded-t-2xl bg-white p-5 shadow-[0_-8px_30px_rgba(0,0,0,0.15)]"
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-gray-300" />
        <h2 className="text-base font-extrabold text-[#241F1C]">
          Deixar de seguir a {name}?
        </h2>
        <p className="mt-1 text-sm text-[#6B625B]">
          Você não vai mais ver as novidades dela no Descobrir.
        </p>
        <div className="mt-5 flex flex-col gap-2">
          <button
            type="button"
            onClick={() => {
              onConfirm();
              handleClose();
            }}
            className="h-11 w-full rounded-full text-sm font-bold text-red-600"
          >
            Deixar de seguir
          </button>
          <button
            type="button"
            onClick={handleClose}
            className="h-11 w-full rounded-full bg-[#F6F2EC] text-sm font-semibold text-[#241F1C]"
          >
            Cancelar
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
