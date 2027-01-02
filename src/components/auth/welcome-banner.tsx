import type { ReactNode } from "react";
import Image from "next/image";
import { CompassNeedle } from "@/components/auth/compass-mark";
import { cn } from "@/lib/utils";

const SAND = "#EADFD2";
const PEACH = "#E8B9A2";
const TERRACOTTA = "#D97757";
const CLAY = "#BE795F";
const PAPER = "#F8F7F4";

type SceneProps = { angle: number; seek: boolean; className: string };

function Stop({
  at,
  color,
  alpha = 1,
}: {
  at: number;
  color: string;
  alpha?: number;
}) {
  return <stop offset={at} stopColor={color} stopOpacity={alpha} />;
}

/** Disco claro com a agulha: o ponto de orientação da paisagem. */
function CompassDisc({
  x,
  y,
  r,
  fill,
  children,
}: {
  x: number;
  y: number;
  r: number;
  fill: string;
  children: ReactNode;
}) {
  return (
    <>
      <circle cx={x} cy={y} r={r} fill={fill} />
      <svg
        x={x - r * 2}
        y={y - r * 2}
        width={r * 4}
        height={r * 4}
        viewBox="0 0 100 100"
        style={{ color: CLAY }}
      >
        {children}
      </svg>
    </>
  );
}

/** Painel lateral: as formas nascem do canto inferior esquerdo. */
function TallScene({ angle, seek, className }: SceneProps) {
  return (
    <svg
      viewBox="0 0 600 680"
      preserveAspectRatio="xMinYMax meet"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <radialGradient id="tall-glow">
          <Stop at={0} color={PEACH} alpha={0.55} />
          <Stop at={1} color={PEACH} alpha={0} />
        </radialGradient>
        <linearGradient id="tall-back" x1="0.8" y1="0" x2="0.2" y2="1">
          <Stop at={0} color={SAND} />
          <Stop at={1} color={PEACH} />
        </linearGradient>
        <radialGradient id="tall-disc" cx="0.34" cy="0.28" r="0.85">
          <Stop at={0} color={PAPER} />
          <Stop at={0.6} color="#F3E6DA" />
          <Stop at={1} color={PEACH} />
        </radialGradient>
        <linearGradient id="tall-front" x1="0.75" y1="0" x2="0.15" y2="1">
          <Stop at={0} color={PEACH} alpha={0.72} />
          <Stop at={0.55} color={TERRACOTTA} alpha={0.88} />
          <Stop at={1} color={CLAY} />
        </linearGradient>
        <radialGradient id="tall-sun" cx="0.35" cy="0.3" r="0.8">
          <Stop at={0} color={PEACH} />
          <Stop at={1} color={TERRACOTTA} />
        </radialGradient>
      </defs>

      <circle cx="290" cy="330" r="305" fill="url(#tall-glow)" />
      <path
        d="M-60 300C10 196 128 176 218 232C292 278 330 262 404 300C520 360 566 486 560 720H-60Z"
        fill="url(#tall-back)"
      />
      <circle cx="148" cy="196" r="46" fill="url(#tall-sun)" />
      <CompassDisc x={376} y={292} r={112} fill="url(#tall-disc)">
        <CompassNeedle angle={angle} seek={seek} />
      </CompassDisc>
      <path
        d="M-60 440C6 366 104 356 176 410C246 462 288 452 352 486C436 530 470 612 462 720H-60Z"
        fill="url(#tall-front)"
      />
      <circle cx="470" cy="520" r="30" fill={SAND} fillOpacity="0.75" />
    </svg>
  );
}

/** Faixa do celular: as formas descem do canto superior direito. */
function WideScene({ angle, seek, className }: SceneProps) {
  return (
    <svg
      viewBox="0 0 390 160"
      preserveAspectRatio="xMaxYMin meet"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <radialGradient id="wide-glow">
          <Stop at={0} color={PEACH} alpha={0.6} />
          <Stop at={1} color={PEACH} alpha={0} />
        </radialGradient>
        <linearGradient id="wide-back" x1="0" y1="0.9" x2="1" y2="0">
          <Stop at={0} color={SAND} />
          <Stop at={1} color={PEACH} />
        </linearGradient>
        <linearGradient id="wide-front" x1="0" y1="0.8" x2="1" y2="0.1">
          <Stop at={0} color={PEACH} alpha={0.75} />
          <Stop at={0.6} color={TERRACOTTA} alpha={0.9} />
          <Stop at={1} color={CLAY} />
        </linearGradient>
        <radialGradient id="wide-disc" cx="0.34" cy="0.28" r="0.85">
          <Stop at={0} color={PAPER} />
          <Stop at={0.6} color="#F3E6DA" />
          <Stop at={1} color={PEACH} />
        </radialGradient>
      </defs>

      <circle cx="320" cy="30" r="130" fill="url(#wide-glow)" />
      <path
        d="M168 -20C160 30 196 52 232 60C270 68 268 112 306 130C340 146 380 138 410 112V-20Z"
        fill="url(#wide-back)"
      />
      <path
        d="M262 -20C256 14 284 26 308 34C334 44 338 78 364 88C384 96 398 90 410 80V-20Z"
        fill="url(#wide-front)"
      />
      <CompassDisc x={292} y={76} r={36} fill="url(#wide-disc)">
        <CompassNeedle angle={angle} seek={seek} />
      </CompassDisc>
      <circle cx="206" cy="92" r="9" fill={TERRACOTTA} fillOpacity="0.75" />
    </svg>
  );
}

type WelcomeBannerProps = {
  angle: number;
  /** No onboarding o celular mostra só o progresso, sem a faixa. */
  desktopOnly: boolean;
  wordmarkClassName: string;
};

/**
 * Paisagem do login, do cadastro e do onboarding. O fundo termina na cor da
 * página, então não existe borda entre o banner e o formulário.
 */
export function WelcomeBanner({
  angle,
  desktopOnly,
  wordmarkClassName,
}: WelcomeBannerProps) {
  const seek = !desktopOnly;

  return (
    <div
      className={cn(
        "relative overflow-hidden lg:sticky lg:top-0 lg:block lg:h-dvh",
        desktopOnly
          ? "hidden"
          : "h-[calc(clamp(7rem,18dvh,10rem)+env(safe-area-inset-top))]",
      )}
    >
      <WideScene
        angle={angle}
        seek={seek}
        className="absolute inset-0 size-full lg:hidden"
      />
      <TallScene
        angle={angle}
        seek={seek}
        className="absolute bottom-0 left-0 hidden h-[86%] w-full lg:block"
      />
      <p
        className={cn(
          wordmarkClassName,
          "absolute bottom-4 left-5 flex items-center gap-2.5 text-3xl tracking-tight lg:top-9 lg:bottom-auto lg:left-10",
        )}
      >
        <Image
          src="/icons/icon-512.png"
          alt=""
          width={48}
          height={48}
          priority
          className="size-12"
        />
        Colalá
      </p>
    </div>
  );
}
