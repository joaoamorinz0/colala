"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { SECTION_GAP } from "@/constants/design";
import { getEventLocationLabel } from "@/lib/event-format";
import {
  fetchHappeningNowEvents,
  type HappeningNowEvent,
} from "@/services/events.service";

function formatEndsAt(occurrenceEndsAt: string | null, isAllDay: boolean) {
  if (isAllDay) return "o dia todo";
  if (!occurrenceEndsAt) return null;

  const formatted = new Intl.DateTimeFormat("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Sao_Paulo",
  }).format(new Date(occurrenceEndsAt));

  return `até ${formatted}`;
}

function HappeningNowCard({ item }: { item: HappeningNowEvent }) {
  const { event, occurrenceEndsAt, isAllDay, label } = item;
  const locationLabel =
    event.category?.name ?? getEventLocationLabel(event) ?? null;
  const endsLabel = formatEndsAt(occurrenceEndsAt, isAllDay);
  const supportLabel = [locationLabel, endsLabel].filter(Boolean).join(", ");

  return (
    <Link
      href={`/experiencias/${event.slug}`}
      className="bg-muted relative h-[170px] w-[75%] shrink-0 snap-start overflow-hidden rounded-[20px]"
    >
      {event.cover_image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={event.cover_image}
          alt={event.name}
          className="absolute inset-0 size-full object-cover"
        />
      ) : null}
      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent" />

      <span className="bg-primary absolute top-3 left-3 rounded-full px-2.5 py-1 text-[11px] font-bold tracking-wide text-white uppercase">
        {label}
      </span>

      <div className="absolute inset-x-3 bottom-3">
        <p className="line-clamp-1 text-lg font-bold text-white">
          {event.name}
        </p>
        {supportLabel ? (
          <p className="line-clamp-1 text-xs text-white/80">{supportLabel}</p>
        ) : null}
      </div>
    </Link>
  );
}

export function HappeningNowSection() {
  const happeningNowQuery = useQuery({
    queryKey: ["discover-happening-now"],
    queryFn: fetchHappeningNowEvents,
  });

  if (happeningNowQuery.isLoading) {
    return (
      <section className={SECTION_GAP}>
        <div className="flex items-center gap-2">
          <span className="bg-primary size-2 animate-pulse rounded-full" />
          <h2 className="text-foreground text-xl font-extrabold tracking-tight">
            Acontecendo agora
          </h2>
        </div>
        <div className="flex gap-3 overflow-x-auto">
          {[0, 1].map((key) => (
            <div
              key={key}
              className="bg-muted h-[170px] w-[75%] shrink-0 animate-pulse rounded-[20px]"
            />
          ))}
        </div>
      </section>
    );
  }

  const items = happeningNowQuery.data ?? [];

  if (happeningNowQuery.isError || items.length === 0) {
    return null;
  }

  const title = items[0].label === "ao vivo" ? "Acontecendo agora" : "Hoje";

  return (
    <section className={SECTION_GAP}>
      <div className="flex items-center gap-2">
        <span className="bg-primary size-2 animate-pulse rounded-full" />
        <h2 className="text-foreground text-xl font-extrabold tracking-tight">
          {title}
        </h2>
      </div>

      <div className="-mx-page-x px-page-x flex snap-x snap-mandatory scrollbar-none gap-3 overflow-x-auto">
        {items.map((item) => (
          <HappeningNowCard key={item.event.id} item={item} />
        ))}
      </div>
    </section>
  );
}
