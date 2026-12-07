"use client";

import { useState } from "react";
import { CalendarPlus, NotebookPen, Plus, Sparkles, X } from "lucide-react";
import { cn } from "@/lib/utils";

export type CuratorFabAction = "event" | "post" | "highlight";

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
];

export function CuratorFab({
  color,
  onSelect,
}: {
  color: string;
  onSelect: (action: CuratorFabAction) => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-40 bg-black/20"
          onClick={() => setOpen(false)}
          aria-hidden="true"
        />
      )}

      <div className="fixed right-4 bottom-24 z-40 flex flex-col items-end gap-3">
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
                  className="flex w-full items-start gap-3 px-4 py-3.5 text-left transition-colors hover:bg-[#F6F2EC]"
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
          type="button"
          aria-label={open ? "Fechar menu" : "Adicionar"}
          onClick={() => setOpen((v) => !v)}
          className="flex size-16 items-center justify-center rounded-full text-white shadow-lg transition-transform"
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
