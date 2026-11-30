"use client";

import type { ReactNode } from "react";
import { CoverFallback } from "@/components/ui/cover-fallback";
import { cn } from "@/lib/utils";
import type { Event } from "@/types/event";

export type EventCoverVariant = "editorial" | "compact";

export type EventCoverProps = {
  event: Pick<Event, "name" | "category" | "cover_image" | "place">;
  className?: string;
  titleClassName?: string;
  variant?: EventCoverVariant;
  children?: ReactNode;
  decorative?: boolean;
  titleAs?: "h1" | "h2" | "h3";
};

/** Capa editorial padrão: nenhuma imagem é usada sob texto. */
export function EventCover({
  event,
  className,
  titleClassName,
  variant = "editorial",
  children,
  decorative = false,
  titleAs = "h3",
}: EventCoverProps) {
  return (
    <div className={cn("relative isolate overflow-hidden", className)}>
      <CoverFallback
        category={event.category?.name}
        categoryColor={event.category?.color}
        categoryIcon={event.category?.icon}
        title={event.name}
        as={titleAs}
        contentClassName={cn(
          variant === "compact" && "p-[9cqw] pb-[11cqw]",
          titleClassName,
        )}
      />
      {decorative ? <span className="sr-only">{event.name}</span> : null}
      {children}
    </div>
  );
}
