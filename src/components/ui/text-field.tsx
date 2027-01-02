"use client";

import { useId, useState, type ReactNode } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Input, type InputProps } from "@/components/ui/input";
import { CONTROL_HEIGHT } from "@/constants/design";
import { cn } from "@/lib/utils";

/** Borda com contraste mínimo de 3:1 e foco visível. O "!" vence o border-color global. */
export const FIELD_SURFACE =
  "bg-card rounded-control border-[#8f867b]! px-4 text-base shadow-none focus-visible:ring-foreground aria-invalid:border-red-700!";

export type TextFieldProps = Omit<InputProps, "id" | "prefix"> & {
  label: string;
  error?: string | null;
  hint?: ReactNode;
  prefix?: string;
  trailing?: ReactNode;
};

/** Campo com rótulo, dica e erro já associados para leitores de tela. */
export function TextField({
  label,
  error,
  hint,
  prefix,
  trailing,
  className,
  ...props
}: TextFieldProps) {
  const id = useId();
  const messageId = `${id}-message`;

  return (
    <div>
      <label htmlFor={id} className="mb-2 block text-sm font-semibold">
        {label}
      </label>
      <div className="relative">
        {prefix ? (
          <span
            aria-hidden="true"
            className="text-muted-foreground pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-base"
          >
            {prefix}
          </span>
        ) : null}
        <Input
          id={id}
          aria-invalid={Boolean(error)}
          aria-describedby={messageId}
          className={cn(
            CONTROL_HEIGHT,
            FIELD_SURFACE,
            prefix && "pl-9",
            trailing && "pr-14",
            className,
          )}
          {...props}
        />
        {trailing}
      </div>
      <div
        id={messageId}
        aria-live="polite"
        className={cn(
          "text-sm leading-snug",
          error ? "text-red-700" : "text-muted-foreground",
          (error || hint) && "mt-2",
        )}
      >
        {error || hint}
      </div>
    </div>
  );
}

export function PasswordField(
  props: Omit<TextFieldProps, "type" | "trailing">,
) {
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;

  return (
    <TextField
      {...props}
      type={visible ? "text" : "password"}
      autoCapitalize="none"
      spellCheck={false}
      trailing={
        <button
          type="button"
          onClick={() => setVisible((value) => !value)}
          aria-label={visible ? "Ocultar senha" : "Mostrar senha"}
          className="text-muted-foreground focus-visible:ring-foreground absolute top-1/2 right-1.5 flex size-11 -translate-y-1/2 items-center justify-center rounded-xl focus-visible:ring-2 focus-visible:outline-none"
        >
          <Icon className="size-5" />
        </button>
      }
    />
  );
}
