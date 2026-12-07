"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MoreVertical } from "lucide-react";
import { Navbar } from "@/components/navigation/navbar";
import { EmptyState } from "@/components/layout";
import { APP_SHELL, PAGE_X, SECTION_GAP } from "@/constants/design";
import { cn } from "@/lib/utils";
import { useSupabase } from "@/providers/supabase-provider";
import { useDeferredDelete } from "@/hooks/use-deferred-delete";
import { ConfirmSheet } from "@/components/curators/item-actions-menu";
import type { Collaborator } from "@/types/collaborator";
import {
  deleteCuratorHighlight,
  deleteCuratorPost,
  fetchAllHighlights,
  fetchCuratorActivity,
  fetchCuratorPosts,
  fetchCuratorStreak,
  fetchCuratorWeeklyStats,
  fetchEventInterestCounts,
  fetchUpcomingEventsByCurator,
  type CuratorActivityItem,
  type CuratorPost,
} from "@/services/curators.service";
import { deleteEvent } from "@/services/events.service";
import {
  CuratorFab,
  type CuratorFabAction,
} from "@/components/curators/curator-fab";
import { AddEventSheet } from "@/components/curators/add-event-sheet";
import { AddPostSheet } from "@/components/curators/add-post-sheet";
import { AddHighlightSheet } from "@/components/curators/add-highlight-sheet";
import { EditProfileSheet } from "@/components/curators/edit-profile-sheet";
import type { Event } from "@/types/event";
import type { CuratorHighlight } from "@/types/curator-highlight";

type PainelClientProps = {
  curator: Collaborator;
  userName: string | null;
};

function firstName(name: string): string {
  return name.split(" ")[0] ?? name;
}

function withAlpha(hex: string, alpha: string): string {
  return `${hex}${alpha}`;
}

function nextSundayEndOfDay(): Date {
  const now = new Date();
  const day = now.getDay(); // 0 = domingo
  const daysUntilSunday = day === 0 ? 0 : 7 - day;
  const sunday = new Date(now);
  sunday.setDate(now.getDate() + daysUntilSunday);
  sunday.setHours(23, 59, 59, 999);
  return sunday;
}

function isHighlightVisibleUntil(
  highlight: { visible_from: string | null; visible_until: string | null },
  until: Date,
): boolean {
  const now = new Date();
  const from = highlight.visible_from ? new Date(highlight.visible_from) : null;
  const to = highlight.visible_until ? new Date(highlight.visible_until) : null;
  if (from && from > until) return false; // só começa a aparecer depois do prazo
  if (to && to <= now) return false; // já expirou
  return true;
}

function formatActivityLine(item: CuratorActivityItem): string {
  const name = item.user_name;
  const title = item.item_title ?? "um rolê";
  switch (item.kind) {
    case "went":
      return name
        ? `${name} marcou "Fui!" em ${title}`
        : `${item.people} pessoas marcaram "Fui!" em ${title}`;
    case "want":
      return name
        ? `${name} salvou ${title}`
        : `${item.people} pessoas salvaram ${title}`;
    case "follow":
      return name
        ? `${name} começou a te seguir`
        : `${item.people} pessoas começaram a te seguir`;
    case "reaction_amei":
      return name
        ? `${name} amou ${title}`
        : `${item.people} pessoas amaram ${title}`;
    case "reaction_quero_ir":
      return name
        ? `${name} quer ir em ${title}`
        : `${item.people} pessoas querem ir em ${title}`;
    case "reaction_fui":
      return name
        ? `${name} marcou "Fui!" em ${title}`
        : `${item.people} pessoas marcaram "Fui!" em ${title}`;
    default:
      return name
        ? `${name} interagiu com ${title}`
        : `Alguém interagiu com ${title}`;
  }
}

export function PainelClient({ curator, userName }: PainelClientProps) {
  const { profile } = useSupabase();
  const queryClient = useQueryClient();
  const curatorColor = curator.cor_primaria || "#E07455";
  const greetingName = firstName(profile?.name ?? userName ?? "");
  const publicUrl = `/curadoria/${curator.slug}`;

  const [activeSheet, setActiveSheet] = useState<CuratorFabAction | null>(null);
  const [editingEvent, setEditingEvent] = useState<Event | null>(null);
  const [editingPost, setEditingPost] = useState<CuratorPost | null>(null);
  const [editingHighlight, setEditingHighlight] =
    useState<CuratorHighlight | null>(null);
  const [highlightTarget, setHighlightTarget] = useState<
    { kind: "event" | "post"; id: string } | undefined
  >(undefined);
  const [highlightDefaultUntil, setHighlightDefaultUntil] = useState<
    Date | undefined
  >(undefined);
  const [editingProfile, setEditingProfile] = useState(false);

  function handleFabSelect(action: CuratorFabAction) {
    setEditingEvent(null);
    setEditingPost(null);
    setEditingHighlight(null);
    setHighlightTarget(undefined);
    setHighlightDefaultUntil(undefined);
    setActiveSheet(action);
  }

  function closeSheets() {
    setActiveSheet(null);
    setEditingEvent(null);
    setEditingPost(null);
    setEditingHighlight(null);
    setHighlightTarget(undefined);
    setHighlightDefaultUntil(undefined);
  }

  const weeklyStatsQuery = useQuery({
    queryKey: ["curator-weekly-stats", curator.id],
    queryFn: () => fetchCuratorWeeklyStats(curator.id),
  });

  const streakQuery = useQuery({
    queryKey: ["curator-streak", curator.id],
    queryFn: () => fetchCuratorStreak(curator.id),
  });

  const activityQuery = useQuery({
    queryKey: ["curator-activity", curator.id],
    queryFn: () => fetchCuratorActivity(curator.id),
  });

  const eventsQuery = useQuery({
    queryKey: ["curator-painel-events", curator.id],
    queryFn: () => fetchUpcomingEventsByCurator(curator.id),
  });

  const postsQuery = useQuery({
    queryKey: ["curator-painel-posts", curator.id],
    queryFn: () => fetchCuratorPosts(curator.id),
  });

  const highlightsQuery = useQuery({
    queryKey: ["curator-painel-highlights", curator.id],
    queryFn: () => fetchAllHighlights(curator.id),
  });

  const sunday = useMemo(() => nextSundayEndOfDay(), []);
  const hasWeekendHighlight = (highlightsQuery.data ?? []).some((h) =>
    isHighlightVisibleUntil(h, sunday),
  );

  // Exclusão adiada (desfazer por 5s): item some da lista na hora, só
  // é excluído de fato (e some do bucket, quando aplicável) depois.
  const [hiddenIds, setHiddenIds] = useState<Set<string>>(new Set());
  const { schedule } = useDeferredDelete();
  function hideItem(id: string) {
    setHiddenIds((prev) => new Set(prev).add(id));
  }
  function restoreItem(id: string) {
    setHiddenIds((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  }

  const eventIds = (eventsQuery.data ?? []).map((e) => e.id);
  const eventInterestQuery = useQuery({
    queryKey: ["painel-event-interest", eventIds],
    queryFn: () => fetchEventInterestCounts(eventIds),
    enabled: eventIds.length > 0,
  });
  function wantToGoFor(eventId: string): number {
    return (
      (eventInterestQuery.data ?? []).find((r) => r.event_id === eventId)
        ?.want_to_go ?? 0
    );
  }

  function handleDeletePost(id: string) {
    schedule(id, {
      hide: () => hideItem(id),
      restore: () => restoreItem(id),
      deleteFn: async () => {
        await deleteCuratorPost(id);
        queryClient.invalidateQueries({
          queryKey: ["curator-painel-posts", curator.id],
        });
        queryClient.invalidateQueries({
          queryKey: ["curator-updates", curator.id],
        });
      },
      message: "Publicação excluída",
    });
  }

  function handleDeleteHighlight(id: string) {
    schedule(id, {
      hide: () => hideItem(id),
      restore: () => restoreItem(id),
      deleteFn: async () => {
        await deleteCuratorHighlight(id);
        queryClient.invalidateQueries({
          queryKey: ["curator-painel-highlights", curator.id],
        });
        queryClient.invalidateQueries({
          queryKey: ["curator-updates", curator.id],
        });
      },
      message: "Destaque excluído",
    });
  }

  function handleDeleteEvent(id: string) {
    schedule(id, {
      hide: () => hideItem(id),
      restore: () => restoreItem(id),
      deleteFn: async () => {
        await deleteEvent(id);
        queryClient.invalidateQueries({
          queryKey: ["curator-painel-events", curator.id],
        });
        queryClient.invalidateQueries({
          queryKey: ["curator-updates", curator.id],
        });
      },
      message: "Evento excluído",
    });
  }

  const stats = weeklyStatsQuery.data;
  const peopleWent = stats?.people_went ?? 0;
  const pageViews = stats?.page_views ?? 0;

  const streak = streakQuery.data;
  const weeks = streak?.weeks ?? 0;
  const activeThisWeek = streak?.active_this_week ?? true;

  return (
    <div className={cn(APP_SHELL, "relative min-h-dvh bg-[#F6F2EC]")}>
      <div className={cn(PAGE_X, SECTION_GAP, "pt-6 pb-36")}>
        {/* 1. Cabeçalho */}
        <section className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm text-[#6B625B]">
              Oi{greetingName ? `, ${greetingName}` : ""}
            </p>
            <h1 className="text-[22px] font-extrabold text-[#241F1C]">
              Sua curadoria
            </h1>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-2">
            <Link
              href={publicUrl as never}
              className="flex h-9 items-center rounded-full bg-white px-3.5 text-xs font-semibold text-[#241F1C]"
            >
              Ver como visitante
            </Link>
            <button
              type="button"
              onClick={() => setEditingProfile(true)}
              className="flex h-9 items-center rounded-full bg-white px-3.5 text-xs font-semibold text-[#241F1C]"
            >
              Editar perfil
            </button>
          </div>
        </section>

        {/* 2. Impacto da semana */}
        <section className="space-y-4 rounded-[20px] bg-[#241F1C] p-4 text-white">
          {weeklyStatsQuery.isLoading ? (
            <WeeklySkeleton />
          ) : weeklyStatsQuery.isError || !stats ? (
            <BlockError
              message="Não foi possível carregar o impacto da semana."
              onRetry={() => weeklyStatsQuery.refetch()}
            />
          ) : (
            <>
              <p
                className="text-[11px] font-bold tracking-[0.15em] uppercase"
                style={{ color: "#F4A68A" }}
              >
                ESTA SEMANA
              </p>
              <p
                className="text-xl font-semibold"
                style={{ fontFamily: "Fraunces, serif" }}
              >
                {peopleWent > 0
                  ? `Suas indicações levaram ${peopleWent} pessoa${
                      peopleWent === 1 ? "" : "s"
                    } pra rua.`
                  : `${pageViews} pessoa${
                      pageViews === 1 ? "" : "s"
                    } visitaram sua página esta semana.`}
              </p>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div>
                  <p className="text-lg font-extrabold">{stats.page_views}</p>
                  <p className="text-[11px] text-white/70">visitas na página</p>
                </div>
                <div>
                  <p className="text-lg font-extrabold">
                    {stats.new_followers}
                  </p>
                  <p className="text-[11px] text-white/70">novos seguidores</p>
                </div>
                <div>
                  <p className="text-lg font-extrabold">{stats.want_to_go}</p>
                  <p className="text-[11px] text-white/70">quero ir</p>
                </div>
              </div>
            </>
          )}
        </section>

        {/* 3. Sequência */}
        <section className="space-y-2 rounded-[20px] bg-white p-4">
          {streakQuery.isLoading ? (
            <div className="h-16 animate-pulse rounded-[12px] bg-[#F6F2EC]" />
          ) : streakQuery.isError || !streak ? (
            <BlockError
              message="Não foi possível carregar sua sequência."
              onRetry={() => streakQuery.refetch()}
            />
          ) : (
            <>
              <div className="flex items-center gap-1.5">
                {[0, 1, 2, 3, 4].map((i) => {
                  const filled = i < weeks;
                  const isCurrent = i === weeks;
                  const dashed = isCurrent && !activeThisWeek;
                  return (
                    <span
                      key={i}
                      className={cn(
                        "h-8 w-3 rounded-full",
                        dashed && "border-2 border-dashed bg-transparent",
                      )}
                      style={
                        filled
                          ? { backgroundColor: curatorColor }
                          : dashed
                            ? { borderColor: curatorColor }
                            : { backgroundColor: "#EDE6DC" }
                      }
                    />
                  );
                })}
              </div>
              <p className="text-sm font-semibold text-[#241F1C]">
                {weeks > 0
                  ? `${weeks} semana${weeks === 1 ? "" : "s"} seguida${
                      weeks === 1 ? "" : "s"
                    } ativa`
                  : "Comece sua sequência esta semana."}
              </p>
              {weeks > 0 && (
                <p className="text-xs text-[#6B625B]">
                  Um post ou indicação até domingo mantém a sequência.
                </p>
              )}
            </>
          )}
        </section>

        {/* 4. Lembrete */}
        {!highlightsQuery.isLoading && !hasWeekendHighlight && (
          <section
            className="space-y-2 rounded-[20px] p-4"
            style={{ backgroundColor: withAlpha(curatorColor, "1f") }}
          >
            <p className="text-sm font-bold text-[#241F1C]">
              Seu &quot;Pra esse fim de semana&quot; ainda tá vazio
            </p>
            <p className="text-sm text-[#6B625B]">
              Quem te segue costuma abrir sexta à tarde. Escolhe 2 ou 3 rolês?
            </p>
            <button
              type="button"
              onClick={() => {
                setEditingHighlight(null);
                setHighlightTarget(undefined);
                setHighlightDefaultUntil(sunday);
                setActiveSheet("highlight");
              }}
              className="inline-flex h-10 items-center rounded-full px-4 text-sm font-semibold text-white"
              style={{ backgroundColor: curatorColor }}
            >
              Montar seleção
            </button>
          </section>
        )}

        {/* 5. Quem foi com você */}
        <section className={SECTION_GAP}>
          <h2 className="text-xl font-extrabold tracking-tight text-[#241F1C]">
            Quem foi com você
          </h2>
          {activityQuery.isLoading ? (
            <ActivitySkeleton />
          ) : activityQuery.isError ? (
            <BlockError
              message="Não foi possível carregar a atividade recente."
              onRetry={() => activityQuery.refetch()}
            />
          ) : (activityQuery.data ?? []).length === 0 ? (
            <EmptyState
              title="Ainda sem atividade"
              description="Quando alguém for a um rolê seu, aparece aqui."
            />
          ) : (
            <div className="space-y-2">
              {(activityQuery.data ?? []).map((item, idx) => (
                <div
                  key={`${item.kind}-${item.happened_at}-${idx}`}
                  className="flex items-center gap-3 rounded-[16px] bg-white p-3"
                >
                  <div
                    className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#F6F2EC] text-xs font-bold text-[#6B625B]"
                    style={{ borderColor: curatorColor }}
                  >
                    {item.avatar_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={item.avatar_url}
                        alt=""
                        className="size-full object-cover"
                      />
                    ) : item.user_name ? (
                      item.user_name
                        .split(" ")
                        .map((p) => p[0])
                        .join("")
                        .slice(0, 2)
                        .toUpperCase()
                    ) : (
                      item.people
                    )}
                  </div>
                  <p className="min-w-0 flex-1 truncate text-sm text-[#241F1C]">
                    {formatActivityLine(item)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 6. Seu conteúdo */}
        <section className={SECTION_GAP} id="conteudo">
          <h2 className="text-xl font-extrabold tracking-tight text-[#241F1C]">
            Seu conteúdo
          </h2>

          <ContentSubsection
            title="Eventos"
            isLoading={eventsQuery.isLoading}
            isError={eventsQuery.isError}
            onRetry={() => eventsQuery.refetch()}
            emptyLabel="Nenhum evento criado ainda."
            items={(eventsQuery.data ?? [])
              .filter((event) => !hiddenIds.has(event.id))
              .map((event) => {
                const wantToGo = wantToGoFor(event.id);
                return {
                  id: event.id,
                  title: event.name,
                  status:
                    event.status === "published" ? "publicado" : "rascunho",
                  confirmMessage:
                    wantToGo > 0
                      ? `${wantToGo} pessoa${wantToGo === 1 ? "" : "s"} marcaram Quero ir. Excluir mesmo assim?`
                      : undefined,
                };
              })}
            onDelete={(id) => handleDeleteEvent(id)}
            onEdit={(id) => {
              const event = (eventsQuery.data ?? []).find((e) => e.id === id);
              if (event) {
                setEditingEvent(event);
                setActiveSheet("event");
              }
            }}
            onHighlight={(id) => {
              setEditingHighlight(null);
              setHighlightDefaultUntil(undefined);
              setHighlightTarget({ kind: "event", id });
              setActiveSheet("highlight");
            }}
          />

          <ContentSubsection
            title="Posts"
            isLoading={postsQuery.isLoading}
            isError={postsQuery.isError}
            onRetry={() => postsQuery.refetch()}
            emptyLabel="Nenhum post criado ainda."
            items={(postsQuery.data ?? [])
              .filter((post) => !hiddenIds.has(post.id))
              .map((post) => ({
                id: post.id,
                title: post.title,
                status: post.status === "published" ? "publicado" : "rascunho",
              }))}
            onDelete={(id) => handleDeletePost(id)}
            onEdit={(id) => {
              const post = (postsQuery.data ?? []).find((p) => p.id === id);
              if (post) {
                setEditingPost(post);
                setActiveSheet("post");
              }
            }}
            onHighlight={(id) => {
              setEditingHighlight(null);
              setHighlightDefaultUntil(undefined);
              setHighlightTarget({ kind: "post", id });
              setActiveSheet("highlight");
            }}
          />

          <ContentSubsection
            title="Destaques"
            isLoading={highlightsQuery.isLoading}
            isError={highlightsQuery.isError}
            onRetry={() => highlightsQuery.refetch()}
            emptyLabel="Nenhum destaque criado ainda."
            items={(highlightsQuery.data ?? [])
              .filter((h) => !hiddenIds.has(h.id))
              .map((h) => ({
                id: h.id,
                title:
                  h.label ||
                  h.event?.name ||
                  h.place?.name ||
                  h.post?.title ||
                  "Destaque",
                status: isHighlightVisibleUntil(h, new Date())
                  ? "visível"
                  : "oculto",
              }))}
            onDelete={(id) => handleDeleteHighlight(id)}
            onEdit={(id) => {
              const highlight = (highlightsQuery.data ?? []).find(
                (h) => h.id === id,
              );
              if (highlight) {
                setEditingHighlight(highlight);
                setHighlightTarget(undefined);
                setHighlightDefaultUntil(undefined);
                setActiveSheet("highlight");
              }
            }}
          />
        </section>
      </div>

      <CuratorFab color={curatorColor} onSelect={handleFabSelect} />

      <AddEventSheet
        open={activeSheet === "event"}
        onClose={closeSheets}
        collaboratorId={curator.id}
        initialData={editingEvent ?? undefined}
      />

      <AddPostSheet
        open={activeSheet === "post"}
        onClose={closeSheets}
        collaboratorId={curator.id}
        initialData={editingPost ?? undefined}
      />

      <AddHighlightSheet
        open={activeSheet === "highlight"}
        onClose={closeSheets}
        collaboratorId={curator.id}
        initialData={editingHighlight ?? undefined}
        defaultTarget={highlightTarget}
        defaultVisibleUntil={highlightDefaultUntil}
      />

      <EditProfileSheet
        open={editingProfile}
        onClose={() => setEditingProfile(false)}
        curator={curator}
      />

      <Navbar />
    </div>
  );
}

function WeeklySkeleton() {
  return (
    <div className="space-y-3">
      <div className="h-3 w-24 animate-pulse rounded bg-white/20" />
      <div className="h-6 w-full animate-pulse rounded bg-white/20" />
      <div className="grid grid-cols-3 gap-2">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-10 animate-pulse rounded bg-white/20" />
        ))}
      </div>
    </div>
  );
}

function ActivitySkeleton() {
  return (
    <div className="space-y-2">
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className="h-14 animate-pulse rounded-[16px] bg-white/60"
        />
      ))}
    </div>
  );
}

function BlockError({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div className="space-y-2 text-sm">
      <p className="text-[#6B625B]">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="font-semibold text-[#B4482C] underline"
      >
        Tentar novamente
      </button>
    </div>
  );
}

type ContentItem = {
  id: string;
  title: string;
  status: string;
  confirmMessage?: string;
};

function ContentSubsection({
  title,
  isLoading,
  isError,
  onRetry,
  emptyLabel,
  items,
  onDelete,
  onEdit,
  onHighlight,
}: {
  title: string;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  emptyLabel: string;
  items: ContentItem[];
  onDelete: (id: string) => void;
  onEdit?: (id: string) => void;
  onHighlight?: (id: string) => void;
}) {
  return (
    <div className="space-y-2">
      <h3 className="text-sm font-bold tracking-wide text-[#6B625B] uppercase">
        {title}
      </h3>
      {isLoading ? (
        <div className="space-y-2">
          {[0, 1].map((i) => (
            <div
              key={i}
              className="h-12 animate-pulse rounded-[14px] bg-white/60"
            />
          ))}
        </div>
      ) : isError ? (
        <BlockError
          message={`Não foi possível carregar ${title.toLowerCase()}.`}
          onRetry={onRetry}
        />
      ) : items.length === 0 ? (
        <p className="text-sm text-[#6B625B]">{emptyLabel}</p>
      ) : (
        <div className="space-y-2">
          {items.map((item) => (
            <ContentRow
              key={item.id}
              item={item}
              onDelete={() => onDelete(item.id)}
              onEdit={onEdit ? () => onEdit(item.id) : undefined}
              onHighlight={onHighlight ? () => onHighlight(item.id) : undefined}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function ContentRow({
  item,
  onDelete,
  onEdit,
  onHighlight,
}: {
  item: ContentItem;
  onDelete: () => void;
  onEdit?: () => void;
  onHighlight?: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  return (
    <div className="flex items-center gap-3 rounded-[14px] bg-white p-3">
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-[#241F1C]">
          {item.title}
        </p>
        <p className="text-xs text-[#6B625B] capitalize">{item.status}</p>
      </div>
      <div className="relative">
        <button
          type="button"
          ref={triggerRef}
          aria-label="Mais ações"
          onClick={() => setMenuOpen((v) => !v)}
          className="flex size-9 items-center justify-center rounded-full text-[#6B625B] hover:bg-[#F6F2EC]"
        >
          <MoreVertical className="size-4" />
        </button>
        {menuOpen && (
          <div className="absolute right-0 z-10 mt-1 w-36 overflow-hidden rounded-[12px] bg-white text-sm shadow-lg">
            <button
              type="button"
              disabled={!onEdit}
              onClick={() => {
                setMenuOpen(false);
                onEdit?.();
              }}
              className={cn(
                "block w-full px-3 py-2 text-left text-[#241F1C]",
                !onEdit && "text-[#6B625B] opacity-50",
              )}
            >
              Editar
            </button>
            <button
              type="button"
              disabled={!onHighlight}
              onClick={() => {
                setMenuOpen(false);
                onHighlight?.();
              }}
              className={cn(
                "block w-full px-3 py-2 text-left text-[#241F1C]",
                !onHighlight && "text-[#6B625B] opacity-50",
              )}
            >
              Destacar
            </button>
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                setConfirmOpen(true);
              }}
              className="block w-full px-3 py-2 text-left font-medium text-[#B4482C]"
            >
              Excluir
            </button>
          </div>
        )}
        <ConfirmSheet
          open={confirmOpen}
          message={
            item.confirmMessage ??
            `Excluir "${item.title}"? Essa ação não pode ser desfeita.`
          }
          triggerRef={triggerRef}
          onClose={() => setConfirmOpen(false)}
          onConfirm={() => {
            setConfirmOpen(false);
            onDelete();
          }}
        />
      </div>
    </div>
  );
}
