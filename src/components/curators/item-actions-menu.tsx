"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MoreVertical } from "lucide-react";
import { cn } from "@/lib/utils";

type ItemActionsMenuProps = {
  onEdit?: () => void;
  onDelete: () => void;
  /** Mensagem de confirmação da exclusão. */
  confirmMessage?: string;
  className?: string;
  buttonClassName?: string;
};

/**
 * Menu "⋯" com Editar/Excluir, usado nos cards de conteúdo da curadoria
 * (painel e página pública). Excluir abre um bottom sheet de confirmação
 * em portal antes de chamar `onDelete`.
 */
export function ItemActionsMenu({
  onEdit,
  onDelete,
  confirmMessage = "Excluir esta publicação? Isso não pode ser desfeito.",
  className,
  buttonClassName,
}: ItemActionsMenuProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    function onDocClick(e: MouseEvent) {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [menuOpen]);

  return (
    <div className={cn("relative", className)} ref={menuRef}>
      <button
        type="button"
        ref={triggerRef}
        aria-label="Mais ações"
        onClick={(e) => {
          e.stopPropagation();
          e.preventDefault();
          setMenuOpen((v) => !v);
        }}
        className={cn(
          "flex size-9 items-center justify-center rounded-full bg-white/90 text-[#241F1C] shadow-sm",
          buttonClassName,
        )}
      >
        <MoreVertical className="size-4" />
      </button>
      {menuOpen && (
        <div
          className="absolute right-0 z-20 mt-1 w-36 overflow-hidden rounded-[12px] bg-white text-sm shadow-lg"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            disabled={!onEdit}
            onClick={() => {
              setMenuOpen(false);
              onEdit?.();
            }}
            className={cn(
              "block w-full px-3 py-2 text-left text-[#241F1C]",
              !onEdit && "text-[#6B625B] opacity-50",
            )}
          >
            Editar
          </button>
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              setConfirmOpen(true);
            }}
            className="block w-full px-3 py-2 text-left font-medium text-[#B4482C]"
          >
            Excluir
          </button>
        </div>
      )}
      <ConfirmSheet
        open={confirmOpen}
        message={confirmMessage}
        triggerRef={triggerRef}
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => {
          setConfirmOpen(false);
          onDelete();
        }}
      />
    </div>
  );
}

/** Bottom sheet genérico de confirmação, em portal (mesmo padrão de UnfollowSheet). */
export function ConfirmSheet({
  open,
  message,
  onConfirm,
  onClose,
  triggerRef,
}: {
  open: boolean;
  message: string;
  onConfirm: () => void;
  onClose: () => void;
  triggerRef: React.RefObject<HTMLButtonElement | null>;
}) {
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

  return createPortal(
    <div className="fixed inset-0 z-[70]">
      <div
        className="absolute inset-0 bg-black/40"
        onClick={handleClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={message}
        className="absolute inset-x-0 bottom-0 rounded-t-2xl bg-white p-5 shadow-[0_-8px_30px_rgba(0,0,0,0.15)]"
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-gray-300" />
        <p className="text-sm font-semibold text-[#241F1C]">{message}</p>
        <div className="mt-5 flex flex-col gap-2">
          <button
            type="button"
            onClick={() => {
              onConfirm();
            }}
            className="h-11 w-full rounded-full text-sm font-bold text-red-600"
          >
            Excluir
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
