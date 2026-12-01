import type { SupabaseClient } from "@supabase/supabase-js";

export type PassportBadge = {
  code: string;
  name: string;
  description: string | null;
  awardedAt: string | null;
};

export type PassportData = {
  /** Total de badges ativas (count real da tabela `badges`). */
  total: number;
  badges: PassportBadge[];
  /** Check-ins em lugares distintos (só perfil próprio). */
  placesCount?: number;
};

type Row = { code: string; name: string; description: string | null };

async function fetchActiveBadges(client: SupabaseClient): Promise<Row[]> {
  const { data, error } = await client
    .from("badges")
    .select("code, name, description")
    .eq("is_active", true)
    .order("name");
  if (error) throw error;
  return data ?? [];
}

/** Perfil próprio: todas as badges ativas + data de conquista + progresso. */
export async function fetchOwnPassport(
  client: SupabaseClient,
  userId: string,
): Promise<PassportData> {
  const [active, owned, checkins] = await Promise.all([
    fetchActiveBadges(client),
    client
      .from("user_badges")
      .select("awarded_at, badge:badges(code)")
      .eq("user_id", userId),
    client
      .from("checkins")
      .select("place_id")
      .eq("user_id", userId)
      .not("place_id", "is", null),
  ]);
  if (owned.error) throw owned.error;

  const awarded = new Map<string, string>();
  for (const r of (owned.data ?? []) as unknown as {
    awarded_at: string;
    badge: { code: string } | null;
  }[]) {
    if (r.badge) awarded.set(r.badge.code, r.awarded_at);
  }

  return {
    total: active.length,
    badges: active.map((b) => ({
      ...b,
      awardedAt: awarded.get(b.code) ?? null,
    })),
    placesCount: new Set((checkins.data ?? []).map((c) => c.place_id)).size,
  };
}

/** Perfil público: só conquistadas, via RPC (user_badges segue fechada). */
export async function fetchPublicPassport(
  client: SupabaseClient,
  username: string,
): Promise<PassportData> {
  const [active, earned] = await Promise.all([
    fetchActiveBadges(client),
    client.rpc("get_public_badges", { p_username: username }),
  ]);
  if (earned.error) throw earned.error;

  return {
    total: active.length,
    badges: ((earned.data ?? []) as (Row & { awarded_at: string })[]).map(
      (b) => ({
        code: b.code,
        name: b.name,
        description: b.description,
        awardedAt: b.awarded_at,
      }),
    ),
  };
}
