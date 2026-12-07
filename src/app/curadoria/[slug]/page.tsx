import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  fetchCuratorBySlug,
  fetchUpcomingEventsByCurator,
  fetchVisibleHighlights,
} from "@/services/curators.service";
import { CuratorPageClient } from "./curator-page-client";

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

  return (
    <CuratorPageClient
      curator={curator}
      initialEvents={events}
      initialHighlights={highlights}
    />
  );
}
