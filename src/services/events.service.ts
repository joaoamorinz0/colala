import { createSupabaseBrowserClient } from "@/lib/supabase";
import type { Event } from "@/types/event";

const EVENTS_TABLE = "events";

const EVENT_COLUMNS = `
  id,
  name,
  slug,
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
  place:places!left(id, name, cover_image),
  collaborator:collaborators!left(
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
    cor_primaria,
    cor_secundaria,
    fonte,
    font_family,
    is_active
  )
`;

function toIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export type FetchEventsOptions = {
  /** Apenas eventos com start_date >= hoje (padrão: true). */
  upcomingOnly?: boolean;
  categoryId?: string | null;
  freeOnly?: boolean;
  limit?: number;
};

/**
 * Busca eventos publicados (leitura pública via RLS).
 * Recorrentes são incluídos normalmente — a listagem usa start_date
 * como data de referência.
 */
export async function fetchEvents(
  options: FetchEventsOptions = {},
): Promise<Event[]> {
  const supabase = createSupabaseBrowserClient();
  if (!supabase) {
    console.warn(
      "[events] Supabase client não configurado (browser). Verifique NEXT_PUBLIC_SUPABASE_* env vars.",
    );
    return [];
  }

  const { upcomingOnly = true, categoryId, freeOnly, limit } = options;

  let request = supabase
    .from(EVENTS_TABLE)
    .select(EVENT_COLUMNS)
    .eq("status", "published")
    .order("start_date", { ascending: true });

  if (upcomingOnly) {
    const today = toIsoDate(new Date());
    // Include events that haven't finished yet: either end_date >= today
    // or events without end_date but with start_date >= today.
    // PostgREST OR with grouped AND: `end_date.gte.today,(end_date.is.null,start_date.gte.today)`
    request = request.or(
      `end_date.gte.${today},and(end_date.is.null,start_date.gte.${today})`,
    );
  }

  if (categoryId) {
    request = request.eq("category_id", categoryId);
  }

  if (freeOnly) {
    request = request.eq("is_free", true);
  }

  if (limit) {
    request = request.limit(limit);
  }

  const { data, error } = await request;

  if (error) {
    console.error("[events] fetch error:", error);
    throw error;
  }

  if (!data || (Array.isArray(data) && data.length === 0)) {
    console.info(
      "[events] fetch returned no rows (maybe no published events or RLS).",
      {
        upcomingOnly,
        categoryId,
        freeOnly,
        limit,
        returned: Array.isArray(data) ? data.length : 0,
      },
    );
  } else {
    console.info(
      "[events] fetch returned rows:",
      Array.isArray(data) ? data.length : 1,
    );
  }

  return (data ?? []) as unknown as Event[];
}

export type HappeningNowEvent = {
  event: Event;
  occurrenceEndsAt: string | null;
  isAllDay: boolean;
  label: "ao vivo" | "hoje";
};

/**
 * Eventos acontecendo agora (events_happening_now RPC); se não houver
 * nenhum, cai para events_today com etiqueta "hoje".
 */
export async function fetchHappeningNowEvents(): Promise<HappeningNowEvent[]> {
  const supabase = createSupabaseBrowserClient();
  if (!supabase) return [];

  async function loadOccurrences(
    rpcName: "events_happening_now" | "events_today",
  ) {
    const { data, error } = await supabase!.rpc(rpcName);
    if (error) {
      console.error(`[events] ${rpcName} error:`, error);
      return [];
    }
    return (data ?? []) as Array<{
      event_id: string;
      occurrence_starts_at: string | null;
      occurrence_ends_at: string | null;
      is_all_day: boolean;
    }>;
  }

  let occurrences = await loadOccurrences("events_happening_now");
  let label: "ao vivo" | "hoje" = "ao vivo";

  if (occurrences.length === 0) {
    occurrences = await loadOccurrences("events_today");
    label = "hoje";
  }

  if (occurrences.length === 0) return [];

  const eventIds = [...new Set(occurrences.map((item) => item.event_id))];

  const { data, error } = await supabase
    .from(EVENTS_TABLE)
    .select(EVENT_COLUMNS)
    .in("id", eventIds)
    .eq("status", "published");

  if (error) {
    console.error("[events] fetch happening-now events error:", error);
    return [];
  }

  const eventsById = new Map(
    ((data ?? []) as unknown as Event[]).map((event) => [event.id, event]),
  );

  return occurrences
    .filter((occurrence) => eventsById.has(occurrence.event_id))
    .map((occurrence) => ({
      event: eventsById.get(occurrence.event_id)!,
      occurrenceEndsAt: occurrence.occurrence_ends_at,
      isAllDay: occurrence.is_all_day,
      label,
    }));
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Busca por slug; UUIDs (links antigos) caem no id. */
export async function fetchEventById(idOrSlug: string): Promise<Event | null> {
  const supabase = createSupabaseBrowserClient();
  if (!supabase) return null;

  const { data, error } = await supabase
    .from(EVENTS_TABLE)
    .select(EVENT_COLUMNS)
    .eq(UUID_RE.test(idOrSlug) ? "id" : "slug", idOrSlug)
    .eq("status", "published")
    .maybeSingle();

  if (error) {
    console.error("[events] fetch by id error:", error);
    return null;
  }

  return (data as unknown as Event | null) ?? null;
}

// ─── Admin (RLS: insert/update/delete apenas admin) ──────────────────────────

export type AdminEventPayload = {
  name: string;
  description: string | null;
  cover_image: string | null;
  category_id: string;
  place_id: string | null;
  collaborator_id: string | null;
  location_name: string | null;
  address: string | null;
  city: string | null;
  start_date: string;
  start_time: string | null;
  end_date: string | null;
  end_time: string | null;
  is_recurring: boolean;
  recurrence_frequency: string | null;
  recurrence_day_of_week: number | null;
  recurrence_day_of_month: number | null;
  recurrence_end_date: string | null;
  price: number | null;
  is_free: boolean;
  organizer_name: string | null;
  organizer_instagram: string | null;
  instagram: string | null;
  website: string | null;
  phone: string | null;
  additional_info: string | null;
  status: "draft" | "published";
};

export async function fetchAllEventsAdmin(): Promise<Event[]> {
  const supabase = createSupabaseBrowserClient();
  if (!supabase) throw new Error("Supabase não configurado");

  const { data, error } = await supabase
    .from(EVENTS_TABLE)
    .select(EVENT_COLUMNS)
    .order("created_at", { ascending: false });

  if (error) throw new Error(`Erro ao buscar eventos: ${error.message}`);

  return (data ?? []) as unknown as Event[];
}

export async function fetchEventByIdAdmin(id: string): Promise<Event> {
  const supabase = createSupabaseBrowserClient();
  if (!supabase) throw new Error("Supabase não configurado");

  const { data, error } = await supabase
    .from(EVENTS_TABLE)
    .select("*")
    .eq("id", id)
    .single();

  if (error) throw new Error(`Erro ao buscar evento: ${error.message}`);

  return data as unknown as Event;
}

export async function createEvent(payload: AdminEventPayload): Promise<Event> {
  const supabase = createSupabaseBrowserClient();
  if (!supabase) throw new Error("Supabase não configurado");

  const { data, error } = await supabase
    .from(EVENTS_TABLE)
    .insert([payload])
    .select()
    .single();

  if (error) throw new Error(`Erro ao criar evento: ${error.message}`);

  return data as unknown as Event;
}

export async function updateEvent(
  id: string,
  payload: Partial<AdminEventPayload>,
): Promise<Event> {
  const supabase = createSupabaseBrowserClient();
  if (!supabase) throw new Error("Supabase não configurado");

  const { data, error } = await supabase
    .from(EVENTS_TABLE)
    .update({ ...payload, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select()
    .maybeSingle();

  if (error) throw new Error(`Erro ao atualizar evento: ${error.message}`);

  if (!data) {
    throw new Error(
      "Evento atualizado, mas não retornado — possível bloqueio de RLS na leitura.",
    );
  }

  return data as unknown as Event;
}

export async function deleteEvent(id: string): Promise<void> {
  const supabase = createSupabaseBrowserClient();
  if (!supabase) throw new Error("Supabase não configurado");

  const { error } = await supabase.from(EVENTS_TABLE).delete().eq("id", id);

  if (error) throw new Error(`Erro ao deletar evento: ${error.message}`);
}
