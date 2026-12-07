"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/**
 * Texto com line-clamp-3 e botão "Ler mais" que só aparece quando o texto
 * realmente estoura 3 linhas (medido via scrollHeight > clientHeight, não
 * por contagem de caracteres). Recalcula em resize.
 */
export function ExpandableText({
  text,
  className,
  maxLines = 3,
}: {
  text: string;
  className?: string;
  maxLines?: number;
}) {
  const ref = useRef<HTMLParagraphElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [overflowing, setOverflowing] = useState(false);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const check = () => {
      if (expanded) return;
      setOverflowing(el.scrollHeight > el.clientHeight + 1);
    };
    check();
    const observer = new ResizeObserver(check);
    observer.observe(el);
    return () => observer.disconnect();
  }, [text, expanded]);

  // ao expandir, o clientHeight muda e some o clamp; precisamos medir de novo
  // ao recolher, então refazemos o check após toggle.
  useEffect(() => {
    const el = ref.current;
    if (!el || expanded) return;
    setOverflowing(el.scrollHeight > el.clientHeight + 1);
  }, [expanded]);

  return (
    <div>
      <p
        ref={ref}
        className={cn(!expanded && "line-clamp-3 overflow-hidden", className)}
        style={!expanded ? { WebkitLineClamp: maxLines } : undefined}
      >
        {text}
      </p>
      {overflowing && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="mt-1 text-xs font-semibold text-[#B4482C]"
        >
          {expanded ? "Ler menos" : "Ler mais"}
        </button>
      )}
    </div>
  );
}
