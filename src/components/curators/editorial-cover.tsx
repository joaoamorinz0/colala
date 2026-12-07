import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";

function darken(hex: string, amount: number): string {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return hex;
  const num = parseInt(clean, 16);
  const r = Math.max(0, Math.round(((num >> 16) & 255) * (1 - amount)));
  const g = Math.max(0, Math.round(((num >> 8) & 255) * (1 - amount)));
  const b = Math.max(0, Math.round((num & 255) * (1 - amount)));
  return `#${[r, g, b].map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}

function textureBackground(color: string): CSSProperties {
  return {
    backgroundImage: [
      `url("data:image/svg+xml,${encodeURIComponent(
        '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><circle cx="4" cy="4" r="2" fill="white" opacity="0.12"/></svg>',
      )}")`,
      `linear-gradient(160deg, ${color} 0%, ${darken(color, 0.35)} 100%)`,
    ].join(", "),
    backgroundRepeat: "repeat, no-repeat",
  };
}

/**
 * Capa editorial reutilizável para evento/post sem foto: fundo na cor da
 * curadora com gradiente mais escuro, textura discreta e letra inicial
 * gigante translúcida ao fundo. Usada na agenda, destaques, stories e diário
 * sempre que não houver `cover_image`.
 */
export function EditorialCover({
  color,
  title,
  category,
  editorialFontFamily,
  className,
  showText = true,
}: {
  color: string;
  title: string;
  category?: string | null;
  editorialFontFamily?: string;
  className?: string;
  /** false quando o título já é mostrado em outra camada por cima da capa. */
  showText?: boolean;
}) {
  const initial = title.trim().charAt(0).toUpperCase() || "?";
  return (
    <div
      className={cn(
        "relative flex size-full flex-col justify-end overflow-hidden p-4",
        className,
      )}
      style={textureBackground(color)}
    >
      <span
        aria-hidden
        className="pointer-events-none absolute -right-4 -bottom-6 text-[120px] leading-none font-black text-white/15 select-none"
        style={{ fontFamily: editorialFontFamily }}
      >
        {initial}
      </span>
      {showText && (
        <div className="relative z-10 space-y-1">
          {category && (
            <p className="text-[11px] font-bold tracking-[0.18em] text-white uppercase">
              {category}
            </p>
          )}
          <p
            className="line-clamp-2 text-lg font-bold text-white"
            style={{ fontFamily: editorialFontFamily }}
          >
            {title}
          </p>
        </div>
      )}
    </div>
  );
}
