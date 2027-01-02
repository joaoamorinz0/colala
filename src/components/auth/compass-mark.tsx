import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";

type CompassNeedleProps = {
  /** Direção em graus (0 = norte). */
  angle?: number;
  /** Procura o rumo uma vez ao carregar a tela. */
  seek?: boolean;
};

/** Agulha de icons/icon-512.png; precisa de um <svg viewBox="0 0 100 100">. */
export function CompassNeedle({ angle = 30, seek }: CompassNeedleProps) {
  return (
    <g
      className={cn("compass-needle", seek && "compass-seek")}
      style={{ "--compass-angle": `${angle}deg` } as CSSProperties}
    >
      <path
        fillRule="evenodd"
        d="M50 39L54.2 50L50 61L45.8 50ZM50 46.6A3.4 3.4 0 1 0 50 53.4A3.4 3.4 0 1 0 50 46.6Z"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </g>
  );
}

/** Símbolo do Colalá em uma cor só (currentColor), com a agulha móvel. */
export function CompassMark({
  className,
  ...needle
}: CompassNeedleProps & { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" className={className}>
      <path
        d="M66.22 16.75A37 37 0 1 0 74.76 77.5L64.78 67.62A23 23 0 1 1 59.36 28.99Z"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="6"
        strokeLinejoin="round"
      />
      <CompassNeedle {...needle} />
    </svg>
  );
}
