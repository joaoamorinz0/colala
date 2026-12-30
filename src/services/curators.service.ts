import { createSupabaseBrowserClient } from "@/lib/supabase";
import { compressImage } from "@/lib/image-compress";
import type { Collaborator } from "@/types/collaborator";
import type { CuratorHighlight } from "@/types/curator-highlight";
import type { Event } from "@/types/event";

type SupabaseBrowserClient = NonNullable<
  ReturnType<typeof createSupabaseBrowserClient>
>;

const COLLABORATORS_TABLE = "collaborators";
const EVENTS_TABLE = "events";
const CURATOR_HIGHLIGHTS_TABLE = "curator_highlights";
const CURATOR_POSTS_TABLE = "curator_posts";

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
  slug,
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
      event:events(id, name, cover_image, start_date, is_free, price),
      place:places(id, name, cover_image),
      post:curator_posts(id, title, image_url)
    `,
    )
    .eq("collaborator_id", collaboratorId)
    // Keep both visibility windows in one PostgREST OR expression. Calling
    // .or() twice appends duplicate query parameters and can drop one filter.
    .or(
      `and(or(visible_from.is.null,visible_from.lte.${nowIso}),or(visible_until.is.null,visible_until.gt.${nowIso}))`,
    )
    .order("sort_order", { ascending: true });

  if (error) {
    console.error("[curators] fetch highlights error:", error);
    return [];
  }

  return (data ?? []) as unknown as CuratorHighlight[];
}

export type CuratorPublicStats = {
  recommendations: number;
  followers: number;
  went_together: number;
};

/** Visitor key anônimo persistido no navegador (chave `colala_vk`). */
export function getVisitorKey(): string {
  if (typeof window === "undefined") return "";
  try {
    const existing = window.localStorage.getItem("colala_vk");
    if (existing) return existing;
    const generated = crypto.randomUUID();
    window.localStorage.setItem("colala_vk", generated);
    return generated;
  } catch {
    return "";
  }
}

/** Registra 1 visita por pessoa/dia à página da curadoria. */
export async function logCuratorView(slug: string): Promise<void> {
  const supabase = createSupabaseBrowserClient();
  if (!supabase) return;
  const { error } = await supabase.rpc("log_curator_view", {
    p_slug: slug,
    p_visitor_key: getVisitorKey(),
  });
  if (error) console.error("[curators] log_curator_view error:", error);
}

/** Marca a página como vista pelo seguidor logado. */
export async function markCuratorSeen(collaboratorId: string): Promise<void> {
  const supabase = createSupabaseBrowserClient();
  if (!supabase) return;
  const { error } = await supabase.rpc("mark_curator_seen", {
    p_collaborator_id: collaboratorId,
  });
  if (error) console.error("[curators] mark_curator_seen error:", error);
}

/** Números públicos da curadoria. */
export async function fetchCuratorPublicStats(
  collaboratorId: string,
): Promise<CuratorPublicStats> {
  const fallback: CuratorPublicStats = {
    recommendations: 0,
    followers: 0,
    went_together: 0,
  };
  const supabase = createSupabaseBrowserClient();
  if (!supabase) return fallback;
  const { data, error } = await supabase
    .rpc("curator_public_stats", { p_collaborator_id: collaboratorId })
    .maybeSingle();
  if (error) {
    console.error("[curators] curator_public_stats error:", error);
    return fallback;
  }
  return (data as CuratorPublicStats | null) ?? fallback;
}

export type CuratorUpdate = {
  // curator_updates agora só devolve posts do diário (kind="post").
  kind: "post";
  item_id: string;
  title: string | null;
  image_url: string | null;
  created_at: string;
  is_new: boolean;
};

/** Novidades (publicações do diário) com flag is_new para o usuário. */
export async function fetchCuratorUpdates(
  collaboratorId: string,
  limit = 12,
): Promise<CuratorUpdate[]> {
  const supabase = createSupabaseBrowserClient();
  if (!supabase) return [];
  const { data, error } = await supabase.rpc("curator_updates", {
    p_collaborator_id: collaboratorId,
    p_limit: limit,
  });
  if (error) {
    console.error("[curators] curator_updates error:", error);
    return [];
  }
  return (data ?? []) as CuratorUpdate[];
}

/** Quantos eventos da curadoria o usuário logado já foi. */
export async function fetchMyCuratorProgress(
  collaboratorId: string,
): Promise<number> {
  const supabase = createSupabaseBrowserClient();
  if (!supabase) return 0;
  const { data, error } = await supabase.rpc("my_curator_progress", {
    p_collaborator_id: collaboratorId,
  });
  if (error) {
    console.error("[curators] my_curator_progress error:", error);
    return 0;
  }
  return (data as number | null) ?? 0;
}

export type EventInterestCount = { event_id: string; want_to_go: number };

/** Contagem de "quero ir"/"marcado" por evento. */
export async function fetchEventInterestCounts(
  eventIds: string[],
): Promise<EventInterestCount[]> {
  const supabase = createSupabaseBrowserClient();
  if (!supabase || eventIds.length === 0) return [];
  const { data, error } = await supabase.rpc("event_interest_counts", {
    p_event_ids: eventIds,
  });
  if (error) {
    console.error("[curators] event_interest_counts error:", error);
    return [];
  }
  return (data ?? []) as EventInterestCount[];
}

export type PostReactionCounts = {
  post_id: string;
  amei: number;
  quero_ir: number;
  fui: number;
  mine: string[];
};

/** Contagens de reação + quais o usuário logado já deu, por post. */
export async function fetchPostReactionCounts(
  postIds: string[],
): Promise<PostReactionCounts[]> {
  const supabase = createSupabaseBrowserClient();
  if (!supabase || postIds.length === 0) return [];
  const { data, error } = await supabase.rpc("curator_post_reaction_counts", {
    p_post_ids: postIds,
  });
  if (error) {
    console.error("[curators] curator_post_reaction_counts error:", error);
    return [];
  }
  return (data ?? []) as PostReactionCounts[];
}

/** Alterna (insere/remove) uma reação própria num post do diário. */
export async function togglePostReaction(
  client: SupabaseBrowserClient,
  userId: string,
  postId: string,
  kind: "amei" | "quero_ir" | "fui",
  isActive: boolean,
): Promise<void> {
  if (isActive) {
    const { error } = await client
      .from("curator_post_reactions")
      .delete()
      .eq("post_id", postId)
      .eq("user_id", userId)
      .eq("kind", kind);
    if (error) throw error;
  } else {
    const { error } = await client
      .from("curator_post_reactions")
      .insert([{ post_id: postId, user_id: userId, kind }]);
    if (error) throw error;
  }
}

/** Segue/deixa de seguir uma curadoria via RPC (`follow_curator`/`unfollow_curator`). */
export async function toggleCuratorFollow(
  collaboratorId: string,
  isFollowing: boolean,
): Promise<void> {
  const supabase = createSupabaseBrowserClient();
  if (!supabase) throw new Error("Supabase não configurado");
  const { error } = isFollowing
    ? await supabase.rpc("unfollow_curator", {
        p_collaborator_id: collaboratorId,
      })
    : await supabase.rpc("follow_curator", {
        p_collaborator_id: collaboratorId,
      });
  if (error) throw error;
}

/** Se o usuário logado já segue a curadoria (via RPC `is_following_curator`). */
export async function fetchIsFollowingCurator(
  collaboratorId: string,
): Promise<boolean> {
  const supabase = createSupabaseBrowserClient();
  if (!supabase) return false;
  const { data, error } = await supabase.rpc("is_following_curator", {
    p_collaborator_id: collaboratorId,
  });
  if (error) {
    console.error("[curators] is_following_curator error:", error);
    return false;
  }
  return Boolean(data);
}

export type CuratorPost = {
  id: string;
  collaborator_id: string;
  title: string;
  body: string | null;
  image_url: string | null;
  is_featured: boolean | null;
  status: string;
  published_at: string | null;
};

/** Posts publicados do diário da curadoria, destaque primeiro. */
export async function fetchCuratorPosts(
  collaboratorId: string,
): Promise<CuratorPost[]> {
  const supabase = createSupabaseBrowserClient();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from(CURATOR_POSTS_TABLE)
    .select(
      "id, collaborator_id, title, body, image_url, is_featured, status, published_at",
    )
    .eq("collaborator_id", collaboratorId)
    .eq("status", "published")
    .lte("published_at", new Date().toISOString())
    .order("is_featured", { ascending: false })
    .order("published_at", { ascending: false });
  if (error) {
    console.error("[curators] fetch posts error:", error);
    return [];
  }
  return (data ?? []) as unknown as CuratorPost[];
}

/** Página de posts publicados do diário, paginada por range (mais recentes primeiro). */
export async function fetchCuratorPostsPage(
  collaboratorId: string,
  {
    from,
    to,
    featuredOnly = false,
  }: { from: number; to: number; featuredOnly?: boolean },
): Promise<CuratorPost[]> {
  const supabase = createSupabaseBrowserClient();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from(CURATOR_POSTS_TABLE)
    .select(
      "id, collaborator_id, title, body, image_url, is_featured, status, published_at",
    )
    .eq("collaborator_id", collaboratorId)
    .eq("status", "published")
    .eq("is_featured", featuredOnly)
    .lte("published_at", new Date().toISOString())
    .order("published_at", { ascending: false })
    .range(from, to);
  if (error) {
    console.error("[curators] fetch posts page error:", error);
    return [];
  }
  return (data ?? []) as unknown as CuratorPost[];
}

export type MyCuration = {
  collaborator_id: string;
  slug: string;
  role: string;
};

/** Curadorias que o usuário logado pode editar (owner/editor). */
export async function fetchMyCurations(): Promise<MyCuration[]> {
  const supabase = createSupabaseBrowserClient();
  if (!supabase) return [];
  const { data, error } = await supabase.rpc("my_curations");
  if (error) {
    console.error("[curators] my_curations error:", error);
    return [];
  }
  return (data ?? []) as MyCuration[];
}

export type CuratorWeeklyStats = {
  page_views: number;
  new_followers: number;
  want_to_go: number;
  people_went: number;
  reactions: number;
};

/** Impacto da semana (visitas, seguidores, quero ir, foram, reações). Só curadora/admin. */
export async function fetchCuratorWeeklyStats(
  collaboratorId: string,
): Promise<CuratorWeeklyStats | null> {
  const supabase = createSupabaseBrowserClient();
  if (!supabase) return null;
  const { data, error } = await supabase
    .rpc("curator_weekly_stats", { p_collaborator_id: collaboratorId })
    .maybeSingle();
  if (error) {
    console.error("[curators] curator_weekly_stats error:", error);
    return null;
  }
  return (data as CuratorWeeklyStats | null) ?? null;
}

export type CuratorStreak = { weeks: number; active_this_week: boolean };

/** Semanas seguidas ativas. Só curadora/admin. */
export async function fetchCuratorStreak(
  collaboratorId: string,
): Promise<CuratorStreak | null> {
  const supabase = createSupabaseBrowserClient();
  if (!supabase) return null;
  const { data, error } = await supabase
    .rpc("curator_streak", { p_collaborator_id: collaboratorId })
    .maybeSingle();
  if (error) {
    console.error("[curators] curator_streak error:", error);
    return null;
  }
  return (data as CuratorStreak | null) ?? null;
}

export type CuratorActivityItem = {
  happened_at: string;
  kind: string;
  user_name: string | null;
  avatar_url: string | null;
  people: number;
  item_title: string | null;
};

/** "Quem foi com você": atividade recente ligada à curadoria. Só curadora/admin. */
export async function fetchCuratorActivity(
  collaboratorId: string,
  limit = 15,
): Promise<CuratorActivityItem[]> {
  const supabase = createSupabaseBrowserClient();
  if (!supabase) return [];
  const { data, error } = await supabase.rpc("curator_activity", {
    p_collaborator_id: collaboratorId,
    p_limit: limit,
  });
  if (error) {
    console.error("[curators] curator_activity error:", error);
    return [];
  }
  return (data ?? []) as CuratorActivityItem[];
}

/** Todos os destaques da curadoria (visíveis ou não) — uso no painel. */
export async function fetchAllHighlights(
  collaboratorId: string,
): Promise<CuratorHighlight[]> {
  const supabase = createSupabaseBrowserClient();
  if (!supabase) return [];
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
      event:events(id, name, cover_image, start_date, is_free, price),
      place:places(id, name, cover_image),
      post:curator_posts(id, title, image_url)
    `,
    )
    .eq("collaborator_id", collaboratorId)
    .order("sort_order", { ascending: true });
  if (error) {
    console.error("[curators] fetch all highlights error:", error);
    return [];
  }
  return (data ?? []) as unknown as CuratorHighlight[];
}

/**
 * Extrai o caminho de storage (ex. `{collaboratorId}/arquivo.jpg`) de uma
 * URL pública do Supabase Storage. Retorna null se a URL não for do bucket.
 */
export function extractStoragePathFromPublicUrl(
  url: string | null | undefined,
  bucket = "curators",
): string | null {
  if (!url) return null;
  const marker = `/storage/v1/object/public/${bucket}/`;
  const idx = url.indexOf(marker);
  if (idx === -1) return null;
  try {
    return decodeURIComponent(url.slice(idx + marker.length));
  } catch {
    return null;
  }
}

/** Remove uma imagem da curadoria do bucket, a partir da URL pública. Silencioso se não houver path. */
export async function removeCuratorImage(
  url: string | null | undefined,
): Promise<void> {
  const path = extractStoragePathFromPublicUrl(url);
  if (!path) return;
  const supabase = createSupabaseBrowserClient();
  if (!supabase) return;
  const { error } = await supabase.storage.from("curators").remove([path]);
  if (error) console.error("[curators] remove image error:", error);
}

/** Exclui um post do diário e sua imagem no bucket (RLS exige ser curadora/admin). */
export async function deleteCuratorPost(postId: string): Promise<void> {
  const supabase = createSupabaseBrowserClient();
  if (!supabase) throw new Error("Supabase não configurado");
  const { data: existing } = await supabase
    .from(CURATOR_POSTS_TABLE)
    .select("image_url")
    .eq("id", postId)
    .maybeSingle();
  const { error } = await supabase
    .from(CURATOR_POSTS_TABLE)
    .delete()
    .eq("id", postId);
  if (error) throw new Error(`Erro ao excluir post: ${error.message}`);
  await removeCuratorImage(
    (existing as { image_url: string | null } | null)?.image_url,
  );
}

/** Exclui um destaque (RLS exige ser curadora/admin). */
export async function deleteCuratorHighlight(
  highlightId: string,
): Promise<void> {
  const supabase = createSupabaseBrowserClient();
  if (!supabase) throw new Error("Supabase não configurado");
  const { error } = await supabase
    .from(CURATOR_HIGHLIGHTS_TABLE)
    .delete()
    .eq("id", highlightId);
  if (error) throw new Error(`Erro ao excluir destaque: ${error.message}`);
}

export type CuratorPostInput = {
  collaborator_id: string;
  title: string;
  body: string;
  image_url: string | null;
  is_featured: boolean;
};

/** Cria um post do diário (RLS exige ser curadora/admin). Sempre publicado. */
export async function createCuratorPost(
  payload: CuratorPostInput,
): Promise<void> {
  const supabase = createSupabaseBrowserClient();
  if (!supabase) throw new Error("Supabase não configurado");
  const { error } = await supabase
    .from(CURATOR_POSTS_TABLE)
    .insert([{ ...payload, status: "published" }]);
  if (error) throw new Error(`Erro ao publicar post: ${error.message}`);
}

/** Atualiza um post do diário (RLS exige ser curadora/admin). */
export async function updateCuratorPost(
  postId: string,
  payload: Partial<Omit<CuratorPostInput, "collaborator_id">>,
): Promise<void> {
  const supabase = createSupabaseBrowserClient();
  if (!supabase) throw new Error("Supabase não configurado");
  const { error } = await supabase
    .from(CURATOR_POSTS_TABLE)
    .update(payload)
    .eq("id", postId);
  if (error) throw new Error(`Erro ao atualizar post: ${error.message}`);
}

export type CuratorHighlightInput = {
  collaborator_id: string;
  kind: "event" | "place" | "post" | "note";
  event_id: string | null;
  place_id: string | null;
  post_id: string | null;
  label: string | null;
  note: string | null;
  visible_from: string | null;
  visible_until: string | null;
};

/** Cria um destaque (RLS exige ser curadora/admin; constraint garante 1 alvo por kind). */
export async function createCuratorHighlight(
  payload: CuratorHighlightInput,
): Promise<void> {
  const supabase = createSupabaseBrowserClient();
  if (!supabase) throw new Error("Supabase não configurado");
  const { error } = await supabase
    .from(CURATOR_HIGHLIGHTS_TABLE)
    .insert([payload]);
  if (error) throw new Error(`Erro ao criar destaque: ${error.message}`);
}

/** Atualiza um destaque (RLS exige ser curadora/admin). */
export async function updateCuratorHighlight(
  highlightId: string,
  payload: Partial<Omit<CuratorHighlightInput, "collaborator_id">>,
): Promise<void> {
  const supabase = createSupabaseBrowserClient();
  if (!supabase) throw new Error("Supabase não configurado");
  const { error } = await supabase
    .from(CURATOR_HIGHLIGHTS_TABLE)
    .update(payload)
    .eq("id", highlightId);
  if (error) throw new Error(`Erro ao atualizar destaque: ${error.message}`);
}

export type CollaboratorProfileInput = {
  name?: string;
  tagline: string | null;
  about: string | null;
  areas: string[];
  cover_image: string | null;
  avatar_url: string | null;
  instagram?: string | null;
  website_url?: string | null;
  cor_primaria: string;
  font_family: string | null;
  layout_theme: "magazine" | "journal" | "guide";
};

/** Atualiza o perfil editorial da curadoria (RLS exige ser curadora/admin; slug/is_active ficam de fora). */
export async function updateCollaboratorProfile(
  collaboratorId: string,
  payload: CollaboratorProfileInput,
): Promise<void> {
  const supabase = createSupabaseBrowserClient();
  if (!supabase) throw new Error("Supabase não configurado");
  const { error } = await supabase
    .from(COLLABORATORS_TABLE)
    .update(payload)
    .eq("id", collaboratorId);
  if (error) throw new Error(`Erro ao atualizar perfil: ${error.message}`);
}

export type CuratorWithUpdates = Collaborator & {
  has_new: boolean;
  is_following: boolean;
};

/**
 * Curadorias ativas cruzadas com `curators_with_updates()` (novidade/segue).
 * Se a RPC falhar (ex. deslogado sem permissão), cai para a lista simples
 * sem anéis, sem lançar erro.
 */
export async function fetchCuratorsWithUpdates(): Promise<
  CuratorWithUpdates[]
> {
  const curators = await fetchActiveCurators();
  const supabase = createSupabaseBrowserClient();
  if (!supabase) {
    return curators.map((c) => ({ ...c, has_new: false, is_following: false }));
  }
  const { data, error } = await supabase.rpc("curators_with_updates");
  if (error || !data) {
    if (error) console.error("[curators] curators_with_updates error:", error);
    return curators.map((c) => ({ ...c, has_new: false, is_following: false }));
  }
  const byId = new Map(
    (
      data as Array<{
        collaborator_id: string;
        has_new: boolean;
        is_following: boolean;
      }>
    ).map((row) => [row.collaborator_id, row]),
  );
  return curators.map((c) => ({
    ...c,
    has_new: byId.get(c.id)?.has_new ?? false,
    is_following: byId.get(c.id)?.is_following ?? false,
  }));
}

/**
 * Comprime e envia uma imagem da curadoria para `curators/{collaboratorId}/...`.
 * O primeiro segmento do caminho é sempre o UUID da curadoria (exigido pela
 * policy de RLS do bucket). Nome sanitizado para `[a-z0-9-]`, sem upsert.
 */
export async function uploadCuratorImage(
  collaboratorId: string,
  file: File,
  prefix?: string,
): Promise<string> {
  const supabase = createSupabaseBrowserClient();
  if (!supabase) throw new Error("Supabase não configurado");

  const compressed = await compressImage(file);
  const ext = compressed.name.split(".").pop()?.toLowerCase() || "jpg";
  const baseName = compressed.name
    .replace(/\.[a-zA-Z0-9]+$/, "")
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  const safeName = baseName || "foto";
  const fileName = `${collaboratorId}/${prefix ? `${prefix}-` : ""}${Date.now()}-${safeName}.${ext}`;

  const { error, data } = await supabase.storage
    .from("curators")
    .upload(fileName, compressed, {
      upsert: false,
      contentType: compressed.type,
    });
  if (error) {
    throw new Error(`Erro ao fazer upload da imagem: ${error.message}`);
  }

  const { data: publicUrl } = supabase.storage
    .from("curators")
    .getPublicUrl(data.path);
  return publicUrl.publicUrl;
}
