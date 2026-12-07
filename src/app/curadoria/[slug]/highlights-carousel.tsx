"use client";

import { useQuery } from "@tanstack/react-query";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Check } from "lucide-react";
import type { CuratorHighlight } from "@/types/curator-highlight";
import {
  fetchEventInterestCounts,
  type EventInterestCount,
} from "@/services/curators.service";
import { addEventWantToGo } from "@/services/plans.service";
import { useSupabase } from "@/providers/supabase-provider";
import { getEventPriceLabel } from "@/lib/event-format";
import { formatDayMonth } from "@/lib/event-format";
import { getAccessibleBrandColor } from "@/lib/color-contrast";
import { EditorialCover } from "@/components/curators/editorial-cover";
import { ItemActionsMenu } from "@/components/curators/item-actions-menu";
import type { Event } from "@/types/event";

export type HighlightsCarouselProps = {
  highlights: CuratorHighlight[];
  curatorName: string;
  curatorColor: string;
  canManage?: boolean;
  onEdit?: (highlight: CuratorHighlight) => void;
  onDelete?: (id: string) => void;
};

function getHighlightImage(highlight: CuratorHighlight): string | null {
  return (
    highlight.event?.cover_image ??
    highlight.place?.cover_image ??
    highlight.post?.image_url ??
    null
  );
}

function getHighlightTitle(highlight: CuratorHighlight): string | null {
  return (
    highlight.event?.name ??
    highlight.place?.name ??
    highlight.post?.title ??
    null
  );
}

/** "acaba em Xd" / "acaba em Xh" a partir do visible_until mais próximo. */
export function getDeadlineLabel(
  highlights: CuratorHighlight[],
): string | null {
  const now = Date.now();
  const deadlines = highlights
    .map((h) => (h.visible_until ? new Date(h.visible_until).getTime() : null))
    .filter((t): t is number => t !== null && t > now);
  if (deadlines.length === 0) return null;
  const closest = Math.min(...deadlines);
  const diffMs = closest - now;
  const hours = diffMs / (1000 * 60 * 60);
  if (hours < 24) return `acaba em ${Math.max(1, Math.round(hours))}h`;
  return `acaba em ${Math.round(hours / 24)}d`;
}

function HighlightCard({
  highlight,
  curatorColor,
  canManage,
  onEdit,
  onDelete,
}: {
  highlight: CuratorHighlight;
  curatorColor: string;
  canManage?: boolean;
  onEdit?: () => void;
  onDelete?: () => void;
}) {
  const router = useRouter();
  const { client, user } = useSupabase();
  const queryClient = useQueryClient();
  const image = getHighlightImage(highlight);
  const title = getHighlightTitle(highlight);
  const eventId = highlight.event?.id ?? null;

  const interestQuery = useQuery({
    queryKey: ["event-interest", eventId],
    queryFn: () => fetchEventInterestCounts(eventId ? [eventId] : []),
    enabled: Boolean(eventId),
  });
  const wantToGo =
    (interestQuery.data as EventInterestCount[] | undefined)?.find(
      (row) => row.event_id === eventId,
    )?.want_to_go ?? 0;

  const [added, setAdded] = useState(false);
  const wantToGoColor = getAccessibleBrandColor(curatorColor);

  const wantToGoMutation = useMutation({
    mutationFn: async () => {
      if (!client || !user || !eventId) {
        router.push(
          `/login?redirectTo=${encodeURIComponent(window.location.pathname)}`,
        );
        return;
      }
      await addEventWantToGo(client, user.id, eventId);
    },
    onMutate: () => setAdded(true),
    onError: () => setAdded(false),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["event-interest", eventId] });
    },
  });

  if (highlight.kind === "note") {
    return (
      <div
        className="relative w-[250px] shrink-0 snap-start overflow-hidden rounded-[20px] p-5"
        style={{ backgroundColor: curatorColor }}
      >
        {canManage && (
          <ItemActionsMenu
            className="absolute top-3 right-3"
            onEdit={onEdit}
            onDelete={() => onDelete?.()}
            confirmMessage="Excluir este destaque? Isso não pode ser desfeito."
          />
        )}
        <p
          className="font-serif text-base leading-relaxed text-white italic"
          style={{ aspectRatio: "4/5" }}
        >
          &ldquo;{highlight.note}&rdquo;
        </p>
      </div>
    );
  }

  return (
    <div className="w-[250px] shrink-0 snap-start overflow-hidden rounded-[20px] bg-white">
      <div className="relative aspect-[4/5] w-full">
        {canManage && (
          <ItemActionsMenu
            className="absolute top-3 right-3 z-10"
            onEdit={onEdit}
            onDelete={() => onDelete?.()}
            confirmMessage="Excluir este destaque? Isso não pode ser desfeito."
          />
        )}
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={image}
            alt={title ?? ""}
            className="size-full object-cover"
          />
        ) : (
          <EditorialCover
            color={curatorColor}
            title={title ?? ""}
            showText={false}
            className="size-full"
          />
        )}

        {highlight.kind === "event" &&
          highlight.event &&
          getPillLabel(highlight.event as unknown as Event) && (
            <span className="absolute top-3 left-3 inline-flex items-center rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-[#241F1C]">
              {getPillLabel(highlight.event as unknown as Event)}
            </span>
          )}

        <div className="absolute inset-x-0 bottom-0 space-y-1.5 bg-gradient-to-t from-black/70 to-transparent p-4">
          {title ? (
            <p className="text-sm font-semibold text-white">{title}</p>
          ) : null}
          {highlight.note ? (
            <p className="font-serif text-sm leading-snug text-white/90 italic">
              &ldquo;{highlight.note}&rdquo;
            </p>
          ) : null}
          <div className="flex items-center justify-between pt-1">
            {eventId && wantToGo + (added ? 1 : 0) > 0 ? (
              <span className="text-xs font-medium text-white/80">
                {wantToGo + (added ? 1 : 0)}{" "}
                {wantToGo + (added ? 1 : 0) === 1 ? "quer ir" : "querem ir"}
              </span>
            ) : (
              <span />
            )}
            {eventId && (
              <button
                type="button"
                aria-label={added ? "Na sua lista" : "Quero ir"}
                onClick={() => wantToGoMutation.mutate()}
                disabled={wantToGoMutation.isPending || added}
                style={{ backgroundColor: wantToGoColor }}
                className="inline-flex h-9 items-center gap-1 rounded-full px-3.5 text-xs font-bold text-white focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none disabled:opacity-80"
              >
                {added && <Check className="size-3.5" />}
                {added ? "Na sua lista" : "Quero ir"}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function getPillLabel(event: Event): string | null {
  if (!event.start_date) return null;
  const { day, month } = formatDayMonth(event.start_date);
  const price = getEventPriceLabel(event);
  return `${day} ${month} · ${price}`;
}

/**
 * Carrossel "Pra esse fim de semana": destaques 4:5 de 250px, snap-x.
 */
export function HighlightsCarousel({
  highlights,
  curatorName,
  curatorColor,
  canManage,
  onEdit,
  onDelete,
}: HighlightsCarouselProps) {
  if (highlights.length === 0) return null;

  const deadlineLabel = getDeadlineLabel(highlights);

  return (
    <section className="space-y-3">
      <div className="flex items-end justify-between gap-3">
        <div>
          <p
            className="text-[11px] font-bold tracking-[0.12em] uppercase"
            style={{ color: "#B4482C" }}
          >
            SELEÇÃO DA {curatorName.toUpperCase()}
          </p>
          <h2 className="font-serif text-xl font-bold text-[#241F1C]">
            Pra esse fim de semana
          </h2>
        </div>
        {deadlineLabel && (
          <span className="shrink-0 pb-1 text-xs font-medium text-[#6B625B]">
            {deadlineLabel}
          </span>
        )}
      </div>

      <div className="-mx-page-x px-page-x flex snap-x snap-mandatory scrollbar-none gap-3 overflow-x-auto pb-1">
        {highlights.map((highlight) => (
          <HighlightCard
            key={highlight.id}
            highlight={highlight}
            curatorColor={curatorColor}
            canManage={canManage}
            onEdit={onEdit ? () => onEdit(highlight) : undefined}
            onDelete={onDelete ? () => onDelete(highlight.id) : undefined}
          />
        ))}
      </div>
    </section>
  );
}
