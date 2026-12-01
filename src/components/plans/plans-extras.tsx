"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, CalendarClock, MapPin, Share2 } from "lucide-react";
import { EventCover } from "@/components/events/event-cover";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/components/ui/toast";
import { useSupabase } from "@/providers";
import {
  addEventPlan,
  fetchPlanSuggestions,
  fetchSocialProof,
  type PlanSuggestion,
} from "@/services/plans.service";

function useSuggestions() {
  const { client, user } = useSupabase();
  return useQuery({
    queryKey: ["plan-suggestions", user?.id],
    enabled: Boolean(client && user),
    queryFn: () => fetchPlanSuggestions(client!, user!.id),
  });
}

/** "Quero ir" de 1 toque: cria o plano e vai direto para os detalhes dele (convite lá). */
function useWantToGo() {
  const { client, user } = useSupabase();
  const toast = useToast();
  const qc = useQueryClient();
  const router = useRouter();
  const add = useMutation({
    mutationFn: (s: PlanSuggestion) => addEventPlan(client!, user!.id, s.id),
    onSuccess: (id) => {
      void qc.invalidateQueries({ queryKey: ["plans"] });
      void qc.invalidateQueries({ queryKey: ["plan-suggestions"] });
      router.push(`/planos/${id}` as const);
    },
    onError: () => toast.show("Não foi possível criar o rolê.", "error"),
  });
  return { add };
}

/** Web Share quando existe; senão copia o link. */
function useShare() {
  const toast = useToast();
  return async (url: string, title: string) => {
    if (navigator.share) {
      try {
        await navigator.share({ title, text: title, url });
      } catch {
        // usuário fechou o menu nativo
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      toast.show("Link copiado!", "success");
    } catch {
      toast.show("Não foi possível copiar o link.", "error");
    }
  };
}

/** Frase editorial só com o que o evento realmente diz (título/categoria); sem frase se não há base. */
function tagline(s: PlanSuggestion): string | null {
  const t = s.name.toLowerCase();
  const c = (s.category?.name ?? "").toLowerCase();
  if (t.includes("candlelight")) return "Uma noite fora do comum.";
  if (t.includes("tributo")) return "Pra cantar junto.";
  if (/pagode|paggodin|samba/.test(t)) return "Pagode pede companhia.";
  if (/wine|vinho/.test(t)) return "Um brinde em boa companhia.";
  if (/stand.?up|com[eé]dia/.test(t + c)) return "Pra rir sem hora de acabar.";
  if (/m[uú]sica|show/.test(c)) return "Som ao vivo pede companhia.";
  if (/gastronomia|comida/.test(c)) return "Pra dividir a mesa.";
  return null;
}

const weekday = new Intl.DateTimeFormat("pt-BR", {
  weekday: "short",
  timeZone: "UTC",
});

/** "CCBB · sex, 19h" */
const subtitle = (s: PlanSuggestion) => {
  const [h, m] = (s.start_time ?? "").split(":");
  const day = weekday.format(new Date(`${s.start_date}T12:00:00Z`));
  const when = h ? `${day}, ${h}${m && m !== "00" ? `h${m}` : "h"}` : day;
  return [s.location_name, when].filter(Boolean).join(" · ");
};

const AVATAR_TONES = ["#D97757", "#8C7B6E", "#6B5E55"];

/** Card editorial: capa, categoria, título, local/data, frase, "Quero ir" e "Chamar a galera". */
function SuggestionRow({
  s,
  onAdd,
  disabled,
}: {
  s: PlanSuggestion;
  onAdd: () => void;
  disabled: boolean;
}) {
  const share = useShare();
  const phrase = tagline(s);
  const when = subtitle(s);
  return (
    <article className="overflow-hidden rounded-[24px] border border-[#DDD8CE] bg-white">
      <Link href={`/experiencias/${s.id}`} className="block">
        <EventCover
          event={{
            name: s.name,
            category: s.category as never,
            cover_image: s.cover_image,
            place: null,
          }}
          decorative
          className="aspect-[16/10] w-full"
        />
      </Link>
      <div className="space-y-3 p-4">
        <div className="min-w-0 space-y-1">
          {s.category && (
            <p className="text-xs font-bold tracking-wide text-[#D97757] uppercase">
              {s.category.name}
            </p>
          )}
          <Link
            href={`/experiencias/${s.id}`}
            className="flex items-start justify-between gap-2"
          >
            <h4 className="text-[17px] leading-snug font-extrabold text-[#222222]">
              {s.name}
            </h4>
            <ArrowRight
              className="mt-1 size-4 shrink-0 text-[#7A716A]"
              aria-hidden
            />
          </Link>
          {phrase && <p className="text-sm text-[#7A716A] italic">{phrase}</p>}
        </div>
        <ul className="space-y-1 text-xs text-[#7A716A]">
          {s.location_name && (
            <li className="flex items-center gap-1.5">
              <MapPin className="size-3.5 shrink-0" aria-hidden />
              <span className="min-w-0">{s.location_name}</span>
            </li>
          )}
          <li className="flex items-center gap-1.5">
            <CalendarClock className="size-3.5 shrink-0" aria-hidden />
            {when.replace(`${s.location_name ?? ""} · `, "")}
          </li>
        </ul>
        <div className="flex items-center gap-2">
          <button
            className="h-12 flex-1 rounded-full bg-[#D97757] text-sm font-bold text-white disabled:opacity-60"
            disabled={disabled}
            onClick={onAdd}
          >
            {disabled ? "Criando…" : "Quero ir"}
          </button>
          <button
            className="inline-flex h-12 items-center gap-1.5 rounded-full border border-[#DDD8CE] px-4 text-sm font-semibold text-[#222222]"
            onClick={() =>
              share(`${window.location.origin}/experiencias/${s.id}`, s.name)
            }
          >
            <Share2 className="size-4" aria-hidden />
            Chamar a galera
          </button>
        </div>
      </div>
    </article>
  );
}

/** Aba "Quero ir" vazia: nunca sem próximo passo de 1 toque. */
export function PlansEmptyState() {
  const suggestions = useSuggestions();
  const { add } = useWantToGo();
  const share = useShare();
  return (
    <div className="mx-auto max-w-xl space-y-6">
      <section className="relative overflow-hidden rounded-[28px] bg-[#292522] p-6 text-white">
        <div className="absolute top-6 right-5 flex" aria-hidden>
          {AVATAR_TONES.map((c, i) => (
            <span
              key={c}
              className="-ml-3 size-9 rounded-full border-2 border-[#292522] first:ml-0"
              style={{ background: c, marginTop: i === 1 ? 14 : 0 }}
            />
          ))}
        </div>
        <h2 className="max-w-[16ch] text-[22px] leading-tight font-extrabold">
          Chama a galera. O próximo rolê começa aqui.
        </h2>
        <p className="mt-2 max-w-[30ch] text-sm text-white/70">
          Encontrou algo interessante? Compartilhe com seus amigos e descubram o
          próximo lugar juntos.
        </p>
        <button
          type="button"
          onClick={() =>
            share(
              `${window.location.origin}/experiencias`,
              "Colalá · próximos rolês",
            )
          }
          className="mt-5 inline-flex h-12 items-center gap-2 rounded-full bg-[#D97757] px-6 text-sm font-bold text-white"
        >
          <Share2 className="size-4" aria-hidden />
          Convidar amigos
        </button>
      </section>
      <section id="sugestoes" className="space-y-3">
        <div>
          <h3 className="text-lg font-extrabold">Comece por um desses</h3>
          <p className="text-xs text-[#7A716A]">
            Escolhidos pela curadoria, perto de você
          </p>
        </div>
        {suggestions.data?.length ? (
          suggestions.data.map((s) => (
            <SuggestionRow
              key={s.id}
              s={s}
              disabled={add.isPending}
              onAdd={() => add.mutate(s)}
            />
          ))
        ) : (
          <Link
            href="/experiencias"
            className="block rounded-full bg-[#E4775B] py-3 text-center text-sm font-bold text-white"
          >
            Ver experiências
          </Link>
        )}
      </section>
      <p className="border-t border-[#DDD8CE] pt-4 text-xs text-[#7A716A]">
        Toda sexta soltamos os rolês da semana
      </p>
    </div>
  );
}

function ago(iso: string): string {
  const h = (Date.now() - Date.parse(iso)) / 36e5;
  if (h < 1) return "agora";
  if (h < 24) return `há ${Math.floor(h)} h`;
  return `há ${Math.floor(h / 24)} d`;
}

/** Prova social real: última pessoa que entrou num plano seu. */
export function SocialProofCard() {
  const { client, user } = useSupabase();
  const proof = useQuery({
    queryKey: ["plan-social-proof", user?.id],
    enabled: Boolean(client && user),
    queryFn: () => fetchSocialProof(client!, user!.id),
  });
  if (!proof.data) return null;
  const { name, target, joinedAt } = proof.data;
  return (
    <div className="flex items-center gap-3 rounded-[20px] bg-[#E4775B]/15 px-4 py-3">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full border-2 border-[#E4775B] bg-[#F9F7F2] text-xs font-bold">
        {name[0]}
      </span>
      <div className="min-w-0">
        <b className="block text-sm">{name} confirmou presença</b>
        <small className="block truncate text-[11px] text-[#7A716A]">
          no {target} · {ago(joinedAt)}
        </small>
      </div>
    </div>
  );
}

/** Um próximo evento sem plano (borda tracejada). */
export function SuggestionCard() {
  const suggestions = useSuggestions();
  const { add } = useWantToGo();
  const s = suggestions.data?.[0];
  if (!s) return null;
  return (
    <>
      <div className="flex items-center gap-3 rounded-[24px] border-2 border-dashed border-[#E4775B]/40 p-4">
        <Link
          href={`/experiencias/${s.id}`}
          className="flex min-w-0 flex-1 items-center gap-3"
        >
          <span className="size-14 shrink-0 rounded-2xl bg-[#E4775B]/15" />
          <span className="min-w-0">
            <small className="block text-xs text-[#E4775B]">
              Rolê da semana
            </small>
            <b className="block truncate text-[15px] font-extrabold">
              {s.name}
            </b>
            <small className="block truncate text-xs text-[#7A716A]">
              {subtitle(s)}
            </small>
          </span>
        </Link>
        <button
          className="shrink-0 self-end rounded-full bg-[#E4775B]/15 px-4 py-2.5 text-xs font-bold text-[#E4775B] disabled:opacity-60"
          disabled={add.isPending}
          onClick={() => add.mutate(s)}
        >
          Quero ir
        </button>
      </div>
    </>
  );
}
