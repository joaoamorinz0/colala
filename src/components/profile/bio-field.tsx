"use client";

import { useId } from "react";
import { FIELD_SURFACE } from "@/components/ui/text-field";
import { cn } from "@/lib/utils";

const BIO_MAX = 160;

type BioFieldProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** Bio já salva: as antigas, mais longas, continuam editáveis. */
  current?: string | null;
};

export function BioField({ label, value, onChange, current }: BioFieldProps) {
  const id = useId();
  const max = Math.max(BIO_MAX, current?.length ?? 0);

  return (
    <div>
      <label htmlFor={id} className="mb-2 block text-sm font-semibold">
        {label}
      </label>
      <textarea
        id={id}
        rows={4}
        maxLength={max}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Que tal contar um pouco do que você gosta?"
        aria-describedby={`${id}-count`}
        className={cn(
          FIELD_SURFACE,
          "placeholder:text-muted-foreground block w-full resize-none border py-3 leading-relaxed focus-visible:ring-2 focus-visible:outline-none",
        )}
      />
      <p
        id={`${id}-count`}
        className="text-muted-foreground mt-2 text-right text-sm tabular-nums"
      >
        <span className="sr-only">Caracteres usados: </span>
        {value.length}/{max}
      </p>
    </div>
  );
}
