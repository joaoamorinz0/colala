"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type PlanDateInputProps = {
  /** Recebe o ISO (com hora, fuso de Brasília) pronto para `scheduled_for`. */
  onPick: (scheduledFor: string) => void;
  /** Valor atual (ISO); pré-seleciona o seletor ao alterar. */
  value?: string | null;
  disabled?: boolean;
  className?: string;
  children?: ReactNode;
};

// Brasília não tem horário de verão desde 2019.
const BRT_OFFSET_MS = 3 * 3600e3;

const toLocalInput = (iso: string) =>
  new Date(new Date(iso).getTime() - BRT_OFFSET_MS).toISOString().slice(0, 16);

/** Botão "Definir data" com seletor nativo de data e hora por cima. */
export function PlanDateInput({
  onPick,
  value,
  disabled,
  className,
  children = "Definir data",
}: PlanDateInputProps) {
  const now = toLocalInput(new Date().toISOString());
  return (
    <label
      className={cn(
        "border-primary text-primary bg-card relative cursor-pointer rounded-full border px-3 py-1.5 text-xs font-bold",
        disabled && "pointer-events-none opacity-60",
        className,
      )}
    >
      {children}
      <input
        type="datetime-local"
        aria-label="Definir data e hora do plano"
        min={now}
        defaultValue={value ? toLocalInput(value) : undefined}
        disabled={disabled}
        className="absolute inset-0 cursor-pointer opacity-0"
        onClick={(e) => {
          // Chrome/Safari só abrem o seletor no ícone; força abrir em qualquer clique.
          try {
            e.currentTarget.showPicker?.();
          } catch {
            // navegador sem suporte: o clique nativo segue
          }
        }}
        onChange={(e) => e.target.value && onPick(`${e.target.value}:00-03:00`)}
      />
    </label>
  );
}
