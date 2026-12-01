"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  CalendarDays,
  Check,
  Clock3,
  DoorOpen,
  PartyPopper,
  UserCheck,
  UserPlus,
  X,
} from "lucide-react";
import {
  CollabToggle,
  INVITE_NOTICE,
  InviteLinkActions,
  wasInvited,
} from "@/components/plans/plan-invite-panel";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import { useSupabase } from "@/providers";
import { updatePlan } from "@/services/plans.service";

const TZ = "America/Sao_Paulo";
const CORAL = "#D97757";

/** ISO às 19h (Brasília, sem horário de verão) de uma data YYYY-MM-DD. */
const at19 = (day: string) => `${day}T19:00:00-03:00`;
const dayOf = (offset: number) =>
  new Date(Date.now() + offset * 864e5).toLocaleDateString("en-CA", {
    timeZone: TZ,
  });

/** Sábado do fim de semana atual (hoje, se já for sáb/dom). */
function weekendSaturday(): string {
  const dow = new Date(`${dayOf(0)}T12:00:00Z`).getUTCDay(); // 0 = dom
  return dayOf(dow === 0 ? 0 : 6 - dow);
}
const nowLocalInput = () =>
  new Date(Date.now() - 3 * 36e5).toISOString().slice(0, 16);

const dm = new Intl.DateTimeFormat("pt-BR", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const fmtDay = (day: string) => dm.format(new Date(`${day}T12:00:00Z`));

type When = "date" | "weekend" | "later" | null;
type Who = "company" | "invite" | "open" | null;
type Step = "when" | "who" | "title" | "summary";

type Props = {
  planId: string;
  title: string;
  /** Texto editorial opcional; não é dado do banco. */
  curatorNote?: string;
  /** Plano de evento já tem data própria: pula a pergunta de data. */
  hasOwnDate?: boolean;
  /** Após criar, ir para /planos (padrão). Na tela do plano, passe false. */
  redirect?: boolean;
  onClose: () => void;
};

function OptionCard({
  selected,
  icon,
  label,
  hint,
  onSelect,
}: {
  selected: boolean;
  icon: ReactNode;
  label: string;
  hint?: string;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={cn(
        "flex w-full items-center gap-3 rounded-[22px] border-2 p-4 text-left transition-all active:scale-[0.98]",
        selected
          ? "border-[#D97757] bg-[#D97757]/10"
          : "border-[#E3DED4] bg-white",
      )}
    >
      <span
        className={cn(
          "flex size-11 shrink-0 items-center justify-center rounded-2xl transition-transform",
          selected
            ? "scale-105 bg-[#D97757] text-white"
            : "bg-[#F1EDE5] text-[#6C625D]",
        )}
      >
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <b className="block text-[15px] font-extrabold">{label}</b>
        {hint && <small className="block text-xs text-[#7A716A]">{hint}</small>}
      </span>
      <span
        className={cn(
          "flex size-6 shrink-0 items-center justify-center rounded-full border-2 transition-all",
          selected
            ? "scale-100 border-[#D97757] bg-[#D97757] text-white"
            : "scale-90 border-[#D3CCC0]",
        )}
      >
        {selected && <Check className="size-3.5" strokeWidth={3} />}
      </span>
    </button>
  );
}

export function PlanCreateSheet({
  planId,
  title,
  curatorNote,
  hasOwnDate,
  redirect = true,
  onClose,
}: Props) {
  const { client } = useSupabase();
  const router = useRouter();
  const pathname = usePathname();
  const toast = useToast();
  const qc = useQueryClient();
  const steps: Step[] = hasOwnDate
    ? ["who", "title", "summary"]
    : ["when", "who", "title", "summary"];
  const [idx, setIdx] = useState(0);
  const [when, setWhen] = useState<When>(null);
  const [custom, setCustom] = useState("");
  const [who, setWho] = useState<Who>(null);
  const [done, setDone] = useState(false);
  const [collab, setCollab] = useState(false);
  const [name, setName] = useState("");
  const panel = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const step = steps[idx];

  useEffect(() => {
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) =>
      e.key === "Escape" && closeRef.current();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const weekend = weekendSaturday();
  const scheduledFor =
    when === "date" && custom
      ? `${custom}:00-03:00`
      : when === "weekend"
        ? at19(weekend)
        : null;
  const whenLabel = hasOwnDate
    ? "Data do evento"
    : when === "date" && custom
      ? fmtDay(custom.slice(0, 10))
      : when === "weekend"
        ? `Neste fim de semana · ${fmtDay(weekend)}`
        : "A combinar com o grupo";
  const whoLabel =
    who === "company"
      ? "Com companhia"
      : who === "invite" || wasInvited(planId)
        ? "Convidando amigos"
        : "Aberto, sem convidados";
  const canNext =
    step !== "when" || (when !== null && (when !== "date" || Boolean(custom)));

  const create = useMutation({
    mutationFn: async () => {
      // "Criar meu plano" confirma o plano: sempre vira "marcado", com ou sem data.
      await updatePlan(client!, planId, {
        status: "marcado",
        ...(name.trim() && { title: name.trim() }),
        ...(scheduledFor && { scheduled_for: scheduledFor }),
      });
    },
    onSuccess: () => {
      setDone(true);
    },
    onError: () => toast.show("Não foi possível criar o plano.", "error"),
  });

  useEffect(() => {
    if (!done) return;
    const t = setTimeout(() => {
      // Atualiza as listas só aqui: o card pode mudar de aba e desmontar o modal.
      void qc.invalidateQueries({ queryKey: ["plans"] });
      void qc.invalidateQueries({ queryKey: ["visit-intents"] });
      void qc.invalidateQueries({ queryKey: ["plan-detail", planId] });
      closeRef.current();
      const target = `/planos/${planId}` as const;
      if (redirect && pathname !== target) router.push(target);
    }, 1500);
    return () => clearTimeout(t);
  }, [done, planId, pathname, qc, redirect, router]);

  const kicker =
    step === "when"
      ? "Partiu organizar esse rolê?"
      : step === "who"
        ? "Boa escolha! Agora vamos combinar."
        : step === "title"
          ? "Dê um nome especial para esse plano. Você pode mudar depois."
          : "Seu plano está tomando forma!";
  const question =
    step === "when"
      ? "Quando você pretende ir?"
      : step === "who"
        ? "Quem vai com você?"
        : step === "title"
          ? "Como vamos chamar esse rolê?"
          : "Tudo certo?";

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 md:items-center md:p-6"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={`Criar plano: ${title}`}
        tabIndex={-1}
        className="relative flex max-h-[95dvh] min-h-[82dvh] w-full max-w-md flex-col overflow-y-auto rounded-t-[28px] bg-[#F8F7F4] p-6 pb-8 text-[#222222] outline-none md:min-h-0 md:rounded-[28px]"
      >
        {done ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 py-10 text-center">
            <span className="animate-pop flex size-20 items-center justify-center rounded-full bg-[#D97757] text-white">
              <PartyPopper className="size-9" />
            </span>
            <h2 className="text-2xl font-extrabold">Plano criado!</h2>
            <p className="max-w-[24ch] text-sm text-[#7A716A]">
              {title} já está nos seus planos. Agora é chamar a galera.
            </p>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between gap-3">
              {idx > 0 ? (
                <button
                  type="button"
                  aria-label="Voltar"
                  onClick={() => setIdx(idx - 1)}
                  className="flex size-9 items-center justify-center rounded-full border border-[#E3DED4]"
                >
                  <ArrowLeft className="size-4" />
                </button>
              ) : (
                <span className="size-9" />
              )}
              <span className="max-w-[60%] truncate rounded-full bg-[#D97757]/15 px-3 py-1.5 text-xs font-bold text-[#D97757]">
                {title}
              </span>
              <button
                type="button"
                aria-label="Fechar"
                onClick={onClose}
                className="flex size-9 items-center justify-center rounded-full border border-[#E3DED4]"
              >
                <X className="size-4" />
              </button>
            </div>

            <div
              className="mt-5 flex gap-1.5"
              role="progressbar"
              aria-valuemin={1}
              aria-valuemax={steps.length}
              aria-valuenow={idx + 1}
            >
              {steps.map((s, i) => (
                <span
                  key={s}
                  className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#D97757]/20"
                >
                  <span
                    className="block h-full rounded-full bg-[#D97757] transition-all duration-500"
                    style={{ width: i <= idx ? "100%" : "0%" }}
                  />
                </span>
              ))}
            </div>

            <div
              key={step}
              className="animate-fade-up mt-6 flex flex-1 flex-col gap-4"
            >
              <div>
                <p className="text-sm font-bold" style={{ color: CORAL }}>
                  {kicker}
                </p>
                <h2 className="mt-1 text-[26px] leading-tight font-extrabold tracking-tight">
                  {question}
                </h2>
              </div>

              {step === "when" && (
                <div
                  role="radiogroup"
                  aria-label={question}
                  className="space-y-3"
                >
                  <OptionCard
                    selected={when === "date"}
                    icon={<CalendarDays className="size-5" />}
                    label="Tenho uma data em mente"
                    onSelect={() => setWhen("date")}
                  />
                  {when === "date" && (
                    <div className="animate-fade-up min-w-0 space-y-1.5 pl-1">
                      <input
                        type="datetime-local"
                        aria-label="Data e hora do plano"
                        min={nowLocalInput()}
                        value={custom}
                        onChange={(e) => setCustom(e.target.value)}
                        className="block h-12 w-full max-w-full min-w-0 appearance-none rounded-2xl border border-[#E3DED4] bg-white px-4 text-base"
                      />
                      {custom && (
                        <p className="text-xs font-semibold text-[#D97757]">
                          Já temos um dia em mente!
                        </p>
                      )}
                    </div>
                  )}
                  <OptionCard
                    selected={when === "weekend"}
                    icon={<PartyPopper className="size-5" />}
                    label="Neste fim de semana"
                    hint={fmtDay(weekend)}
                    onSelect={() => setWhen("weekend")}
                  />
                  <OptionCard
                    selected={when === "later"}
                    icon={<Clock3 className="size-5" />}
                    label="Ainda vamos combinar"
                    hint="Você define a data depois, com o grupo"
                    onSelect={() => setWhen("later")}
                  />
                  {curatorNote && (
                    <p className="rounded-2xl bg-[#D97757]/10 px-3 py-2 text-sm">
                      {curatorNote}
                    </p>
                  )}
                </div>
              )}

              {step === "who" && (
                <div
                  role="radiogroup"
                  aria-label={question}
                  className="space-y-3"
                >
                  <OptionCard
                    selected={who === "company"}
                    icon={<UserCheck className="size-5" />}
                    label="Já tenho companhia"
                    hint="Mande o link pra quem vai com você"
                    onSelect={() => setWho("company")}
                  />
                  <OptionCard
                    selected={who === "invite"}
                    icon={<UserPlus className="size-5" />}
                    label="Quero convidar amigos"
                    hint="Rolê bom é rolê compartilhado"
                    onSelect={() => setWho("invite")}
                  />
                  <OptionCard
                    selected={who === "open"}
                    icon={<DoorOpen className="size-5" />}
                    label="Vou deixar aberto"
                    hint="Sem convidados por enquanto"
                    onSelect={() => setWho("open")}
                  />
                  {(who === "company" || who === "invite") && (
                    <div className="animate-fade-up space-y-3 rounded-[22px] border border-[#E3DED4] bg-white p-4">
                      <InviteLinkActions planId={planId} title={title} />
                      <CollabToggle
                        planId={planId}
                        checked={collab}
                        onChanged={setCollab}
                      />
                      <p className="text-xs text-[#7A716A]">{INVITE_NOTICE}</p>
                    </div>
                  )}
                </div>
              )}

              {step === "title" && (
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={80}
                  placeholder="Ex.: Rolê do fim de semana"
                  aria-label="Nome do rolê"
                  className="h-14 w-full rounded-2xl border border-[#E3DED4] bg-white px-4 text-base font-semibold outline-none focus:border-[#D97757]"
                />
              )}

              {step === "summary" && (
                <dl className="divide-y divide-[#E3DED4] overflow-hidden rounded-[22px] border border-[#E3DED4] bg-white">
                  {[
                    ["Rolê", name.trim() || title],
                    ["Quando", whenLabel],
                    ["Quem vai", whoLabel],
                  ].map(([k, v]) => (
                    <div
                      key={k}
                      className="flex justify-between gap-4 px-4 py-3.5"
                    >
                      <dt className="text-sm text-[#7A716A]">{k}</dt>
                      <dd className="text-right text-sm font-bold">{v}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>

            <div className="mt-6 space-y-2">
              {step === "summary" ? (
                <button
                  type="button"
                  disabled={create.isPending}
                  onClick={() => create.mutate()}
                  className="h-13 w-full rounded-full bg-[#D97757] text-base font-bold text-white transition-transform active:scale-[0.98] disabled:opacity-70"
                >
                  {create.isPending ? "Criando…" : "Criar meu plano"}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!canNext}
                  onClick={() => setIdx(idx + 1)}
                  className="h-13 w-full rounded-full bg-[#D97757] text-base font-bold text-white transition-transform active:scale-[0.98] disabled:opacity-40"
                >
                  Continuar
                </button>
              )}
              {(step === "who" || step === "title") && (
                <button
                  type="button"
                  onClick={() => setIdx(idx + 1)}
                  className="w-full py-2 text-sm font-semibold text-[#7A716A]"
                >
                  Pular
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
