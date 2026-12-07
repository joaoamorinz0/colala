import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CalendarDays, Globe, Instagram } from "lucide-react";
import { Navbar } from "@/components/navigation/navbar";
import { EmptyState } from "@/components/layout";
import { EventCard } from "@/components/events/event-card";
import { APP_SHELL, PAGE_X, SECTION_GAP } from "@/constants/design";
import { cn } from "@/lib/utils";
import {
  fetchCuratorBySlug,
  fetchUpcomingEventsByCurator,
  fetchVisibleHighlights,
} from "@/services/curators.service";
import { HighlightsCarousel } from "./highlights-carousel";

type CuratorPageProps = {
  params: Promise<{ slug: string }>;
};

function decodeSlug(slug: string) {
  try {
    return decodeURIComponent(slug);
  } catch {
    return slug;
  }
}

function toSafeUrl(value: string | null | undefined): string {
  const trimmed = value?.trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

function toInstagramUrl(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  const normalized = trimmed
    .replace(/^@/, "")
    .replace(/^https?:\/\//i, "")
    .replace(/^www\./i, "")
    .replace(/^instagram\.com\//i, "");
  if (!normalized) return null;
  return `https://instagram.com/${normalized}`;
}

export async function generateMetadata({
  params,
}: CuratorPageProps): Promise<Metadata> {
  const { slug } = await params;
  const curator = await fetchCuratorBySlug(decodeSlug(slug));
  const displayName = curator?.name ?? curator?.nome ?? "Curadoria";

  return {
    title: displayName,
    description:
      curator?.tagline ??
      curator?.short_description ??
      `Curadoria editorial de ${displayName} no Colalá.`,
  };
}

export default async function CuratorPage({ params }: CuratorPageProps) {
  const { slug } = await params;
  const curator = await fetchCuratorBySlug(decodeSlug(slug));

  if (!curator) {
    notFound();
  }

  const [events, highlights] = await Promise.all([
    fetchUpcomingEventsByCurator(curator.id),
    fetchVisibleHighlights(curator.id),
  ]);

  const displayName = curator.name ?? curator.nome ?? "Curadoria";
  const cover = curator.cover_image || curator.avatar_url || curator.logo_url;
  const avatar = curator.avatar_url || curator.logo_url;
  const tagline = curator.tagline || curator.short_description;
  const about = curator.about || curator.bio;
  const areas = curator.areas ?? [];
  const siteUrl = toSafeUrl(curator.website_url);
  const instagramUrl = toInstagramUrl(
    curator.instagram_url ?? curator.instagram ?? null,
  );

  return (
    <div className={cn(APP_SHELL, "bg-background relative min-h-dvh")}>
      <div className={cn(PAGE_X, "pt-8 pb-36", SECTION_GAP)}>
        {/* Capa */}
        <section className="space-y-4">
          {cover && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={cover}
              alt={displayName}
              className="rounded-card-lg h-40 w-full object-cover"
            />
          )}

          <div className="flex items-start gap-3">
            <div className="border-border bg-muted text-muted-foreground flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-full border text-base font-bold">
              {avatar ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={avatar}
                  alt={displayName}
                  className="size-full object-cover"
                />
              ) : (
                displayName
                  .split(" ")
                  .map((part) => part[0])
                  .join("")
                  .slice(0, 2)
                  .toUpperCase()
              )}
            </div>

            <div className="min-w-0 flex-1">
              <p className="text-muted-foreground text-[11px] font-semibold tracking-[0.2em] uppercase">
                Curadoria
              </p>
              <h1 className="text-foreground mt-1 text-2xl font-extrabold tracking-tight">
                {displayName}
              </h1>
              {tagline && (
                <p className="text-muted-foreground mt-1 text-sm leading-relaxed">
                  {tagline}
                </p>
              )}
            </div>
          </div>

          {areas.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {areas.map((area) => (
                <span
                  key={area}
                  className="border-border bg-card text-card-foreground inline-flex h-8 items-center rounded-full border px-3 text-xs font-semibold"
                >
                  {area}
                </span>
              ))}
            </div>
          )}

          {(siteUrl || instagramUrl) && (
            <div className="text-muted-foreground flex flex-wrap gap-4 text-sm">
              {instagramUrl && (
                <a
                  href={instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-foreground inline-flex items-center gap-1.5"
                >
                  <Instagram className="size-4" />
                  <span>
                    {instagramUrl
                      .replace(/^https?:\/\//, "")
                      .replace(/^www\./, "")}
                  </span>
                </a>
              )}
              {siteUrl && (
                <a
                  href={siteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-foreground inline-flex items-center gap-1.5"
                >
                  <Globe className="size-4" />
                  <span>
                    {siteUrl.replace(/^https?:\/\//, "").replace(/^www\./, "")}
                  </span>
                </a>
              )}
            </div>
          )}
        </section>

        <HighlightsCarousel highlights={highlights} curatorName={displayName} />

        {/* Agenda */}
        <section className={SECTION_GAP}>
          <div className="flex items-center gap-2">
            <CalendarDays className="text-primary size-5" />
            <h2 className="text-foreground text-xl font-extrabold tracking-tight">
              Agenda
            </h2>
          </div>

          {events.length > 0 ? (
            <div className="space-y-stack-sm">
              {events.map((event) => (
                <EventCard key={event.id} event={event} />
              ))}
            </div>
          ) : (
            <EmptyState
              icon={CalendarDays}
              title="Nenhum evento por aqui ainda"
              description={`${displayName} ainda não tem eventos programados. Volte em breve.`}
            />
          )}
        </section>

        {/* Sobre */}
        {about && (
          <section className={SECTION_GAP}>
            <h2 className="text-foreground text-xl font-extrabold tracking-tight">
              Sobre
            </h2>
            <p className="text-muted-foreground text-sm leading-relaxed whitespace-pre-line">
              {about}
            </p>
          </section>
        )}

        <footer className="border-border text-muted-foreground mt-8 border-t pt-6 text-center text-xs">
          Curadoria editorial no Colalá
        </footer>
      </div>
      <Navbar />
    </div>
  );
}
