"use client";

import type { ReactNode } from "react";
import { LoaderCircle } from "lucide-react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Link em texto corrido: o terracota sozinho não tem contraste para leitura. */
export const TEXT_LINK =
  "focus-visible:ring-foreground rounded-sm font-semibold underline decoration-primary decoration-2 underline-offset-4 focus-visible:ring-2 focus-visible:outline-none";

type ActionButtonProps = ButtonProps & {
  pending?: boolean;
  pendingLabel?: string;
};

/** Ação da tela: fica bloqueada e anuncia o andamento enquanto envia. */
export function ActionButton({
  pending = false,
  pendingLabel = "Preparando tudo por aqui...",
  disabled,
  className,
  children,
  variant,
  ...props
}: ActionButtonProps) {
  return (
    <Button
      size="lg"
      variant={variant}
      disabled={disabled || pending}
      aria-busy={pending}
      className={cn(
        "focus-visible:ring-foreground w-full font-bold! focus-visible:ring-offset-2",
        // Texto escuro sobre o terracota: 5:1, contra 3:1 do branco.
        !variant && "text-foreground",
        variant === "outline" && "bg-card border-[#8f867b]!",
        className,
      )}
      {...props}
    >
      {pending ? (
        <>
          <LoaderCircle className="size-5 animate-spin motion-reduce:hidden" />
          {pendingLabel}
        </>
      ) : (
        children
      )}
    </Button>
  );
}

export function FormAlert({ children }: { children: ReactNode }) {
  return (
    <div role="alert">
      {children ? (
        <p className="rounded-control border border-red-700/25 bg-red-50 px-4 py-3 text-sm leading-relaxed text-red-800">
          {children}
        </p>
      ) : null}
    </div>
  );
}

export function FormDivider({ children }: { children: ReactNode }) {
  return (
    <div className="text-muted-foreground my-6 flex items-center gap-3 text-sm">
      <span className="bg-foreground/15 h-px flex-1" />
      {children}
      <span className="bg-foreground/15 h-px flex-1" />
    </div>
  );
}
