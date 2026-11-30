import type { CSSProperties } from "react";
import { categoryCoverColor } from "@/lib/category-color";
import { cn } from "@/lib/utils";

type CoverFallbackProps = {
  /** Nome da categoria: define cor, kicker e inicial do monograma. */
  category?: string | null;
  /** Cor definida na categoria; sem ela, usa o fallback de marca documentado. */
  categoryColor?: string | null;
  categoryIcon?: string | null;
  /** Nome do item; só fornece a inicial quando não há categoria. */
  label?: string;
  /** Com título, a capa vira cartão editorial; sem, é só o fundo (cards que já mostram o nome). */
  title?: string;
  as?: "h1" | "h2" | "h3";
  /** paper: fundo da marca, texto escuro. ink: fundo escuro, para quem sobrepõe texto branco. */
  tone?: "paper" | "ink";
  className?: string;
  contentClassName?: string;
};

/** Capa sem foto. Preenche o pai (que deve ser `relative`); container query dimensiona tudo. */
export function CoverFallback({
  category,
  categoryColor,
  categoryIcon,
  label,
  title,
  as: Title = "h3",
  tone = "paper",
  className,
  contentClassName,
}: CoverFallbackProps) {
  const paper = tone === "paper";
  const initial =
    (category ?? label ?? title ?? "C").trim()[0]?.toUpperCase() ?? "C";
  const n = title?.trim().length ?? 0;
  const style = {
    "--c": categoryCoverColor(categoryColor),
    "--ink": "color-mix(in oklab, var(--c) 85%, #222)",
    background: paper
      ? "color-mix(in oklab, var(--c) 14%, #F8F7F4)"
      : "color-mix(in oklab, var(--c) 58%, #222222)",
  } as CSSProperties;

  return (
    <div
      aria-hidden={title ? undefined : true}
      style={style}
      className={cn(
        "[container-type:size] absolute inset-0 overflow-hidden",
        className,
      )}
    >
      <span
        aria-hidden
        className={cn(
          "pointer-events-none absolute -top-[10cqh] -right-[4cqw] text-[88cqh] leading-none font-black select-none",
          paper ? "text-(--ink) opacity-[.1]" : "text-white opacity-[.13]",
        )}
      >
        {initial}
      </span>
      {paper && (
        <span className="absolute inset-y-0 left-0 w-[max(3px,2.2cqw)] bg-(--ink)" />
      )}
      {title && (
        <div
          className={cn(
            "absolute inset-x-0 bottom-0 flex flex-col p-[7cqw] pb-[9cqw]",
            paper && "pl-[9cqw]",
            contentClassName,
          )}
        >
          {category && (
            <span className="mb-[2.4cqw] inline-flex items-center gap-[1.5cqw] text-[max(10px,2.8cqw)] leading-none font-semibold tracking-[.16em] uppercase">
              {categoryIcon && (
                <span aria-hidden className="text-[1.15em] leading-none">
                  {categoryIcon}
                </span>
              )}
              <span className={cn(paper ? "text-(--ink)" : "text-white/75")}>
                {category}
              </span>
            </span>
          )}
          <Title
            className={cn(
              "line-clamp-3 leading-[.98] font-extrabold tracking-tight [text-wrap:balance] [overflow-wrap:anywhere]",
              paper ? "text-[#222222]" : "text-white",
              n <= 12
                ? "text-[12cqw]"
                : n <= 34
                  ? "text-[9cqw]"
                  : "text-[7.2cqw]",
            )}
          >
            {title}
          </Title>
        </div>
      )}
    </div>
  );
}
