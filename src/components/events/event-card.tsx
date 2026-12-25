import Link from "next/link";
import { CalendarClock, MapPin } from "lucide-react";
import { CARD_SURFACE } from "@/constants/design";
import { cn } from "@/lib/utils";
import {
  formatEventDateLabel,
  formatDayMonth,
  getEventLocationLabel,
  getEventPriceLabel,
} from "@/lib/event-format";
import type { Event } from "@/types/event";
import { CategoryIcon } from "@/components/events/category-icon";
import { EventCover } from "@/components/events/event-cover";

export type EventCardProps = {
  event: Event;
  className?: string;
};

/**
 * Card de evento com data em destaque ("23 AGO"), visualmente
 * diferente dos cards de place.
 */
export function EventCard({ event, className }: EventCardProps) {
  const { day, month } = formatDayMonth(event.start_date);
  const locationLabel = getEventLocationLabel(event);
  const priceLabel = getEventPriceLabel(event);
  const curatorFirstName = event.collaborator?.nome?.split(" ")[0];

  return (
    <Link
      href={`/experiencias/${event.slug}`}
      className={cn("block", className)}
    >
      <article
        className={cn(
          CARD_SURFACE,
          "group hover:shadow-soft overflow-hidden p-0 transition-all",
        )}
      >
        <EventCover
          event={event}
          decorative
          className="aspect-[5/4] w-full transition-transform duration-500 group-hover:scale-[1.015]"
          titleClassName="max-w-[76%]"
        />

        <div className="flex items-start gap-3 p-4">
          <div className="bg-primary text-primary-foreground flex h-14 w-12 shrink-0 flex-col items-center justify-center rounded-xl">
            <span className="text-lg leading-none font-extrabold">{day}</span>
            <span className="mt-0.5 text-[10px] font-bold tracking-widest">
              {month}
            </span>
          </div>

          <div className="min-w-0 flex-1">
            <p className="text-foreground text-sm font-semibold">
              {formatEventDateLabel(event)}
            </p>
            {curatorFirstName && (
              <p className="text-muted-foreground mt-0.5 text-[11px]">
                Indicado por {curatorFirstName}
              </p>
            )}
            {locationLabel && (
              <p className="text-muted-foreground mt-1 flex items-center gap-1 text-xs">
                <MapPin className="size-3 shrink-0" />
                <span className="line-clamp-1">{locationLabel}</span>
              </p>
            )}

            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {event.category && (
                <span className="text-muted-foreground inline-flex items-center gap-1 text-[11px] font-medium">
                  <CategoryIcon name={event.category.name} className="size-3" />
                  {event.category.name}
                </span>
              )}
              {event.is_recurring && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700">
                  <CalendarClock className="size-3" />
                  Recorrente
                </span>
              )}
              <span
                className={cn(
                  "inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold",
                  priceLabel === "Gratuito"
                    ? "bg-emerald-100 text-emerald-700"
                    : "bg-primary/10 text-primary",
                )}
              >
                {priceLabel}
              </span>
            </div>
          </div>
        </div>
      </article>
    </Link>
  );
}
