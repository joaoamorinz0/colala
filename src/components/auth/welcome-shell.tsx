"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { Gabarito } from "next/font/google";
import { CompassMark } from "@/components/auth/compass-mark";
import { WelcomeBanner } from "@/components/auth/welcome-banner";
import { cn } from "@/lib/utils";

const display = Gabarito({ subsets: ["latin"], weight: "700" });

type WelcomeShellProps = {
  title: string;
  subtitle?: ReactNode;
  children: ReactNode;
  /** Etapa atual (a partir de 1); sem ela a tela não mostra progresso. */
  step?: number;
  totalSteps?: number;
  /** Ações no topo do conteúdo, como voltar e sair. */
  topBar?: ReactNode;
};

/** Moldura de login, cadastro, recuperação de senha e onboarding. */
export function WelcomeShell({
  title,
  subtitle,
  children,
  step,
  totalSteps = 1,
  topBar,
}: WelcomeShellProps) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  const previousStep = useRef(step);

  // Leva o leitor de tela (e o scroll) para o começo da nova etapa.
  useEffect(() => {
    if (previousStep.current === step) return;
    previousStep.current = step;
    window.scrollTo({ top: 0 });
    titleRef.current?.focus({ preventScroll: true });
  }, [step]);

  // A última etapa aponta para a abertura do "C": a saída para a cidade.
  const angle = step ? 90 - (totalSteps - step) * 72 : 30;

  return (
    <div className="text-foreground bg-background min-h-dvh lg:grid lg:grid-cols-[5fr_6fr]">
      <WelcomeBanner
        angle={angle}
        desktopOnly={Boolean(step)}
        wordmarkClassName={display.className}
      />

      <main className="mx-auto flex w-full max-w-[29rem] flex-col px-5 pt-7 pb-[calc(2rem+env(safe-area-inset-bottom))] lg:min-h-dvh lg:justify-center lg:py-12">
        {step ? (
          <div className="mb-7 pt-[env(safe-area-inset-top)]">
            <div className="flex min-h-11 items-center gap-3">
              <CompassMark
                angle={angle}
                className="text-primary size-11 shrink-0 lg:hidden"
              />
              <p className="text-muted-foreground flex-1 text-sm font-medium">
                Etapa {step} de {totalSteps}
              </p>
              {topBar}
            </div>
            <div className="mt-3 flex gap-1.5" aria-hidden="true">
              {Array.from({ length: totalSteps }, (_, index) => (
                <span
                  key={index}
                  className={cn(
                    "h-1.5 flex-1 rounded-full transition-colors duration-300 motion-reduce:transition-none",
                    index < step ? "bg-primary" : "bg-foreground/12",
                  )}
                />
              ))}
            </div>
          </div>
        ) : (
          topBar
        )}

        <h1
          ref={titleRef}
          tabIndex={-1}
          className={cn(
            display.className,
            "text-[2.125rem] leading-[1.05] tracking-tight text-balance outline-none lg:text-[2.75rem]",
          )}
        >
          {title}
        </h1>
        {subtitle ? (
          <p className="text-muted-foreground mt-3 text-base leading-relaxed text-pretty">
            {subtitle}
          </p>
        ) : null}
        <div className="mt-7">{children}</div>
      </main>
    </div>
  );
}
