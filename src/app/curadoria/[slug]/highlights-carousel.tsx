import type { CuratorHighlight } from "@/types/curator-highlight";

export type HighlightsCarouselProps = {
  highlights: CuratorHighlight[];
  curatorName: string;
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

/**
 * Carrossel de destaques da curadoria: cada card lê como recomendação
 * pessoal ("fala da curadora"), não como anúncio.
 */
export function HighlightsCarousel({
  highlights,
  curatorName,
}: HighlightsCarouselProps) {
  if (highlights.length === 0) return null;

  return (
    <section className="space-y-stack-md">
      <h2 className="text-foreground text-xl font-extrabold tracking-tight">
        Destaques
      </h2>

      <div className="-mx-page-x px-page-x flex snap-x snap-mandatory scrollbar-none gap-3 overflow-x-auto">
        {highlights.map((highlight) => {
          const image = getHighlightImage(highlight);
          const title = getHighlightTitle(highlight);

          return (
            <div
              key={highlight.id}
              className="border-border bg-card w-[78%] max-w-[300px] shrink-0 snap-start overflow-hidden rounded-[20px] border"
            >
              {image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={image}
                  alt={title ?? ""}
                  className="h-32 w-full object-cover"
                />
              ) : null}

              <div className="space-y-1.5 p-4">
                {highlight.label ? (
                  <p className="text-primary text-[11px] font-bold tracking-[0.08em] uppercase">
                    {highlight.label}
                  </p>
                ) : null}

                {title ? (
                  <p className="text-card-foreground text-sm font-semibold">
                    {title}
                  </p>
                ) : null}

                {highlight.note ? (
                  <p className="text-muted-foreground text-sm leading-relaxed italic">
                    &ldquo;{highlight.note}&rdquo;
                    <span className="text-muted-foreground mt-1 block text-xs not-italic">
                      — {curatorName}
                    </span>
                  </p>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
