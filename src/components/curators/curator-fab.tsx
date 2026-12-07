"use client";

import { useEffect, useRef, useState } from "react";
import {
  CalendarPlus,
  NotebookPen,
  PenLine,
  Plus,
  Sparkles,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";

export type CuratorFabAction = "event" | "post" | "highlight" | "profile";

const MENU_ITEMS: Array<{
  key: CuratorFabAction;
  icon: typeof CalendarPlus;
  title: string;
  description: string;
}> = [
  {
    key: "event",
    icon: CalendarPlus,
    title: "Adicionar um rolê",
    description: "Evento com data e local",
  },
  {
    key: "post",
    icon: NotebookPen,
    title: "Escrever no diário",
    description: "Texto curto, foto opcional",
  },
  {
    key: "highlight",
    icon: Sparkles,
    title: "Destacar algo",
    description: "Evento, lugar ou recado",
  },
  {
    key: "profile",
    icon: PenLine,
    title: "Editar perfil",
    description: "foto, capa, apresentação",
  },
];

export function CuratorFab({
  color,
  onSelect,
}: {
  color: string;
  onSelect: (action: CuratorFabAction) => void;
}) {
  const [open, setOpen] = useState(false);
  const [shrunk, setShrunk] = useState(false);
  const fabButtonRef = useRef<HTMLButtonElement>(null);
  const lastScrollY = useRef(0);

  // Encolhe o FAB ao rolar para baixo, volta ao tamanho normal ao rolar para cima.
  useEffect(() => {
    lastScrollY.current = window.scrollY;
    function onScroll() {
      const y = window.scrollY;
      if (Math.abs(y - lastScrollY.current) > 4) {
        setShrunk(y > lastScrollY.current);
        lastScrollY.current = y;
      }
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Fecha ao apertar Esc e devolve o foco ao botão do FAB.
  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
        fabButtonRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-40 bg-black/20"
          onClick={() => {
            setOpen(false);
            fabButtonRef.current?.focus();
          }}
          aria-hidden="true"
        />
      )}

      <div
        className="fixed right-4 z-40 flex flex-col items-end gap-3"
        style={{
          bottom:
            "calc(var(--spacing-navbar) + env(safe-area-inset-bottom) - var(--spacing-nav-bottom) + 1rem)",
        }}
      >
        {open && (
          <div className="w-72 overflow-hidden rounded-[18px] bg-white shadow-xl">
            {MENU_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onSelect(item.key);
                  }}
                  className="flex w-full items-start gap-3 px-4 py-3.5 text-left transition-colors hover:bg-[#F6F2EC] focus-visible:ring-2 focus-visible:ring-[#241F1C] focus-visible:outline-none"
                >
                  <span
                    className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full"
                    style={{ backgroundColor: `${color}1f`, color }}
                  >
                    <Icon className="size-4.5" />
                  </span>
                  <span>
                    <span className="block text-sm font-bold text-[#241F1C]">
                      {item.title}
                    </span>
                    <span className="block text-xs text-[#6B625B]">
                      {item.description}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        )}

        <button
          ref={fabButtonRef}
          type="button"
          aria-label={open ? "Fechar menu" : "Adicionar"}
          onClick={() => setOpen((v) => !v)}
          className={cn(
            "relative flex items-center justify-center rounded-full text-white shadow-lg transition-all duration-200 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none",
            shrunk && !open ? "size-[52px]" : "size-16",
          )}
          style={{ backgroundColor: color }}
        >
          <Plus
            className={cn(
              "absolute size-7 transition-all duration-200",
              open ? "rotate-90 opacity-0" : "rotate-0 opacity-100",
            )}
          />
          <X
            className={cn(
              "absolute size-7 transition-all duration-200",
              open ? "rotate-0 opacity-100" : "-rotate-90 opacity-0",
            )}
          />
        </button>
      </div>
    </>
  );
}
