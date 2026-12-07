"use client";

import { useCallback, useRef } from "react";
import { useToast } from "@/components/ui/toast";

/**
 * Exclusão adiada: esconde o item na hora (otimista) e só chama `deleteFn`
 * depois de 5s, dando tempo pro usuário desfazer no toast. Cancelar o timer
 * restaura o item.
 */
export function useDeferredDelete() {
  const toast = useToast();
  const timers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const schedule = useCallback(
    (
      id: string,
      options: {
        hide: () => void;
        restore: () => void;
        deleteFn: () => Promise<void>;
        message?: string;
        delayMs?: number;
      },
    ) => {
      const {
        hide,
        restore,
        deleteFn,
        message = "Publicação excluída",
        delayMs = 5000,
      } = options;

      hide();

      const timer = setTimeout(async () => {
        timers.current.delete(id);
        try {
          await deleteFn();
        } catch {
          restore();
          toast.show("Não foi possível excluir. Tente de novo.", "error");
        }
      }, delayMs);
      timers.current.set(id, timer);

      toast.show(message, "info", {
        durationMs: delayMs,
        action: {
          label: "Desfazer",
          onClick: () => {
            const pending = timers.current.get(id);
            if (pending) {
              clearTimeout(pending);
              timers.current.delete(id);
              restore();
            }
          },
        },
      });
    },
    [toast],
  );

  return { schedule };
}
