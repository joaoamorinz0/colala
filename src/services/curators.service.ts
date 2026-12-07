import { createSupabaseBrowserClient } from "@/lib/supabase";
import type { Collaborator } from "@/types/collaborator";
import type { CuratorHighlight } from "@/types/curator-highlight";
import type { Event } from "@/types/event";

const COLLABORATORS_TABLE = "collaborators";
const EVENTS_TABLE = "events";
const CURATOR_HIGHLIGHTS_TABLE = "curator_highlights";

const COLLABORATOR_COLUMNS = `
  id,
  nome,
  name,
  slug,
  instagram,
  instagram_url,
  website_url,
  avatar_url,
  logo_url,
  short_description,
  bio,
  tagline,
  about,
  areas,
  cover_image,
  layout_theme,
  cor_primaria,
  cor_secundaria,
  fonte,
  font_family,
  is_active,
  created_at,
  updated_at
`;

const EVENT_COLUMNS = `
  id,
  name,
  description,
  cover_image,
  category_id,
  place_id,
  collaborator_id,
  location_name,
  address,
  city,
  start_date,
  start_time,
  end_date,
  end_time,
  is_recurring,
  recurrence_frequency,
  recurrence_day_of_week,
  recurrence_day_of_month,
  recurrence_end_date,
  price,
  is_free,
  organizer_name,
  organizer_instagram,
  instagram,
  website,
  phone,
  additional_info,
  status,
  created_at,
  updated_at,
  category:categories(id, name, icon, slug, color),
  place:places!left(id, name, cover_image)
`;

function toIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** Busca uma curadoria ativa pelo slug (leitura pública via RLS). */
export async function fetchCuratorBySlug(
  slug: string,
): Promise<Collaborator | null> {
  const supabase = createSupabaseBrowserClient();
  if (!supabase) return null;

  const { data, error } = await supabase
    .from(COLLABORATORS_TABLE)
    .select(COLLABORATOR_COLUMNS)
    .eq("slug", slug)
    .eq("is_active", true)
    .maybeSingle();

  if (error) {
    console.error("[curators] fetch by slug error:", error);
    return null;
  }

  return (data as unknown as Collaborator | null) ?? null;
}

/** Lista todas as curadorias ativas. */
export async function fetchActiveCurators(): Promise<Collaborator[]> {
  const supabase = createSupabaseBrowserClient();
  if (!supabase) return [];

  const { data, error } = await supabase
    .from(COLLABORATORS_TABLE)
    .select(COLLABORATOR_COLUMNS)
    .eq("is_active", true)
    .order("nome", { ascending: true });

  if (error) {
    console.error("[curators] fetch active error:", error);
    return [];
  }

  return (data ?? []) as unknown as Collaborator[];
}

/** Próximos eventos publicados de uma curadoria (start_date >= hoje). */
export async function fetchUpcomingEventsByCurator(
  collaboratorId: string,
): Promise<Event[]> {
  const supabase = createSupabaseBrowserClient();
  if (!supabase) return [];

  const today = toIsoDate(new Date());

  const { data, error } = await supabase
    .from(EVENTS_TABLE)
    .select(EVENT_COLUMNS)
    .eq("status", "published")
    .eq("collaborator_id", collaboratorId)
    .or(`end_date.gte.${today},and(end_date.is.null,start_date.gte.${today})`)
    .order("start_date", { ascending: true });

  if (error) {
    console.error("[curators] fetch events by curator error:", error);
    return [];
  }

  return (data ?? []) as unknown as Event[];
}

/** Destaques visíveis de uma curadoria, ordenados por sort_order. */
export async function fetchVisibleHighlights(
  collaboratorId: string,
): Promise<CuratorHighlight[]> {
  const supabase = createSupabaseBrowserClient();
  if (!supabase) return [];

  const nowIso = new Date().toISOString();

  const { data, error } = await supabase
    .from(CURATOR_HIGHLIGHTS_TABLE)
    .select(
      `
      id,
      collaborator_id,
      kind,
      label,
      note,
      sort_order,
      visible_from,
      visible_until,
      event:events(id, name, cover_image),
      place:places(id, name, cover_image),
      post:curator_posts(id, title, image_url)
    `,
    )
    .eq("collaborator_id", collaboratorId)
    .or(`visible_from.is.null,visible_from.lte.${nowIso}`)
    .or(`visible_until.is.null,visible_until.gt.${nowIso}`)
    .order("sort_order", { ascending: true });

  if (error) {
    console.error("[curators] fetch highlights error:", error);
    return [];
  }

  return (data ?? []) as unknown as CuratorHighlight[];
}
