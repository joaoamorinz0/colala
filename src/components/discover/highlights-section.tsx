import Link from "next/link";
import { Star } from "lucide-react";
import { SECTION_GAP } from "@/constants/design";
import type { Place } from "@/types/place";

export type HighlightsSectionProps = {
  places: Place[];
  isLoading?: boolean;
};

/**
 * Seção "Destaques" do Discover: cards em retrato (4:5), nunca mais
 * largos do que altos. Substitui o antigo PlacesCarouselSection "Destaques".
 */
export function HighlightsSection({
  places,
  isLoading = false,
}: HighlightsSectionProps) {
  if (!isLoading && places.length === 0) {
    return null;
  }

  return (
    <section className={SECTION_GAP}>
      <div className="flex items-center gap-2">
        <Star className="text-primary size-5" />
        <h2 className="text-foreground text-xl font-extrabold tracking-tight">
          Destaques
        </h2>
      </div>

      {isLoading ? (
        <div className="flex gap-3 overflow-x-auto">
          {[0, 1].map((key) => (
            <div
              key={key}
              className="bg-muted aspect-[4/5] w-[70%] max-w-[280px] shrink-0 animate-pulse rounded-[20px]"
            />
          ))}
        </div>
      ) : (
        <div className="-mx-page-x px-page-x flex snap-x snap-mandatory scrollbar-none gap-3 overflow-x-auto">
          {places.map((place) => (
            <Link
              key={place.id}
              href={`/place/${place.id}`}
              className="bg-muted relative aspect-[4/5] w-[70%] max-w-[280px] shrink-0 snap-start overflow-hidden rounded-[20px]"
            >
              {place.cover_image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={place.cover_image}
                  alt={place.name}
                  className="absolute inset-0 size-full object-cover"
                />
              ) : null}
              <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />

              <div className="absolute inset-x-3 bottom-3">
                <p className="line-clamp-1 text-lg font-bold text-white">
                  {place.name}
                </p>
                {place.neighborhood ? (
                  <p className="line-clamp-1 text-xs text-white/70">
                    {place.neighborhood}
                  </p>
                ) : null}
              </div>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
