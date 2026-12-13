"use client";

import { useEffect, useState } from "react";
import {
  Check,
  Compass,
  Crown,
  Link2,
  MapPin,
  X,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { PassportBadge, PassportData } from "@/services/badges.service";

const ICONS: Record<string, LucideIcon> = {
  first_checkin: MapPin,
  five_places: Compass,
  connected: Link2,
  curator: Crown,
  curator_regular: Compass,
};

// shortcut: meta de 5 lugares espelha a função checkin_place no banco; mover
// para uma coluna em `badges` se a regra mudar.
const PROGRESS_TARGET: Record<string, number> = { five_places: 5 };

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString("pt-BR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

type State = "earned" | "progress" | "locked";

function getState(b: PassportBadge, placesCount?: number): State {
  if (b.awardedAt) return "earned";
  const target = PROGRESS_TARGET[b.code];
  // Progresso só quando há métrica real (check-ins em lugares).
  return target && placesCount ? "progress" : "locked";
}

function Stamp({
  badge,
  state,
  progress,
  size,
}: {
  badge: PassportBadge;
  state: State;
  progress: number;
  size: number;
}) {
  const Icon = ICONS[badge.code] ?? MapPin;
  const r = 44;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" className="absolute inset-0 size-full">
        {state === "earned" ? (
          <>
            <circle cx="50" cy="50" r={r} fill="#D97757" />
            <circle
              cx="50"
              cy="50"
              r="37"
              fill="none"
              stroke="#fff"
              strokeOpacity=".6"
              strokeDasharray="3 3"
            />
          </>
        ) : state === "progress" ? (
          <>
            <circle
              cx="50"
              cy="50"
              r={r}
              fill="none"
              stroke="#DDD8CE"
              strokeWidth="6"
            />
            <circle
              cx="50"
              cy="50"
              r={r}
              fill="none"
              stroke="#D97757"
              strokeWidth="6"
              strokeLinecap="round"
              strokeDasharray={`${c * progress} ${c}`}
              transform="rotate(-90 50 50)"
            />
          </>
        ) : (
          <circle
            cx="50"
            cy="50"
            r={r}
            fill="none"
            stroke="#B9B2A6"
            strokeWidth="2"
            strokeDasharray="5 5"
          />
        )}
      </svg>
      <Icon
        className={cn(
          "absolute inset-0 m-auto size-1/3",
          state === "earned"
            ? "text-white"
            : state === "progress"
              ? "text-primary"
              : "text-[#B9B2A6]",
        )}
      />
      {state === "earned" && (
        <span className="absolute -right-0.5 -bottom-0.5 flex size-5 items-center justify-center rounded-full bg-[#2F8F5B] ring-2 ring-white">
          <Check className="size-3 text-white" strokeWidth={3} />
        </span>
      )}
    </div>
  );
}

function BadgeSheet({
  badge,
  state,
  placesCount,
  onClose,
}: {
  badge: PassportBadge;
  state: State;
  placesCount?: number;
  onClose: () => void;
}) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);

  const target = PROGRESS_TARGET[badge.code];
  const current = Math.min(placesCount ?? 0, target ?? 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={badge.name}
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-md rounded-t-3xl bg-[#F8F7F4] p-6 pb-8 text-center sm:rounded-3xl"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar"
          className="absolute top-4 right-4 text-[#7A716A]"
        >
          <X className="size-5" />
        </button>
        <div className="flex justify-center">
          <Stamp
            badge={badge}
            state={state}
            progress={target ? current / target : 0}
            size={112}
          />
        </div>
        <h3 className="mt-4 text-xl font-bold text-[#222]">{badge.name}</h3>
        {badge.description ? (
          <p className="mt-1 text-sm text-[#7A716A]">{badge.description}</p>
        ) : null}
        <div className="mt-4 text-xs font-semibold tracking-wide text-[#7A716A] uppercase">
          {state === "earned" && badge.awardedAt
            ? `Conquistado em ${fmtDate(badge.awardedAt)}`
            : state === "progress"
              ? `Em progresso · ${current} de ${target} lugares`
              : "Em breve"}
        </div>
        {state === "progress" && (
          <div className="mx-auto mt-3 h-2 max-w-60 overflow-hidden rounded-full bg-[#DDD8CE]">
            <div
              className="bg-primary h-full rounded-full"
              style={{ width: `${(current / target) * 100}%` }}
            />
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Passaporte Colalá. Dono vê conquistados/progresso/bloqueados; perfil público
 * recebe só conquistados (a lista já vem filtrada) e some se não houver nenhum.
 */
export function PassportSection({
  data,
  isOwner,
}: {
  data: PassportData;
  isOwner: boolean;
}) {
  const [open, setOpen] = useState<PassportBadge | null>(null);
  const earned = data.badges.filter((b) => b.awardedAt);
  const list = isOwner ? data.badges : earned;

  if (list.length === 0 || (!isOwner && earned.length === 0)) return null;

  const stateOf = (b: PassportBadge) =>
    isOwner ? getState(b, data.placesCount) : "earned";
  const progressOf = (b: PassportBadge) => {
    const t = PROGRESS_TARGET[b.code];
    return t ? Math.min(data.placesCount ?? 0, t) / t : 0;
  };

  return (
    <section className="rounded-3xl border-2 border-dashed border-[#D97757]/60 p-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-bold tracking-widest text-[#D97757]">
          PASSAPORTE COLALÁ
        </h2>
        <span className="rounded-full bg-[#D97757]/15 px-2.5 py-0.5 text-xs font-bold text-[#D97757]">
          {earned.length} de {data.total}
        </span>
      </div>
      <div className="mt-4 grid grid-cols-3 gap-3">
        {list.map((b) => (
          <button
            key={b.code}
            type="button"
            onClick={() => setOpen(b)}
            className="flex flex-col items-center gap-1.5 text-center"
          >
            <Stamp
              badge={b}
              state={stateOf(b)}
              progress={progressOf(b)}
              size={64}
            />
            <span className="text-xs font-semibold text-[#222]">{b.name}</span>
            <span className="text-[10px] text-[#7A716A]">
              {stateOf(b) === "earned" && b.awardedAt
                ? new Date(b.awardedAt).toLocaleDateString("pt-BR", {
                    day: "2-digit",
                    month: "short",
                  })
                : stateOf(b) === "progress"
                  ? `${Math.min(data.placesCount ?? 0, PROGRESS_TARGET[b.code])} de ${PROGRESS_TARGET[b.code]} lugares`
                  : "Em breve"}
            </span>
          </button>
        ))}
      </div>
      {open && (
        <BadgeSheet
          badge={open}
          state={stateOf(open)}
          placesCount={data.placesCount}
          onClose={() => setOpen(null)}
        />
      )}
    </section>
  );
}
