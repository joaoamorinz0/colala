import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { cache } from "react";
import {
  ArrowLeft,
  CalendarClock,
  ChevronRight,
  Globe,
  Instagram,
  MapPin,
  Phone,
  Repeat,
  Ticket,
  User,
} from "lucide-react";
import { Navbar } from "@/components/navigation/navbar";
import { APP_SHELL } from "@/constants/design";
import { cn } from "@/lib/utils";
import {
  formatDayMonth,
  formatEventDateLabel,
  formatRecurrenceLabel,
  getEventPriceLabel,
} from "@/lib/event-format";
import { fetchEventById } from "@/services/events.service";
import { SITE_URL } from "@/lib/site-url";

// generateMetadata e a página compartilham uma única consulta por request.
const getEvent = cache(fetchEventById);
import { EventCuratorSection } from "@/components/events/event-curator-section";
import { EventCover } from "@/components/events/event-cover";

type EventPageProps = {
  params: Promise<{ slug: string }>;
};

function InfoRow({
  icon: Icon,
  label,
  href,
  external,
}: {
  icon: React.ElementType;
  label: string;
  href?: string;
  external?: boolean;
}) {
  const inner = (
    <div className="group flex items-center gap-3">
      <div className="group-hover:bg-primary/10 group-hover:text-primary flex size-9 shrink-0 items-center justify-center rounded-xl bg-gray-100 text-gray-600 transition-colors">
        <Icon className="size-4" />
      </div>
      <span className="flex-1 text-sm leading-snug break-words text-gray-700">
        {label}
      </span>
      {href && (
        <ChevronRight className="group-hover:text-primary size-4 shrink-0 text-gray-400 transition-colors" />
      )}
    </div>
  );

  if (href) {
    return (
      <a
        href={href}
        target={external ? "_blank" : undefined}
        rel={external ? "noopener noreferrer" : undefined}
        className="block"
      >
        {inner}
      </a>
    );
  }
  return inner;
}

export async function generateMetadata({
  params,
}: EventPageProps): Promise<Metadata> {
  const { slug } = await params;
  const event = await getEvent(slug);
  if (!event) return { title: "Experiência" };
  const description =
    event.description?.slice(0, 160) ?? "Descubra esta experiência no Colalá.";
  const url = `${SITE_URL}/experiencias/${event.slug}`;
  const images = event.cover_image ? [event.cover_image] : undefined;
  return {
    title: event.name,
    description,
    alternates: { canonical: url },
    openGraph: { title: event.name, description, url, images },
    twitter: {
      card: images ? "summary_large_image" : "summary",
      title: event.name,
      description,
      images,
    },
  };
}

export default async function ExperienceDetailPage({ params }: EventPageProps) {
  const { slug } = await params;
  const event = await getEvent(slug);

  if (!event) {
    notFound();
  }
  // Link antigo por id → URL canônica (308).
  if (slug !== event.slug) {
    permanentRedirect(`/experiencias/${event.slug}`);
  }

  const { day, month } = formatDayMonth(event.start_date);
  const dateLabel = formatEventDateLabel(event);
  const recurrenceLabel = formatRecurrenceLabel(event);
  const priceLabel = getEventPriceLabel(event);
  const isFree = priceLabel === "Gratuito";

  return (
    <div className={cn(APP_SHELL, "bg-background relative min-h-dvh")}>
      <EventCover
        event={event}
        titleAs="h1"
        className="h-[52vh] max-h-[500px] min-h-[330px] w-full"
        titleClassName="max-w-[76%]"
      >
        <div className="pt-safe absolute inset-x-0 top-0 z-[2] flex items-center justify-between p-4">
          <Link
            href="/experiencias"
            aria-label="Voltar para experiências"
            className="flex size-11 items-center justify-center rounded-full bg-white/80 text-[#222222] shadow-lg ring-1 ring-black/10 backdrop-blur-xl transition-all hover:bg-white active:scale-90"
          >
            <ArrowLeft className="size-5" />
          </Link>
        </div>
      </EventCover>

      <div className="space-y-6 px-5 pt-5 pb-16">
        <div className="flex items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="bg-primary text-primary-foreground flex size-14 shrink-0 flex-col items-center justify-center rounded-2xl">
              <span className="text-xl leading-none font-extrabold">{day}</span>
              <span className="mt-0.5 text-[10px] font-bold tracking-widest">
                {month}
              </span>
            </div>
            <div className="min-w-0">
              <p className="text-foreground text-sm font-bold">{dateLabel}</p>
              {recurrenceLabel && (
                <p className="text-primary mt-1 flex items-center gap-1 text-xs font-semibold">
                  <Repeat className="size-3.5 shrink-0" />
                  {recurrenceLabel}
                </p>
              )}
            </div>
          </div>

          <span
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-bold",
              isFree
                ? "bg-emerald-100 text-emerald-700"
                : "bg-primary/10 text-primary",
            )}
          >
            <Ticket className="size-4" />
            {priceLabel}
          </span>
        </div>

        <section className="space-y-3">
          <h2 className="text-foreground text-base font-bold">Local</h2>
          {event.place ? (
            <Link
              href={`/place/${event.place.id}`}
              className="group border-border bg-card hover:shadow-soft flex items-center gap-3 rounded-2xl border p-3 transition-all"
            >
              <div className="bg-primary/10 text-primary flex size-9 shrink-0 items-center justify-center rounded-xl">
                <MapPin className="size-4" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-muted-foreground text-xs">Realizado em</p>
                <p className="text-foreground group-hover:text-primary text-sm font-bold transition-colors">
                  {event.place.name}
                </p>
              </div>
              <ChevronRight className="text-muted-foreground group-hover:text-primary size-4 shrink-0 transition-colors" />
            </Link>
          ) : (
            <InfoRow
              icon={MapPin}
              label={
                [event.location_name, event.address, event.city]
                  .filter(Boolean)
                  .join(", ") || "Local a definir"
              }
            />
          )}
        </section>

        <div className="h-px bg-gray-100" />

        {((event.collaborator && event.collaborator?.id) ||
          (event.curators && event.curators.length > 0)) && (
          <>
            <EventCuratorSection
              curators={
                event.curators && event.curators.length > 0
                  ? event.curators
                  : event.collaborator
                    ? [event.collaborator]
                    : []
              }
            />
            <div className="h-px bg-gray-100" />
          </>
        )}

        {event.description && (
          <>
            <section className="space-y-1.5">
              <h2 className="text-foreground text-base font-bold">Sobre</h2>
              <p className="text-foreground/80 text-sm leading-relaxed whitespace-pre-line">
                {event.description}
              </p>
            </section>
            <div className="h-px bg-gray-100" />
          </>
        )}

        {(event.organizer_name || event.organizer_instagram) && (
          <>
            <section className="space-y-3">
              <h2 className="text-foreground text-base font-bold">
                Organização
              </h2>
              {event.organizer_name && (
                <InfoRow icon={User} label={event.organizer_name} />
              )}
              {event.organizer_instagram && (
                <InfoRow
                  icon={Instagram}
                  label={`@${event.organizer_instagram.replace(/^@/, "")}`}
                  href={`https://instagram.com/${event.organizer_instagram.replace(/^@/, "")}`}
                  external
                />
              )}
            </section>
            <div className="h-px bg-gray-100" />
          </>
        )}

        {(event.instagram || event.website || event.phone) && (
          <>
            <section className="space-y-3">
              <h2 className="text-foreground text-base font-bold">
                Contatos do evento
              </h2>
              {event.instagram && (
                <InfoRow
                  icon={Instagram}
                  label={`@${event.instagram.replace(/^@/, "")}`}
                  href={`https://instagram.com/${event.instagram.replace(/^@/, "")}`}
                  external
                />
              )}
              {event.website && (
                <InfoRow
                  icon={Globe}
                  label={event.website.replace(/^https?:\/\//, "")}
                  href={event.website}
                  external
                />
              )}
              {event.phone && (
                <InfoRow
                  icon={Phone}
                  label={event.phone}
                  href={`tel:${event.phone.replace(/\D/g, "")}`}
                />
              )}
            </section>
            <div className="h-px bg-gray-100" />
          </>
        )}

        {event.additional_info && (
          <section className="space-y-1.5">
            <h2 className="text-foreground text-base font-bold">
              Informações adicionais
            </h2>
            <p className="text-foreground/80 text-sm leading-relaxed whitespace-pre-line">
              {event.additional_info}
            </p>
          </section>
        )}

        {event.is_recurring && event.recurrence_end_date && (
          <p className="text-muted-foreground flex items-center gap-1.5 text-xs">
            <CalendarClock className="size-3.5 shrink-0" />
            Ocorre até{" "}
            {new Intl.DateTimeFormat("pt-BR", {
              day: "numeric",
              month: "long",
              year: "numeric",
            }).format(new Date(`${event.recurrence_end_date}T12:00:00`))}
          </p>
        )}
      </div>

      <Navbar />
    </div>
  );
}
