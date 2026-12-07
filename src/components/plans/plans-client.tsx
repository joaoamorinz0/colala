"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarCheck, Flame, Pencil } from "lucide-react";
import { EmptyState } from "@/components/layout";
import { SkeletonCard } from "@/components/ui/skeleton-card";
import { useToast } from "@/components/ui/toast";
import { LIST_STACK } from "@/constants/design";
import {
  SocialProofCard,
  PlansEmptyState,
  SuggestionCard,
} from "@/components/plans/plans-extras";
import { PlanCreateSheet } from "@/components/plans/plan-create-sheet";
import { PlanDateInput } from "@/components/plans/plan-date-input";
import { formatDayMonth } from "@/lib/event-format";
import { cn } from "@/lib/utils";
import { useSupabase } from "@/providers";
import {
  fetchCheckinStreak,
  fetchPlans,
  leavePlan,
  removePlan,
  updatePlan,
  type Plan,
  type PlanStatus,
} from "@/services/plans.service";

const TABS: { status: PlanStatus; label: string }[] = [
  { status: "quero_ir", label: "Quero ir" },
  { status: "marcado", label: "Marcados" },
  { status: "fui", label: "Fui" },
];

export const PLANS_QUERY_KEY = ["plans"] as const;

function toSaoPauloDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-CA", {
    timeZone: "America/Sao_Paulo",
  });
}

/** Data do plano (YYYY-MM-DD): a escolhida, ou a do evento. */
function getPlanDate(plan: Plan): string | null {
  if (plan.scheduled_for) return toSaoPauloDate(plan.scheduled_for);
  return plan.event?.start_date ?? null;
}

function isPast(plan: Plan): boolean {
  const date = plan.event?.end_date ?? getPlanDate(plan);
  return Boolean(date && date < toSaoPauloDate(new Date().toISOString()));
}

function StreakChip() {
  const { client, user } = useSupabase();
  const streak = useQuery({
    queryKey: ["checkin-streak", user?.id],
    enabled: Boolean(client && user),
    queryFn: () => fetchCheckinStreak(client!, user!.id),
  });
  if (!streak.data) return null;
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E4775B]/15 px-3.5 py-2 text-xs font-bold text-[#E4775B]">
      <Flame className="size-3.5" />
      {streak.data} {streak.data === 1 ? "semana seguida" : "semanas seguidas"}
    </span>
  );
}

export function PlansClient() {
  const [tab, setTab] = useState<PlanStatus>("quero_ir");

  return (
    <div className="space-y-5">
      <StreakChip />
      <div
        role="tablist"
        aria-label="Status dos planos"
        className="grid grid-cols-3 rounded-full border border-[#DDD8CE] bg-[#F9F7F2] p-1"
      >
        {TABS.map((item) => (
          <button
            key={item.status}
            type="button"
            role="tab"
            aria-selected={tab === item.status}
            onClick={() => setTab(item.status)}
            className={cn(
              "rounded-full py-2.5 text-sm font-semibold transition-all",
              tab === item.status
                ? "bg-[#E4775B]/20 font-bold text-[#E4775B]"
                : "text-[#7A716A]",
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* "Quero ir" mantém a grade atual de lugares. */}
      {tab === "marcado" ? (
        <>
          <SocialProofCard />
          <PlanList status={tab} />
          <SuggestionCard />
        </>
      ) : (
        <PlanList status={tab} />
      )}
    </div>
  );
}

function PlanList({ status }: { status: PlanStatus }) {
  const { client, user } = useSupabase();
  const query = useQuery({
    queryKey: [...PLANS_QUERY_KEY, user?.id, status],
    enabled: Boolean(client && user),
    queryFn: () => fetchPlans(client!, status, user!.id),
  });

  if (query.isLoading) {
    return (
      <div className={LIST_STACK}>
        <SkeletonCard lines={2} />
        <SkeletonCard lines={2} />
      </div>
    );
  }
  if (query.isError) {
    return (
      <EmptyState
        title="Não foi possível carregar seus planos"
        description="Tente novamente em instantes."
      />
    );
  }
  if (!query.data?.length && status === "quero_ir") {
    return <PlansEmptyState />;
  }
  if (!query.data?.length) {
    return (
      <EmptyState
        icon={CalendarCheck}
        title={
          status === "fui" ? "Nada por aqui ainda" : "Nenhum plano marcado"
        }
        description={
          status === "fui"
            ? "Os planos que você marcar como feitos aparecem aqui."
            : 'Toque em "Adicionar ao plano" em uma experiência.'
        }
      />
    );
  }

  return (
    <div className={LIST_STACK}>
      {query.data.map((plan) => (
        <PlanCard key={plan.id} plan={plan} />
      ))}
      {status === "quero_ir" && <SuggestionCard />}
    </div>
  );
}

const CHIP: Record<PlanStatus, { label: string; cls: string }> = {
  quero_ir: { label: "Quero ir", cls: "bg-[#E4775B]/15 text-[#E4775B]" },
  marcado: { label: "Marcado", cls: "bg-[#D5ECDD] text-[#236244]" },
  fui: { label: "Fui", cls: "bg-muted text-[#7A716A]" },
};

function PlanCard({ plan }: { plan: Plan }) {
  const { client, user } = useSupabase();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [defining, setDefining] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const date = getPlanDate(plan);
  const href = `/planos/${plan.id}` as const;
  const unavailable = !plan.event && !plan.place;
  const targetName =
    plan.event?.name ?? plan.place?.name ?? "Rolê indisponível";
  // O nome real não chega (RLS esconde lugar/evento fora do ar), então a mensagem é genérica.
  const onUnavailable = (e: React.MouseEvent) => {
    if (!unavailable) return;
    e.preventDefault();
    toast.show(
      "Esse rolê não está mais disponível. Que tal escolher outro lugar para ir? 💛",
      "info",
    );
  };
  const custom = plan.title?.trim() || null;
  const title = custom ?? targetName;
  const location = plan.event
    ? (plan.event.place?.name ?? plan.event.location_name)
    : null;
  const time = plan.event?.start_time?.slice(0, 5);
  const secondary = [custom ? targetName : null, location, time]
    .filter(Boolean)
    .join(" · ");
  // Evento tem data própria; só planos de lugar do dono têm data editável.
  const editableDate = plan.user_id === user?.id && !plan.event && !unavailable;

  const update = useMutation({
    mutationFn: (changes: Parameters<typeof updatePlan>[2]) =>
      updatePlan(client!, plan.id, changes),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: PLANS_QUERY_KEY }),
    onError: () => toast.show("Não foi possível atualizar o plano.", "error"),
  });
  const isOwner = plan.user_id === user?.id;
  const cancel = useMutation({
    mutationFn: () =>
      isOwner
        ? removePlan(client!, plan.id)
        : leavePlan(client!, plan.id, user!.id),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: PLANS_QUERY_KEY }),
    onError: () => toast.show("Não foi possível cancelar o rolê.", "error"),
  });
  const pickDate = (scheduled_for: string) => update.mutate({ scheduled_for });

  const dateLabel = plan.scheduled_for
    ? new Intl.DateTimeFormat("pt-BR", {
        weekday: "short",
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "America/Sao_Paulo",
      }).format(new Date(plan.scheduled_for))
    : null;

  if (unavailable) {
    return (
      <article className="flex items-center gap-3 rounded-[24px] border border-[#DDD8CE] bg-[#F8F7F4] p-4">
        <Link
          href={href}
          onClick={onUnavailable}
          className="flex min-w-0 flex-1 items-center gap-3"
        >
          <span className="size-14 shrink-0 rounded-2xl bg-[#DAD3C9]" />
          <b className="block truncate text-[15px] font-extrabold">{title}</b>
        </Link>
        <button
          type="button"
          onClick={() => (confirming ? cancel.mutate() : setConfirming(true))}
          disabled={cancel.isPending}
          className={cn(
            "shrink-0 rounded-full px-4 py-3 text-sm font-bold disabled:opacity-60",
            confirming
              ? "bg-[#B74D36] text-white"
              : "border border-[#B74D36] text-[#B74D36]",
          )}
        >
          {confirming ? "Confirmar" : isOwner ? "Cancelar rolê" : "Sair"}
        </button>
      </article>
    );
  }

  // Plano de lugar sem data: pede para combinar a data com o grupo.
  if (!date && plan.status !== "fui") {
    return (
      <article className="flex items-center gap-3 rounded-[24px] border-2 border-[#D97757] bg-[#F8F7F4] p-4">
        <Link
          href={href}
          onClick={onUnavailable}
          className="flex min-w-0 flex-1 items-center gap-3"
        >
          {plan.place?.cover_image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={plan.place.cover_image}
              alt=""
              className="size-14 shrink-0 rounded-2xl object-cover"
            />
          ) : (
            <span className="size-14 shrink-0 rounded-2xl bg-[#DAD3C9]" />
          )}
          <span className="min-w-0">
            <b className="block truncate text-[15px] font-extrabold">{title}</b>
            <small className="block truncate text-xs text-[#7A716A]">
              {custom ? targetName : "Combine a data com o grupo"}
            </small>
          </span>
        </Link>
        {editableDate && (
          <button
            type="button"
            onClick={() => setDefining(true)}
            className="shrink-0 rounded-full bg-[#D97757] px-5 py-3 text-sm font-bold text-white focus-visible:ring-2 focus-visible:ring-[#D97757]/40 focus-visible:outline-none"
          >
            Definir data
          </button>
        )}
        {defining && (
          <PlanCreateSheet
            planId={plan.id}
            title={targetName}
            onClose={() => setDefining(false)}
          />
        )}
      </article>
    );
  }

  const { day, month } = date ? formatDayMonth(date) : { day: "", month: "" };
  const names = plan.participantNames;
  const chip = CHIP[plan.status];
  const people = ["Você", ...names.slice(0, 1)].join(", ");
  const extra = names.length > 1 ? ` +${names.length - 1}` : "";
  const block = (
    <span className="flex size-14 shrink-0 flex-col items-center justify-center rounded-2xl bg-[#D97757] text-white">
      <b className="text-lg leading-none font-extrabold">{day}</b>
      <span className="mt-0.5 text-[10px] font-bold tracking-wider">
        {month}
      </span>
    </span>
  );

  return (
    <article className="space-y-3 rounded-[24px] border border-[#DDD8CE] bg-[#F8F7F4] p-4">
      <div className="flex items-center gap-3">
        {editableDate ? (
          <PlanDateInput
            value={plan.scheduled_for}
            onPick={pickDate}
            disabled={update.isPending}
            className="rounded-2xl border-0 bg-transparent p-0 focus-within:ring-2 focus-within:ring-[#D97757]/40 hover:opacity-90"
          >
            {block}
          </PlanDateInput>
        ) : (
          block
        )}
        <Link href={href} onClick={onUnavailable} className="min-w-0 flex-1">
          <b className="block truncate text-base font-extrabold">{title}</b>
          {secondary && (
            <small className="block truncate text-xs text-[#7A716A]">
              {secondary}
            </small>
          )}
        </Link>
      </div>
      {editableDate && dateLabel && (
        <PlanDateInput
          value={plan.scheduled_for}
          onPick={pickDate}
          disabled={update.isPending}
          className="inline-flex items-center gap-1.5 border-0 bg-[#D97757]/10 px-3 py-1.5 text-xs text-[#D97757] focus-within:ring-2 focus-within:ring-[#D97757]/40 hover:bg-[#D97757]/20"
        >
          <Pencil className="size-3" />
          {update.isPending ? "Salvando…" : dateLabel}
        </PlanDateInput>
      )}
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex" aria-hidden>
            {["Você", ...names.slice(0, 2)].map((n) => (
              <span
                key={n}
                className="-ml-2 flex size-7 items-center justify-center rounded-full border-2 border-[#F8F7F4] bg-[#DAD3C9] text-[10px] font-bold first:ml-0"
              >
                {n[0]}
              </span>
            ))}
          </span>
          <small className="truncate text-xs text-[#7A716A]">
            {people}
            {extra}
          </small>
        </div>
        {plan.status === "marcado" && isPast(plan) ? (
          <button
            type="button"
            onClick={() => update.mutate({ status: "fui" })}
            disabled={update.isPending}
            className="rounded-full bg-[#D97757] px-4 py-2 text-xs font-bold text-white disabled:opacity-60"
          >
            Já fui
          </button>
        ) : (
          <span
            className={cn("rounded-full px-4 py-2 text-xs font-bold", chip.cls)}
          >
            {chip.label}
          </span>
        )}
      </div>
    </article>
  );
}
