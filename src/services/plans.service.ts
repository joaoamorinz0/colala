import type { createSupabaseBrowserClient } from "@/lib/supabase";

type SupabaseBrowserClient = NonNullable<
  ReturnType<typeof createSupabaseBrowserClient>
>;

export type PlanStatus = "quero_ir" | "marcado" | "fui";

export type Plan = {
  id: string;
  user_id: string;
  status: PlanStatus;
  scheduled_for: string | null;
  /** Nome próprio do rolê (opcional); o nome do evento/lugar continua separado. */
  title: string | null;
  event: {
    id: string;
    name: string;
    start_date: string;
    start_time: string | null;
    end_date: string | null;
    location_name: string | null;
    place: { name: string } | null;
  } | null;
  place: { id: string; name: string; cover_image: string | null } | null;
  /** Nomes dos participantes (só o dono enxerga, pela RLS). */
  participantNames: string[];
};

const PLAN_COLUMNS = `
  id, user_id, status, scheduled_for, title,
  event:events(id, name, start_date, start_time, end_date, location_name, place:places(name)),
  place:places(id, name, cover_image)
`;

/** Planos do usuário (dono ou participante) num status. RLS limita aos dele. */
export async function fetchPlans(
  client: SupabaseBrowserClient,
  status: PlanStatus,
  currentUserId: string,
): Promise<Plan[]> {
  const { data, error } = await client
    .from("plans")
    .select(PLAN_COLUMNS)
    .eq("status", status)
    .order("scheduled_for", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: false });
  if (error) throw error;

  const plans = (data ?? []) as unknown as Omit<Plan, "participantNames">[];
  if (plans.length === 0) return [];

  const { data: participants, error: participantsError } = await client
    .from("plan_participants")
    .select("plan_id, user_id")
    .in(
      "plan_id",
      plans.map((plan) => plan.id),
    );
  if (participantsError) throw participantsError;

  const userIds = Array.from(
    new Set((participants ?? []).map((row) => row.user_id as string)),
  );
  // shortcut: lê `profiles` direto; trocar por `profiles_public` antes da 9001.
  const { data: profiles } = userIds.length
    ? await client.from("profiles").select("id, name").in("id", userIds)
    : { data: [] };
  const nameById = new Map(
    (profiles ?? []).map((p) => [p.id as string, (p.name as string) ?? ""]),
  );

  return plans.map((plan) => ({
    ...plan,
    participantNames: (participants ?? [])
      .filter((row) => row.plan_id === plan.id && row.user_id !== currentUserId)
      .map((row) => nameById.get(row.user_id as string)?.split(" ")[0] ?? "")
      .filter(Boolean),
  }));
}

export async function updatePlan(
  client: SupabaseBrowserClient,
  planId: string,
  changes: {
    status?: PlanStatus;
    scheduled_for?: string | null;
    title?: string | null;
  },
): Promise<void> {
  const { error } = await client
    .from("plans")
    .update({ ...changes, updated_at: new Date().toISOString() })
    .eq("id", planId);
  if (error) throw error;
}

/** Dá data a um lugar do "Quero ir" e move para "Marcados". */
export async function schedulePlacePlan(
  client: SupabaseBrowserClient,
  userId: string,
  placeId: string,
  scheduledFor: string,
): Promise<void> {
  const { error } = await client
    .from("plans")
    .update({
      scheduled_for: scheduledFor,
      status: "marcado",
      updated_at: new Date().toISOString(),
    })
    .eq("user_id", userId)
    .eq("place_id", placeId)
    .eq("status", "quero_ir");
  if (error) throw error;
}

/** Plano do usuário para um evento (null se não tiver). */
export async function fetchEventPlanId(
  client: SupabaseBrowserClient,
  userId: string,
  eventId: string,
): Promise<string | null> {
  const { data, error } = await client
    .from("plans")
    .select("id")
    .eq("user_id", userId)
    .eq("event_id", eventId)
    .limit(1);
  if (error) throw error;
  return (data?.[0]?.id as string | undefined) ?? null;
}

export async function addEventPlan(
  client: SupabaseBrowserClient,
  userId: string,
  eventId: string,
): Promise<string> {
  // Evento já tem data, então entra direto em "Marcados".
  const { data, error } = await client
    .from("plans")
    .insert([{ user_id: userId, event_id: eventId, status: "marcado" }])
    .select("id")
    .single();
  if (error) throw error;
  return data.id as string;
}

/**
 * "Quero ir" de evento vindo da curadoria (botão nos destaques/agenda):
 * diferente de addEventPlan, entra em "Quero ir" em vez de "Marcados"
 * direto, pois é um interesse, não um compromisso com data batida.
 */
export async function addEventWantToGo(
  client: SupabaseBrowserClient,
  userId: string,
  eventId: string,
): Promise<string> {
  const { data, error } = await client
    .from("plans")
    .insert([{ user_id: userId, event_id: eventId, status: "quero_ir" }])
    .select("id")
    .single();
  if (error) throw error;
  return data.id as string;
}

/** "Quero ir" de lugar; devolve o id para abrir a criação do plano. */
export async function addPlacePlan(
  client: SupabaseBrowserClient,
  userId: string,
  placeId: string,
): Promise<string> {
  const { data, error } = await client
    .from("plans")
    .insert([{ user_id: userId, place_id: placeId, status: "quero_ir" }])
    .select("id")
    .single();
  if (error) throw error;
  return data.id as string;
}

export async function removePlan(
  client: SupabaseBrowserClient,
  planId: string,
): Promise<void> {
  const { data, error } = await client
    .from("plans")
    .delete()
    .eq("id", planId)
    .select("id");
  if (error) throw error;
  // RLS que bloqueia o delete não dá erro: devolve 0 linhas.
  if (!data?.length) throw new Error("Plano não foi removido (sem permissão?)");
}

/** Sai do plano (RLS permite apagar a própria participação). */
export async function leavePlan(
  client: SupabaseBrowserClient,
  planId: string,
  userId: string,
): Promise<void> {
  const { data, error } = await client
    .from("plan_participants")
    .delete()
    .eq("plan_id", planId)
    .eq("user_id", userId)
    .select("plan_id");
  if (error) throw error;
  if (!data?.length) throw new Error("Não foi possível sair do plano");
}

/** Retorna sempre o mesmo link permanente do plano (get_or_create). */
export async function createPlanInviteLink(
  client: SupabaseBrowserClient,
  planId: string,
): Promise<string> {
  const { data, error } = await client.rpc("get_or_create_plan_invite", {
    p_plan_id: planId,
  });
  if (error) {
    // invite_limit_reached: sinaliza ao chamador com código especial
    if ((error.message ?? "").includes("invite_limit_reached"))
      throw Object.assign(error, { code: "invite_limit_reached" });
    throw error;
  }
  // NEXT_PUBLIC_SITE_URL permite gerar links públicos mesmo rodando em localhost (túnel).
  const base = process.env.NEXT_PUBLIC_SITE_URL ?? window.location.origin;
  return `${base.replace(/\/$/, "")}/convite/${data as string}`;
}

/** Revoga o link atual e gera um novo (só dono, após atingir limite). */
export async function regeneratePlanInviteLink(
  client: SupabaseBrowserClient,
  planId: string,
): Promise<string> {
  const { data, error } = await client.rpc("regenerate_plan_invite", {
    p_plan_id: planId,
  });
  if (error) throw error;
  const base = process.env.NEXT_PUBLIC_SITE_URL ?? window.location.origin;
  return `${base.replace(/\/$/, "")}/convite/${data as string}`;
}

export type PlanInvitePreview = {
  plan_id: string;
  event_id: string | null;
  place_id: string | null;
  owner_name: string | null;
  expires_at: string;
};

export async function previewPlanInvite(
  client: SupabaseBrowserClient,
  token: string,
): Promise<PlanInvitePreview | null> {
  const { data, error } = await client.rpc("preview_plan_invite", {
    p_token: token,
  });
  if (error) throw error;
  return ((data ?? []) as PlanInvitePreview[])[0] ?? null;
}

export async function joinPlanByInvite(
  client: SupabaseBrowserClient,
  token: string,
): Promise<string> {
  const { data, error } = await client.rpc("join_plan_by_invite", {
    p_token: token,
  });
  if (error) throw error;
  return data as string;
}

/** Confirma a intenção de comparecer sem registrar check-in físico. */
export async function confirmPlanPresence(
  client: SupabaseBrowserClient,
  planId: string,
  userId: string,
): Promise<void> {
  const { data, error } = await client
    .from("plan_participants")
    .update({ presence_confirmed_at: new Date().toISOString() })
    .eq("plan_id", planId)
    .eq("user_id", userId)
    .is("presence_confirmed_at", null)
    .select("plan_id");
  if (error) throw error;
  if (!data?.length) throw new Error("Não foi possível confirmar a presença.");
}

export type InviteProfile = {
  id: string;
  name: string | null;
  username: string | null;
  avatar_url: string | null;
};
export type PlanDetail = Record<string, unknown> & {
  id: string;
  user_id: string;
  scheduled_for: string | null;
  title: string | null;
  allow_participant_invites: boolean;
  members: Array<
    InviteProfile & {
      is_owner: boolean;
      presence_confirmed_at: string | null;
      checked_in_at: string | null;
    }
  >;
};

export async function fetchPlanDetail(
  client: SupabaseBrowserClient,
  planId: string,
): Promise<PlanDetail> {
  const { data, error } = await client.rpc("get_plan_detail", {
    p_plan_id: planId,
  });
  if (error) throw error;
  return data as PlanDetail;
}

export async function updatePlanDetails(
  client: SupabaseBrowserClient,
  planId: string,
  changes: { scheduledFor?: string; allowParticipantInvites?: boolean },
) {
  const { error } = await client.rpc("update_plan_details", {
    p_plan_id: planId,
    p_scheduled_for: changes.scheduledFor ?? null,
    p_allow_participant_invites: changes.allowParticipantInvites ?? null,
  });
  if (error) throw error;
}

const TZ = "America/Sao_Paulo";
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: TZ });

/** Segunda-feira (YYYY-MM-DD) da semana de uma data YYYY-MM-DD. */
function weekStart(day: string): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

/** Semanas seguidas com check-in. Semana atual sem check-in ainda não zera. */
export async function fetchCheckinStreak(
  client: SupabaseBrowserClient,
  userId: string,
): Promise<number> {
  const { data, error } = await client
    .from("checkins")
    .select("checkin_date")
    .eq("user_id", userId)
    .order("checkin_date", { ascending: false })
    .limit(400);
  if (error) throw error;
  const weeks = new Set((data ?? []).map((r) => weekStart(r.checkin_date)));
  let cursor = weekStart(today());
  if (!weeks.has(cursor)) cursor = shiftWeek(cursor, -1);
  let streak = 0;
  while (weeks.has(cursor)) {
    streak++;
    cursor = shiftWeek(cursor, -1);
  }
  return streak;
}

function shiftWeek(monday: string, delta: number): string {
  const d = new Date(`${monday}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 7 * delta);
  return d.toISOString().slice(0, 10);
}

export type SocialProof = { name: string; target: string; joinedAt: string };

/** Última pessoa que entrou em um plano meu (dado real de plan_participants). */
export async function fetchSocialProof(
  client: SupabaseBrowserClient,
  userId: string,
): Promise<SocialProof | null> {
  const { data, error } = await client
    .from("plan_participants")
    .select(
      "user_id, joined_at, plan:plans!inner(user_id, event:events(name), place:places(name))",
    )
    .neq("user_id", userId)
    .eq("plan.user_id", userId)
    .order("joined_at", { ascending: false })
    .limit(1);
  if (error) throw error;
  const row = data?.[0] as unknown as
    | {
        user_id: string;
        joined_at: string;
        plan: {
          event: { name: string } | null;
          place: { name: string } | null;
        };
      }
    | undefined;
  if (!row) return null;
  const { data: profile } = await client
    .from("profiles")
    .select("name")
    .eq("id", row.user_id)
    .maybeSingle();
  const name = (profile?.name as string | undefined)?.split(" ")[0];
  const target = row.plan.event?.name ?? row.plan.place?.name;
  return name && target ? { name, target, joinedAt: row.joined_at } : null;
}

export type PlanSuggestion = {
  id: string;
  name: string;
  slug: string;
  start_date: string;
  start_time: string | null;
  location_name: string | null;
  cover_image: string | null;
  category: { name: string; color: string | null; icon: string | null } | null;
};

/** Próximos eventos publicados em que o usuário ainda não tem plano. */
export async function fetchPlanSuggestions(
  client: SupabaseBrowserClient,
  userId: string,
  limit = 3,
): Promise<PlanSuggestion[]> {
  const [{ data: events, error }, { data: mine }] = await Promise.all([
    client
      .from("events")
      .select(
        "id, name, slug, start_date, start_time, location_name, cover_image, category:categories(name, color, icon)",
      )
      .eq("status", "published")
      .gte("start_date", today())
      .order("start_date", { ascending: true })
      .limit(limit + 20),
    client
      .from("plans")
      .select("event_id")
      .eq("user_id", userId)
      .not("event_id", "is", null),
  ]);
  if (error) throw error;
  const taken = new Set((mine ?? []).map((r) => r.event_id as string));
  return ((events ?? []) as unknown as PlanSuggestion[])
    .filter((e) => !taken.has(e.id))
    .slice(0, limit);
}
