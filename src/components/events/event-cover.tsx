"use client";

import { useState, type ReactNode } from "react";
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

/** Foto da experiência quando houver e carregar; senão, a capa editorial padrão. */
export function EventCover({
  event,
  className,
  titleClassName,
  variant = "editorial",
  children,
  decorative = false,
  titleAs = "h3",
}: EventCoverProps) {
  const image = event.cover_image?.trim();
  // Guarda a URL que falhou: se a capa mudar, tenta a nova.
  const [failed, setFailed] = useState<string | null>(null);
  const showImage = !!image && failed !== image;
  const Title = titleAs;

  return (
    <div className={cn("relative isolate overflow-hidden", className)}>
      {showImage ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element -- URLs externas arbitrárias, mesmo padrão do resto do app */}
          <img
            src={image}
            alt={event.name}
            className="absolute inset-0 size-full object-cover"
            onError={() => setFailed(image)}
          />
          {!decorative && (
            <div className="absolute inset-x-0 bottom-0 z-[1] bg-gradient-to-t from-black/70 to-transparent p-5 pt-16">
              <Title
                className={cn(
                  "text-2xl leading-tight font-extrabold text-white",
                  titleClassName,
                )}
              >
                {event.name}
              </Title>
            </div>
          )}
        </>
      ) : (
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
      )}
      {decorative && !showImage ? (
        <span className="sr-only">{event.name}</span>
      ) : null}
      {children}
    </div>
  );
}
