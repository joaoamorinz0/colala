"use client";

import { useEffect, useState } from "react";
import { BadgeCheck, Crown, Compass, Link2, MapPin } from "lucide-react";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
import { cn } from "@/lib/utils";

export type ProfileBadge = {
  code: string;
  name: string;
  description: string | null;
};

const ICONS: Record<string, typeof BadgeCheck> = {
  first_checkin: MapPin,
  five_places: Compass,
  connected: Link2,
  curator: Crown,
  curator_regular: Compass,
};

const MAX_VISIBLE = 2;

/**
 * Chips de badge conquistados perto do nome. Até 2 chips + "+N"; qualquer um
 * abre o mesmo bottom sheet com a lista completa (nome + descrição), já que
 * um popover por chip exigiria posicionamento próprio — o sheet único cobre
 * a mesma necessidade (ver o significado do badge) com bem menos código.
 */
export function BadgeChipRow({
  badges,
  className,
}: {
  badges: ProfileBadge[];
  className?: string;
}) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (badges.length === 0) return null;

  const visible = badges.slice(0, MAX_VISIBLE);
  const hiddenCount = badges.length - visible.length;

  return (
    <>
      <div className={cn("flex flex-wrap items-center gap-1.5", className)}>
        {visible.map((badge) => {
          const Icon = ICONS[badge.code] ?? BadgeCheck;
          return (
            <button
              key={badge.code}
              type="button"
              onClick={() => setOpen(true)}
              aria-haspopup="dialog"
              className="bg-primary/10 text-primary inline-flex h-[26px] items-center gap-1 rounded-full px-2.5 text-xs font-semibold"
            >
              <Icon className="size-3" />
              {badge.name}
            </button>
          );
        })}
        {hiddenCount > 0 ? (
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-haspopup="dialog"
            className="bg-muted text-foreground inline-flex h-[26px] items-center rounded-full px-2.5 text-xs font-semibold"
          >
            +{hiddenCount}
          </button>
        ) : null}
      </div>

      <ResponsiveSheet
        open={open}
        onClose={() => setOpen(false)}
        title="Badges conquistados"
      >
        <ul className="space-y-3">
          {badges.map((badge) => {
            const Icon = ICONS[badge.code] ?? BadgeCheck;
            return (
              <li key={badge.code} className="flex items-start gap-3">
                <span className="bg-primary/10 text-primary flex size-9 shrink-0 items-center justify-center rounded-full">
                  <Icon className="size-4" />
                </span>
                <div>
                  <p className="text-sm font-bold text-[#222]">{badge.name}</p>
                  {badge.description ? (
                    <p className="text-xs text-[#6f6b66]">
                      {badge.description}
                    </p>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      </ResponsiveSheet>
    </>
  );
}
