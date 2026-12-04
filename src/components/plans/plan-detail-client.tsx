"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Check,
  ChevronRight,
  MapPin,
  MoreHorizontal,
  Pencil,
} from "lucide-react";
import { PlanCreateSheet } from "@/components/plans/plan-create-sheet";
import { PlanDateInput } from "@/components/plans/plan-date-input";
import { CoverFallback } from "@/components/ui/cover-fallback";
import {
  CollabToggle,
  INVITE_NOTICE,
  InviteLinkActions,
  wasInvited,
} from "@/components/plans/plan-invite-panel";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import { useSupabase } from "@/providers";
import {
  confirmPlanPresence,
  fetchPlanDetail,
  leavePlan,
  removePlan,
  updatePlan,
  updatePlanDetails,
  type InviteProfile,
  type PlanDetail,
} from "@/services/plans.service";

const TZ = "America/Sao_Paulo";
const STATUS_LABEL = {
  quero_ir: "Quero ir",
  marcado: "Marcado",
  fui: "Fui",
} as const;
const dateTime = new Intl.DateTimeFormat("pt-BR", {
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: TZ,
});
const dateOnly = new Intl.DateTimeFormat("pt-BR", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const timeOnly = new Intl.DateTimeFormat("pt-BR", {
  timeStyle: "short",
  timeZone: TZ,
});

type EventInfo = {
  id: string;
  name: string;
  start_date: string;
  start_time: string | null;
  end_date: string | null;
  location_name: string | null;
  cover_image: string | null;
};
type PlaceInfo = {
  id: string;
  name: string;
  city: string | null;
  cover_image: string | null;
};

const CTA_BUTTON =
  "h-12 w-full rounded-full text-base font-bold disabled:opacity-60";

function Avatar({
  profile,
  dashed,
}: {
  profile: InviteProfile;
  dashed?: boolean;
}) {
  const body = (
    <span
      className={cn(
        "flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#E9DED4] text-sm font-bold text-[#665245]",
        dashed && "border-2 border-dashed border-[#B74D36]/50 bg-transparent",
      )}
    >
      {profile.avatar_url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={profile.avatar_url}
          alt=""
          className="size-full object-cover"
        />
      ) : (
        (profile.name ?? profile.username ?? "?")[0]?.toUpperCase()
      )}
    </span>
  );
  return body;
}

function PersonLink({
  profile,
  children,
}: {
  profile: InviteProfile;
  children: ReactNode;
}) {
  const cls = "flex min-w-0 items-center gap-3";
  return profile.username ? (
    <Link
      href={`/profile/${encodeURIComponent(profile.username)}`}
      className={cls}
    >
      {children}
    </Link>
  ) : (
    <div className={cls}>{children}</div>
  );
}

export function PlanDetailClient({ planId }: { planId: string }) {
  const { client, user } = useSupabase();
  const toast = useToast();
  const qc = useQueryClient();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [defining, setDefining] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [draft, setDraft] = useState("");
  const inviteRef = useRef<HTMLElement>(null);

  const query = useQuery({
    queryKey: ["plan-detail", planId],
    enabled: Boolean(client),
    queryFn: () => fetchPlanDetail(client!, planId),
  });
  const detail = query.data as PlanDetail | undefined;

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["plan-detail", planId] });
    void qc.invalidateQueries({ queryKey: ["plans"] });
  };
  const fail = (msg: string) => () => toast.show(msg, "error");

  const save = useMutation({
    mutationFn: (scheduledFor: string) =>
      updatePlanDetails(client!, planId, { scheduledFor }),
    onSuccess: refresh,
    onError: fail("Não foi possível salvar a data."),
  });
  const saveTitle = useMutation({
    mutationFn: (value: string) =>
      updatePlan(client!, planId, { title: value.trim() || null }),
    onSuccess: () => {
      setEditingTitle(false);
      refresh();
    },
    onError: fail("Não foi possível salvar o título."),
  });
  const confirmPresence = useMutation({
    mutationFn: () => confirmPlanPresence(client!, planId, user!.id),
    onSuccess: () => {
      refresh();
      toast.show("Presença confirmada!", "success");
    },
    onError: fail("Não foi possível confirmar sua presença agora."),
  });
  const checkin = useMutation({
    mutationFn: async () => {
      const { error } = await client!.rpc("checkin_event", {
        p_event_id: (detail!.event as EventInfo).id,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      refresh();
      void qc.invalidateQueries({ queryKey: ["passport"] });
      toast.show("Check-in feito!", "success");
    },
    onError: fail("Não foi possível fazer check-in agora."),
  });
  const leave = useMutation({
    mutationFn: () => leavePlan(client!, planId, user!.id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["plans"] });
      router.push("/planos");
    },
    onError: fail("Não foi possível sair do plano."),
  });
  const remove = useMutation({
    mutationFn: () => removePlan(client!, planId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["plans"] });
      router.push("/planos");
    },
    onError: fail("Não foi possível cancelar o rolê."),
  });

  if (query.isLoading)
    return <p className="text-[#6C625D]">Carregando plano…</p>;
  if (query.isError || !detail)
    return <p className="text-[#6C625D]">Você não tem acesso a este plano.</p>;

  const event = detail.event as EventInfo | null;
  const place = detail.place as PlaceInfo | null;
  const targetName = event?.name ?? place?.name ?? "Rolê indisponível";
  const custom = detail.title?.trim() || null;
  const title = custom ?? targetName;
  const location = event?.location_name ?? place?.city ?? null;
  const targetHref = event
    ? (`/experiencias/${event.id}` as const)
    : place
      ? (`/place/${place.id}` as const)
      : null;
  const image = (!event ? place?.cover_image : null)?.trim() || null;

  const today = new Date().toLocaleDateString("en-CA", { timeZone: TZ });
  const isOwner = detail.user_id === user?.id;
  const mine = detail.members.find((m) => m.id === user?.id);
  const isMember = Boolean(mine);
  const canInvite = isOwner || (isMember && detail.allow_participant_invites);
  const ended = Boolean(event && (event.end_date ?? event.start_date) < today);
  const scheduledDay = detail.scheduled_for
    ? new Date(detail.scheduled_for).toLocaleDateString("en-CA", {
        timeZone: TZ,
      })
    : null;
  const isDay = event
    ? event.start_date <= today && today <= (event.end_date ?? event.start_date)
    : scheduledDay === today;
  const canCheckin = isMember && !mine?.checked_in_at && !ended && isDay;
  // Evento tem data própria; só planos de lugar têm data editável.
  const editableDate = isOwner && !event;
  const showPending =
    canInvite && detail.members.length === 1 && wasInvited(planId);

  const dateLabel = event
    ? `${dateOnly.format(new Date(`${event.start_date}T12:00:00Z`))}${event.start_time ? ` · ${event.start_time.slice(0, 5)}` : ""}`
    : detail.scheduled_for
      ? dateTime.format(new Date(detail.scheduled_for))
      : null;

  const memberNote = (m: PlanDetail["members"][number]) =>
    m.checked_in_at
      ? `Chegou às ${timeOnly.format(new Date(m.checked_in_at))}`
      : m.is_owner
        ? "Organizador"
        : m.presence_confirmed_at
          ? isDay || ended
            ? "Presença confirmada · ainda não chegou"
            : "Presença confirmada"
          : "Participando do plano";

  const startEditTitle = () => {
    setDraft(custom ?? "");
    setEditingTitle(true);
    setMenuOpen(false);
  };

  const menuItem =
    "flex w-full items-center px-4 py-3 text-left text-sm font-semibold";

  let cta: ReactNode = null;
  if (editableDate && !detail.scheduled_for) {
    cta = (
      <button
        type="button"
        onClick={() => setDefining(true)}
        className={cn(CTA_BUTTON, "bg-[#D97757] text-white")}
      >
        Definir data
      </button>
    );
  } else if (canCheckin) {
    cta = event ? (
      <button
        className={cn(CTA_BUTTON, "bg-[#B74D36] text-white")}
        onClick={() => checkin.mutate()}
        disabled={checkin.isPending}
      >
        Estou aqui
      </button>
    ) : (
      <Link
        href={`/place/${place!.id}`}
        className={cn(
          CTA_BUTTON,
          "flex items-center justify-center bg-[#B74D36] text-white",
        )}
      >
        Estou aqui (QR no lugar)
      </Link>
    );
  } else if (isMember && canInvite && !ended) {
    cta = (
      <button
        className={cn(CTA_BUTTON, "bg-[#B74D36] text-white")}
        onClick={() => {
          inviteRef.current?.scrollIntoView({
            behavior: "smooth",
            block: "center",
          });
        }}
      >
        Convidar amigos
      </button>
    );
  }

  return (
    <main className={cn("space-y-5 text-[#302A29]", cta ? "pb-52" : "pb-32")}>
      <header className="relative flex items-center justify-between">
        <Link
          href="/planos"
          aria-label="Voltar"
          className="flex size-10 items-center"
        >
          <ArrowLeft className="size-5" />
        </Link>
        <h1 className="font-bold">Plano</h1>
        {isOwner || isMember ? (
          <button
            aria-label="Mais opções"
            aria-expanded={menuOpen}
            className="flex size-10 items-center justify-end"
            onClick={() => {
              setMenuOpen((v) => !v);
              setConfirmDelete(false);
            }}
          >
            <MoreHorizontal className="size-5" />
          </button>
        ) : (
          <span className="size-10" />
        )}
        {menuOpen && (
          <div className="absolute top-11 right-0 z-20 w-60 divide-y divide-[#E4DED4] overflow-hidden rounded-2xl border border-[#E4DED4] bg-white shadow-lg">
            {editableDate && (
              <PlanDateInput
                value={detail.scheduled_for}
                onPick={(d) => {
                  save.mutate(d);
                  setMenuOpen(false);
                }}
                className={cn(
                  menuItem,
                  "rounded-none border-0 py-0 text-sm text-[#302A29]",
                )}
              >
                <span className="block w-full py-3">Alterar data e hora</span>
              </PlanDateInput>
            )}
            {isOwner && (
              <button className={menuItem} onClick={startEditTitle}>
                Editar título
              </button>
            )}
            {canInvite && (
              <button
                className={menuItem}
                onClick={() => {
                  setMenuOpen(false);
                  inviteRef.current?.scrollIntoView({ behavior: "smooth" });
                }}
              >
                Compartilhar
              </button>
            )}
            {isMember && !isOwner && (
              <button
                className={cn(menuItem, "text-[#B74D36]")}
                onClick={() => leave.mutate()}
              >
                Sair do plano
              </button>
            )}
            {isOwner &&
              (confirmDelete ? (
                <button
                  className={cn(menuItem, "bg-[#B74D36] text-white")}
                  onClick={() => remove.mutate()}
                  disabled={remove.isPending}
                >
                  Confirmar cancelamento
                </button>
              ) : (
                <button
                  className={cn(menuItem, "text-[#B74D36]")}
                  onClick={() => setConfirmDelete(true)}
                >
                  Cancelar rolê
                </button>
              ))}
          </div>
        )}
      </header>

      <section className="space-y-4 border-b border-[#E4DED4] pb-5">
        <div className="relative aspect-[16/10] w-full overflow-hidden rounded-2xl">
          {event ? (
            <CoverFallback title={targetName} as="h2" />
          ) : image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={image}
              alt={title}
              className="absolute inset-0 size-full object-cover"
            />
          ) : (
            <div className="bg-muted absolute inset-0" />
          )}
        </div>
        <div className="space-y-1">
          {editingTitle ? (
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                saveTitle.mutate(draft);
              }}
            >
              <input
                autoFocus
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                maxLength={80}
                aria-label="Nome do rolê"
                placeholder="Ex.: Rolê do fim de semana"
                className="h-11 min-w-0 flex-1 rounded-full border border-[#E4DED4] bg-white px-4 font-bold outline-none focus:border-[#D97757]"
              />
              <button
                type="submit"
                aria-label="Salvar título"
                disabled={saveTitle.isPending}
                className="flex size-11 items-center justify-center rounded-full bg-[#D97757] text-white disabled:opacity-60"
              >
                <Check className="size-5" />
              </button>
            </form>
          ) : (
            (image || custom || isOwner) && (
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-extrabold tracking-tight">
                  {title}
                </h2>
                {isOwner && (
                  <button
                    type="button"
                    aria-label="Editar título"
                    onClick={startEditTitle}
                    className="flex size-8 items-center justify-center rounded-full text-[#7A716A] hover:bg-[#D97757]/10 hover:text-[#D97757]"
                  >
                    <Pencil className="size-4" />
                  </button>
                )}
              </div>
            )
          )}
          {custom && (
            <p className="text-sm font-semibold text-[#7A716A]">{targetName}</p>
          )}
          {targetHref ? (
            <Link
              href={targetHref}
              className="flex items-center gap-1 text-sm text-[#6C625D]"
            >
              <MapPin className="size-4 shrink-0" />
              <span className="truncate">{location ?? "Ver detalhes"}</span>
              <ChevronRight className="size-4 shrink-0" />
            </Link>
          ) : null}
          <span className="inline-block rounded-full bg-[#FBE8DF] px-2.5 py-0.5 text-xs font-bold text-[#B74D36]">
            {STATUS_LABEL[detail.status as keyof typeof STATUS_LABEL] ??
              detail.status}
          </span>
        </div>
        {editableDate && !detail.scheduled_for ? (
          <button
            type="button"
            onClick={() => setDefining(true)}
            className="flex w-full items-center justify-between rounded-2xl border border-[#E4DED4] bg-white p-3 text-base font-semibold text-[#222222] hover:border-[#D97757] focus-visible:ring-2 focus-visible:ring-[#D97757]/40 focus-visible:outline-none"
          >
            <span>Definir data</span>
            <Pencil className="size-4 text-[#D97757]" />
          </button>
        ) : editableDate ? (
          <PlanDateInput
            value={detail.scheduled_for}
            onPick={(d) => save.mutate(d)}
            disabled={save.isPending}
            className="flex w-full items-center justify-between rounded-2xl border border-[#E4DED4] bg-white p-3 text-base font-semibold text-[#222222] focus-within:ring-2 focus-within:ring-[#D97757]/40 hover:border-[#D97757]"
          >
            <span>
              {save.isPending ? "Salvando…" : (dateLabel ?? "Definir data")}
            </span>
            <Pencil className="size-4 text-[#D97757]" />
          </PlanDateInput>
        ) : (
          <div className="rounded-2xl border border-[#E4DED4] bg-white p-3 font-semibold">
            {dateLabel ?? "Ainda sem data"}
          </div>
        )}
      </section>

      <section className="space-y-3 border-b border-[#E4DED4] pb-5">
        <div className="flex justify-between">
          <h3 className="font-bold">Quem vai</h3>
          <span className="text-sm text-[#6C625D]">
            {detail.members.length} participantes
          </span>
        </div>
        <ul className="space-y-3">
          {detail.members.map((m) => (
            <li key={m.id} className="flex items-center justify-between gap-3">
              <PersonLink profile={m}>
                <Avatar profile={m} />
                <span className="min-w-0">
                  <b className="block truncate">
                    {m.id === user?.id ? "Você" : m.name}
                  </b>
                  <small className="block text-[#6C625D]">
                    {memberNote(m)}
                  </small>
                </span>
              </PersonLink>
              {m.id === user?.id && !m.is_owner && !m.presence_confirmed_at && (
                <button
                  type="button"
                  onClick={() => confirmPresence.mutate()}
                  disabled={confirmPresence.isPending}
                  className="shrink-0 rounded-full bg-[#B74D36] px-3 py-2 text-xs font-bold text-white disabled:opacity-60"
                >
                  {confirmPresence.isPending ? "Confirmando…" : "Confirmar presença"}
                </button>
              )}
              {m.id === user?.id && !m.is_owner && m.presence_confirmed_at && (
                <span className="shrink-0 rounded-full bg-[#E1F1E7] px-3 py-2 text-xs font-bold text-[#236244]">
                  Presença confirmada
                </span>
              )}
              {m.checked_in_at && (
                <span className="text-xs font-bold text-[#236244]">✓</span>
              )}
            </li>
          ))}
          {showPending && (
            <li className="flex items-center justify-between gap-3">
              <span className="flex min-w-0 items-center gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full border-2 border-dashed border-[#B74D36]/50 text-sm text-[#B74D36]">
                  ?
                </span>
                <span className="min-w-0">
                  <b className="block truncate">Convites enviados</b>
                  <small className="block text-[#6C625D]">
                    Aguardando confirmação
                  </small>
                </span>
              </span>
              <InviteLinkActions
                planId={planId}
                title={title}
                compact
                isOwner={isOwner}
              />
            </li>
          )}
        </ul>
        {detail.members.length === 1 && !showPending && (
          <p className="text-sm text-[#6C625D]">
            {isOwner
              ? "Ninguém além de você ainda. Chame a galera!"
              : "Só você por aqui por enquanto."}
          </p>
        )}
        {detail.members.length > 1 && !showPending && (
          <p className="text-sm text-[#6C625D]">
            Quem confirmou presença aparece identificado na lista.
          </p>
        )}
      </section>

      {canInvite && (
        <section ref={inviteRef} className="space-y-3 pb-2">
          <h3 className="font-bold">Chamar alguém</h3>
          <InviteLinkActions planId={planId} title={title} isOwner={isOwner} />
          {isOwner && (
            <CollabToggle
              planId={planId}
              checked={detail.allow_participant_invites}
            />
          )}
          <p className="text-xs text-[#6C625D]">{INVITE_NOTICE}</p>
        </section>
      )}

      {mine?.checked_in_at && (
        <p className="rounded-full bg-[#E1F1E7] px-3 py-2 text-center text-sm font-semibold text-[#236244]">
          Check-in realizado
        </p>
      )}
      {ended && (
        <p className="text-center text-sm text-[#6C625D]">Evento encerrado</p>
      )}
      {defining && (
        <PlanCreateSheet
          planId={planId}
          title={targetName}
          redirect={false}
          onClose={() => setDefining(false)}
        />
      )}

      {cta && (
        <div className="fixed inset-x-0 bottom-[6.5rem] z-20 px-4">
          <div className="mx-auto max-w-md">{cta}</div>
        </div>
      )}
    </main>
  );
}
