"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  ArrowLeft,
  Bookmark,
  CalendarDays,
  Check,
  Heart,
  Instagram,
  PenLine,
  Share2,
  Sparkles,
} from "lucide-react";
import { Navbar } from "@/components/navigation/navbar";
import { EmptyState } from "@/components/layout";
import { APP_SHELL, PAGE_X, SECTION_GAP } from "@/constants/design";
import { cn } from "@/lib/utils";
import { getFontOptionById } from "@/lib/font-catalog";
import { getAccessibleBrandColor } from "@/lib/color-contrast";
import { GoogleFontLoader } from "@/components/ui/google-font-loader";
import { useSupabase } from "@/providers/supabase-provider";
import {
  formatDayMonth,
  getEventLocationLabel,
  getEventPriceLabel,
} from "@/lib/event-format";
import type { Collaborator } from "@/types/collaborator";
import type { CuratorHighlight } from "@/types/curator-highlight";
import type { Event } from "@/types/event";
import {
  deleteCuratorHighlight,
  deleteCuratorPost,
  fetchCuratorPostsPage,
  fetchCuratorPublicStats,
  fetchCuratorUpdates,
  fetchEventInterestCounts,
  fetchIsFollowingCurator,
  fetchMyCuratorProgress,
  fetchPostReactionCounts,
  fetchUpcomingEventsByCurator,
  fetchVisibleHighlights,
  logCuratorView,
  markCuratorSeen,
  toggleCuratorFollow,
  togglePostReaction,
  type CuratorPost,
} from "@/services/curators.service";
import { addEventWantToGo } from "@/services/plans.service";
import { deleteEvent } from "@/services/events.service";
import { ItemActionsMenu } from "@/components/curators/item-actions-menu";
import { useDeferredDelete } from "@/hooks/use-deferred-delete";
import { HighlightsCarousel } from "./highlights-carousel";
import { useCuratorPermission } from "@/hooks/use-curator-permission";
import {
  CuratorFab,
  type CuratorFabAction,
} from "@/components/curators/curator-fab";
import { AddEventSheet } from "@/components/curators/add-event-sheet";
import { AddPostSheet } from "@/components/curators/add-post-sheet";
import { AddHighlightSheet } from "@/components/curators/add-highlight-sheet";
import { BadgeCelebration } from "@/components/curators/badge-celebration";
import { UnfollowSheet } from "@/components/curators/unfollow-sheet";
import { EditorialCover } from "@/components/curators/editorial-cover";
import { ExpandableText } from "@/components/curators/expandable-text";
import { formatRelativeTime } from "@/lib/format-relative-time";
import {
  StoryViewer,
  type StoryItem,
} from "@/components/curators/story-viewer";
import { useToast } from "@/components/ui/toast";

/** Fundo de capa gerado quando a curadoria não tem `cover_image` própria:
 * gradiente da cor primária para um tom mais escuro + textura de pontos
 * discreta (opacidade 0.12), sem reaproveitar a foto de perfil. */
function generatedCoverStyle(color: string): CSSProperties {
  return {
    backgroundImage: [
      `url("data:image/svg+xml,${encodeURIComponent(
        '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><circle cx="4" cy="4" r="2" fill="white" opacity="0.12"/></svg>',
      )}")`,
      `linear-gradient(160deg, ${color} 0%, ${darken(color, 0.35)} 100%)`,
    ].join(", "),
    backgroundRepeat: "repeat, no-repeat",
  };
}

function darken(hex: string, amount: number): string {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return hex;
  const num = parseInt(clean, 16);
  const r = Math.max(0, Math.round(((num >> 16) & 255) * (1 - amount)));
  const g = Math.max(0, Math.round(((num >> 8) & 255) * (1 - amount)));
  const b = Math.max(0, Math.round((num & 255) * (1 - amount)));
  return `#${[r, g, b].map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}

type CuratorPageClientProps = {
  curator: Collaborator;
  initialEvents: Event[];
  initialHighlights: CuratorHighlight[];
};

/** Normaliza qualquer formato de input em "@usuario". */
function toInstagramHandle(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  const normalized = trimmed
    .replace(/^https?:\/\//i, "")
    .replace(/^www\./i, "")
    .replace(/^instagram\.com\//i, "")
    .replace(/^@+/, "")
    .replace(/\/+$/, "");
  if (!normalized) return null;
  return `@${normalized}`;
}

function formatSinceDate(dateStr: string | undefined): string | null {
  if (!dateStr) return null;
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return null;
  const formatted = new Intl.DateTimeFormat("pt-BR", {
    month: "short",
    year: "numeric",
  }).format(date);
  // "set. de 2026" -> "set. 2026"
  return formatted.replace(" de ", " ").replace(/\.?$/, ".");
}

function firstName(name: string): string {
  return name.split(" ")[0] ?? name;
}

function withAlpha(hex: string, alpha: string): string {
  return `${hex}${alpha}`;
}

const pluralRules = new Intl.PluralRules("pt-BR");

function pluralize(
  count: number | undefined,
  singular: string,
  plural: string,
): string {
  const n = count ?? 0;
  const form = pluralRules.select(n);
  return `${n} ${form === "one" ? singular : plural}`;
}

export function CuratorPageClient({
  curator,
  initialEvents,
  initialHighlights,
}: CuratorPageClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { client, user } = useSupabase();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [shareFeedback, setShareFeedback] = useState(false);
  const [storyIndex, setStoryIndex] = useState<number | null>(null);
  const storyTriggerRef = useRef<HTMLElement | null>(null);
  const [agendaFilter, setAgendaFilter] = useState<
    "semana" | "proximas" | "gratis"
  >("proximas");
  const { canManage } = useCuratorPermission(curator.id);
  const [activeSheet, setActiveSheet] = useState<CuratorFabAction | null>(null);
  const [editingEvent, setEditingEvent] = useState<Event | null>(null);
  const [editingPost, setEditingPost] = useState<CuratorPost | null>(null);
  const [editingHighlight, setEditingHighlight] =
    useState<CuratorHighlight | null>(null);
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
  const [showUnfollowConfirm, setShowUnfollowConfirm] = useState(false);
  const [followToast, setFollowToast] = useState<string | null>(null);
  const followButtonRef = useRef<HTMLButtonElement>(null);

  const displayName = curator.name ?? curator.nome ?? "Curadoria";
  const cover = curator.cover_image;
  const avatar = curator.avatar_url || curator.logo_url;
  const tagline = curator.tagline || curator.short_description;
  const about = curator.about || curator.bio;
  const areas = curator.areas ?? [];
  const curatorColor = curator.cor_primaria || "#E07455";
  const reactionColor = getAccessibleBrandColor(curatorColor);
  const instagramHandle = toInstagramHandle(
    curator.instagram_url ?? curator.instagram ?? null,
  );
  const font = getFontOptionById(curator.font_family ?? undefined);
  const editorialFontFamily = font
    ? `"${font.family}", serif`
    : "Fraunces, serif";

  const redirectTo = `/curadoria/${curator.slug}`;

  // Log de visita + marcar como visto (se seguidor logado) após ~3s.
  useEffect(() => {
    logCuratorView(curator.slug ?? "");
  }, [curator.slug]);

  const followingQuery = useQuery({
    queryKey: ["curator-following", curator.id, user?.id],
    queryFn: () => fetchIsFollowingCurator(curator.id),
    enabled: Boolean(user),
  });

  useEffect(() => {
    if (!user || !followingQuery.data) return;
    const timeout = setTimeout(() => {
      markCuratorSeen(curator.id);
    }, 3000);
    return () => clearTimeout(timeout);
  }, [user, followingQuery.data, curator.id]);

  const statsQuery = useQuery({
    queryKey: ["curator-stats", curator.id],
    queryFn: () => fetchCuratorPublicStats(curator.id),
  });

  const followMutation = useMutation({
    mutationFn: async (nextIsFollowing: boolean) => {
      if (!client || !user) {
        router.push(
          `/login?redirectTo=${encodeURIComponent(redirectTo)}&autofollow=1`,
        );
        return;
      }
      await toggleCuratorFollow(curator.id, !nextIsFollowing);
    },
    onMutate: async (nextIsFollowing: boolean) => {
      if (!user) return { previous: undefined };
      await queryClient.cancelQueries({
        queryKey: ["curator-following", curator.id, user.id],
      });
      const previous = followingQuery.data;
      queryClient.setQueryData(
        ["curator-following", curator.id, user.id],
        nextIsFollowing,
      );
      if (nextIsFollowing) {
        setFollowToast(
          `Você vai ver as novidades da ${firstName(displayName)} aqui e no Descobrir`,
        );
        setTimeout(() => setFollowToast(null), 3000);
      }
      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (!user) return;
      queryClient.setQueryData(
        ["curator-following", curator.id, user.id],
        (context as { previous?: boolean } | undefined)?.previous ?? false,
      );
      toast.show("Não deu pra seguir agora. Tenta de novo?", "error");
    },
    onSettled: () => {
      queryClient.invalidateQueries({
        queryKey: ["curator-following", curator.id, user?.id],
      });
      queryClient.invalidateQueries({
        queryKey: ["curator-stats", curator.id],
      });
      queryClient.invalidateQueries({
        queryKey: ["discover-curators"],
      });
    },
  });

  // Veio do login após clicar em Seguir deslogado: segue automaticamente.
  useEffect(() => {
    if (!user || searchParams.get("autofollow") !== "1") return;
    if (followingQuery.data) return;
    followMutation.mutate(true);
    router.replace(redirectTo as never);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, searchParams]);

  const progressQuery = useQuery({
    queryKey: ["curator-progress", curator.id, user?.id],
    queryFn: () => fetchMyCuratorProgress(curator.id),
    enabled: Boolean(user),
  });

  const updatesQuery = useQuery({
    queryKey: ["curator-updates", curator.id],
    queryFn: () => fetchCuratorUpdates(curator.id, 30),
  });

  // Não vistas primeiro (mais antiga -> mais nova); vistas depois (mais nova -> mais antiga).
  const sortedUpdates = [...(updatesQuery.data ?? [])].sort((a, b) => {
    if (a.is_new !== b.is_new) return a.is_new ? -1 : 1;
    const at = new Date(a.created_at).getTime();
    const bt = new Date(b.created_at).getTime();
    return a.is_new ? at - bt : bt - at;
  });

  const eventsQuery = useQuery({
    queryKey: ["curator-page-events", curator.id],
    queryFn: () => fetchUpcomingEventsByCurator(curator.id),
    initialData: initialEvents,
  });

  const highlightsQuery = useQuery({
    queryKey: ["curator-page-highlights", curator.id],
    queryFn: () => fetchVisibleHighlights(curator.id),
    initialData: initialHighlights,
  });

  function handleDeleteEvent(id: string) {
    schedule(id, {
      hide: () => hideItem(id),
      restore: () => restoreItem(id),
      deleteFn: async () => {
        await deleteEvent(id);
        queryClient.invalidateQueries({
          queryKey: ["curator-page-events", curator.id],
        });
        queryClient.invalidateQueries({
          queryKey: ["curator-updates", curator.id],
        });
      },
      message: "Evento excluído",
    });
  }

  function handleDeletePost(id: string) {
    schedule(id, {
      hide: () => hideItem(id),
      restore: () => restoreItem(id),
      deleteFn: async () => {
        await deleteCuratorPost(id);
        queryClient.invalidateQueries({
          queryKey: ["curator-posts", curator.id],
        });
        queryClient.invalidateQueries({
          queryKey: ["curator-posts-featured", curator.id],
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
          queryKey: ["curator-page-highlights", curator.id],
        });
        queryClient.invalidateQueries({
          queryKey: ["curator-updates", curator.id],
        });
      },
      message: "Destaque excluído",
    });
  }

  const DIARY_PAGE_SIZE = 10;

  const featuredPostsQuery = useQuery({
    queryKey: ["curator-posts-featured", curator.id],
    queryFn: () =>
      fetchCuratorPostsPage(curator.id, {
        from: 0,
        to: 19,
        featuredOnly: true,
      }),
  });

  const postsQuery = useInfiniteQuery({
    queryKey: ["curator-posts", curator.id],
    queryFn: ({ pageParam }) =>
      fetchCuratorPostsPage(curator.id, {
        from: pageParam * DIARY_PAGE_SIZE,
        to: pageParam * DIARY_PAGE_SIZE + DIARY_PAGE_SIZE - 1,
        featuredOnly: false,
      }),
    initialPageParam: 0,
    getNextPageParam: (lastPage, allPages) =>
      lastPage.length < DIARY_PAGE_SIZE ? undefined : allPages.length,
  });

  const diaryPosts = [
    ...(featuredPostsQuery.data ?? []),
    ...(postsQuery.data?.pages.flat() ?? []),
  ];
  const postIds = diaryPosts.map((post) => post.id);
  const reactionsQuery = useQuery({
    queryKey: ["curator-post-reactions", postIds],
    queryFn: () => fetchPostReactionCounts(postIds),
    enabled: postIds.length > 0,
  });

  // curator_updates now only returns kind="post" (diary publications).
  const storyItems: StoryItem[] = sortedUpdates.map((update) => ({
    id: update.item_id,
    kind: "post",
    title: update.title,
    image: update.image_url,
    createdAt: update.created_at,
    post: diaryPosts.find((p) => p.id === update.item_id) ?? {
      id: update.item_id,
      collaborator_id: curator.id,
      title: update.title ?? "",
      body: null,
      image_url: update.image_url,
      is_featured: null,
      status: "published",
      published_at: update.created_at,
    },
  }));

  function closeStoryViewer() {
    setStoryIndex(null);
    markCuratorSeen(curator.id);
    queryClient.invalidateQueries({
      queryKey: ["curator-updates", curator.id],
    });
    storyTriggerRef.current?.focus();
  }

  async function handleShare() {
    const url = typeof window !== "undefined" ? window.location.href : "";
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({ title: displayName, url });
        return;
      } catch {
        // usuário cancelou ou não suportado; cai no fallback abaixo
      }
    }
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      await navigator.clipboard.writeText(url);
      setShareFeedback(true);
      setTimeout(() => setShareFeedback(false), 2000);
    }
  }

  const progress = Math.min(progressQuery.data ?? 0, 3);
  const showHistory = Boolean(user) && (progressQuery.data ?? 0) >= 1;

  const now = Date.now();
  const filteredEvents = (eventsQuery.data ?? initialEvents)
    .filter((event) => !hiddenIds.has(event.id))
    .filter((event) => {
      if (agendaFilter === "gratis") return Boolean(event.is_free);
      const start = new Date(event.start_date).getTime();
      const weekMs = 7 * 24 * 60 * 60 * 1000;
      if (agendaFilter === "semana") return start - now <= weekMs;
      return true;
    });

  const visibleHighlights = (highlightsQuery.data ?? initialHighlights).filter(
    (h) => !hiddenIds.has(h.id),
  );

  return (
    <div className={cn(APP_SHELL, "relative min-h-dvh bg-[#F6F2EC]")}>
      <GoogleFontLoader fonts={[curator.font_family ?? undefined]} />

      <div
        className={cn(
          "pb-[calc(var(--spacing-navbar)+env(safe-area-inset-bottom)+1.5rem)]",
          canManage &&
            "pb-[calc(var(--spacing-navbar)+env(safe-area-inset-bottom)+96px)]",
        )}
      >
        {/* 1. Capa */}
        <section className="relative h-[320px] w-full overflow-hidden">
          {cover ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={cover}
              alt={`Capa de ${displayName}`}
              className="size-full object-cover"
            />
          ) : (
            <div
              className="size-full"
              style={generatedCoverStyle(curatorColor)}
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/10 to-transparent" />

          {canManage && !cover && (
            <button
              type="button"
              onClick={() => router.push(`/curadoria/${curator.slug}/editar`)}
              className="absolute top-16 right-4 rounded-full bg-white/90 px-3.5 py-2 text-xs font-bold text-[#241F1C] shadow-sm focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
            >
              Adicionar capa
            </button>
          )}

          <div className="absolute inset-x-0 top-0 flex items-center justify-between p-4">
            <button
              type="button"
              aria-label="Voltar"
              onClick={() => router.back()}
              className="flex size-11 items-center justify-center rounded-full bg-white/90 text-[#241F1C] shadow-sm focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
            >
              <ArrowLeft className="size-5" />
            </button>
            <button
              type="button"
              aria-label="Compartilhar"
              onClick={handleShare}
              className="flex size-11 items-center justify-center rounded-full bg-white/90 text-[#241F1C] shadow-sm focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
            >
              <Share2 className="size-5" />
            </button>
          </div>

          {shareFeedback && (
            <span className="absolute top-16 right-4 rounded-full bg-white/90 px-3 py-1 text-xs font-medium text-[#241F1C]">
              Link copiado
            </span>
          )}

          <div
            className="absolute inset-x-0 space-y-1 px-4 text-white"
            style={{ bottom: "56px" }}
          >
            {/* rótulo e tagline ficam acima da área onde o avatar entra
                (que sobrepõe a capa com margin-top negativo), nunca sob ele */}
            {areas.length > 0 && (
              <p className="text-[11px] font-bold tracking-[0.15em] uppercase">
                CURADORIA DE {areas.join(" & ").toUpperCase()}
              </p>
            )}
            {tagline && (
              <p
                className="line-clamp-2 text-base italic"
                style={{ fontFamily: editorialFontFamily }}
              >
                &ldquo;{tagline}&rdquo;
              </p>
            )}
          </div>
        </section>

        <div className={cn(PAGE_X, SECTION_GAP)}>
          {/* 2. Identidade */}
          <section className="relative z-10 -mt-9 space-y-2">
            <div
              className="flex size-[84px] items-center justify-center overflow-hidden rounded-full bg-white text-base font-bold text-[#6B625B]"
              style={{
                boxShadow: `0 0 0 3px #F6F2EC, 0 0 0 6px ${curatorColor}`,
              }}
            >
              {avatar ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={avatar}
                  alt={displayName}
                  className="size-full object-cover"
                />
              ) : (
                displayName
                  .split(" ")
                  .map((part) => part[0])
                  .join("")
                  .slice(0, 2)
                  .toUpperCase()
              )}
            </div>
            <h1
              className="text-[22px] font-extrabold text-[#241F1C]"
              style={{ fontFamily: editorialFontFamily }}
            >
              {displayName}
            </h1>
            <p className="text-sm text-[#6B625B]">
              {instagramHandle && (
                <a
                  href={`https://instagram.com/${instagramHandle.replace(/^@/, "")}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 hover:text-[#241F1C] focus-visible:ring-2 focus-visible:ring-[#241F1C] focus-visible:outline-none"
                >
                  <Instagram className="size-3.5" />
                  {instagramHandle}
                </a>
              )}
              {instagramHandle && curator.created_at ? " · " : ""}
              {formatSinceDate(curator.created_at)
                ? `desde ${formatSinceDate(curator.created_at)}`
                : null}
            </p>
          </section>

          {/* 3. Números + Seguir */}
          <section className="rounded-[20px] bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-1 gap-4 text-left">
                <StatItem
                  value={pluralize(
                    statsQuery.data?.recommendations,
                    "indicação",
                    "indicações",
                  )}
                />
                <StatItem
                  value={pluralize(
                    statsQuery.data?.followers,
                    "seguidor",
                    "seguidores",
                  )}
                />
                <StatItem
                  value={pluralize(
                    statsQuery.data?.went_together,
                    "foi junto",
                    "foram junto",
                  )}
                />
              </div>
              <div className="relative">
                {canManage ? (
                  <button
                    type="button"
                    onClick={() =>
                      router.push(`/curadoria/${curator.slug}/editar`)
                    }
                    className="flex h-11 items-center gap-1.5 rounded-full border border-[#241F1C] bg-transparent px-5 text-sm font-bold text-[#241F1C] transition-colors focus-visible:ring-2 focus-visible:ring-[#241F1C] focus-visible:outline-none"
                  >
                    <PenLine className="size-4" />
                    Editar perfil
                  </button>
                ) : (
                  <>
                    <button
                      ref={followButtonRef}
                      type="button"
                      aria-label={
                        followingQuery.data ? "Deixar de seguir" : "Seguir"
                      }
                      onClick={() => {
                        if (followingQuery.data) {
                          setShowUnfollowConfirm(true);
                          return;
                        }
                        followMutation.mutate(true);
                      }}
                      className={cn(
                        "flex h-11 items-center gap-1.5 rounded-full px-5 text-sm font-bold transition-colors focus-visible:ring-2 focus-visible:ring-[#241F1C] focus-visible:outline-none",
                        followingQuery.data
                          ? "border border-[#241F1C] bg-transparent text-[#241F1C]"
                          : "bg-[#241F1C] text-white",
                      )}
                    >
                      {followingQuery.data && <Check className="size-4" />}
                      {followingQuery.data ? "Seguindo" : "Seguir"}
                    </button>
                    <UnfollowSheet
                      open={showUnfollowConfirm}
                      name={firstName(displayName)}
                      triggerRef={followButtonRef}
                      onClose={() => setShowUnfollowConfirm(false)}
                      onConfirm={() => followMutation.mutate(false)}
                    />
                  </>
                )}
              </div>
            </div>
          </section>

          {followToast && (
            <div
              role="status"
              className="rounded-full bg-[#241F1C] px-4 py-2 text-center text-xs font-medium text-white"
            >
              {followToast}
            </div>
          )}

          <BadgeCelebration
            collaboratorId={curator.id}
            achieved={(progressQuery.data ?? 0) >= 3}
          />

          {/* 4. Seu histórico com ela */}
          {showHistory && (
            <section
              className="rounded-[20px] p-4"
              style={{ backgroundColor: withAlpha(curatorColor, "1f") }}
            >
              <div className="flex items-center gap-1.5">
                {[0, 1, 2].map((i) => (
                  <span
                    key={i}
                    className={cn(
                      "size-3.5 rounded-full",
                      i < progress ? "" : "border-2 border-dashed",
                    )}
                    style={
                      i < progress
                        ? { backgroundColor: curatorColor }
                        : { borderColor: curatorColor }
                    }
                  />
                ))}
              </div>
              {progress >= 3 ? (
                <p className="mt-2 flex items-center gap-1.5 text-sm font-semibold text-[#241F1C]">
                  <Sparkles
                    className="size-4"
                    style={{ color: curatorColor }}
                  />
                  Você é da turma da {firstName(displayName)}
                </p>
              ) : (
                <p className="mt-2 line-clamp-2 text-sm text-[#241F1C]">
                  <strong className="font-semibold">
                    Você já foi a{" "}
                    {pluralize(progressQuery.data, "rolê", "rolês")} da{" "}
                    {firstName(displayName)}.
                  </strong>{" "}
                  Mais {Math.max(0, 3 - progress)} e ganha o selo Olhar de
                  Curadoria.
                </p>
              )}
            </section>
          )}

          {/* 5. Novidades */}
          <UpdatesSection
            updates={sortedUpdates}
            isLoading={updatesQuery.isLoading}
            curatorColor={curatorColor}
            onOpen={(index, trigger) => {
              storyTriggerRef.current = trigger;
              setStoryIndex(index);
            }}
          />

          {/* 6. Pra esse fim de semana */}
          <HighlightsCarousel
            highlights={visibleHighlights}
            curatorName={displayName}
            curatorColor={curatorColor}
            canManage={canManage}
            onEdit={(highlight) => {
              setEditingHighlight(highlight);
              setActiveSheet("highlight");
            }}
            onDelete={(id) => handleDeleteHighlight(id)}
          />

          {/* 7. Agenda */}
          <section className={SECTION_GAP}>
            <div className="flex items-center gap-2">
              <CalendarDays
                className="size-5"
                style={{ color: curatorColor }}
              />
              <h2 className="text-xl font-extrabold tracking-tight text-[#241F1C]">
                Agenda da {firstName(displayName)}
              </h2>
            </div>

            <div className="flex gap-2">
              {[
                { key: "semana" as const, label: "Esta semana" },
                { key: "proximas" as const, label: "Próximas" },
                { key: "gratis" as const, label: "Grátis" },
              ].map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() => setAgendaFilter(chip.key)}
                  className={cn(
                    "h-9 rounded-full px-3.5 text-xs font-semibold",
                    agendaFilter === chip.key
                      ? "bg-[#241F1C] text-white"
                      : "bg-white text-[#6B625B]",
                  )}
                >
                  {chip.label}
                </button>
              ))}
            </div>

            {filteredEvents.length > 0 ? (
              <div className="space-y-2.5">
                {filteredEvents.map((event) => (
                  <AgendaEventCard
                    key={event.id}
                    event={event}
                    curatorColor={curatorColor}
                    editorialFontFamily={editorialFontFamily}
                    canManage={canManage}
                    onEdit={() => {
                      setEditingEvent(event);
                      setActiveSheet("event");
                    }}
                    onDelete={() => handleDeleteEvent(event.id)}
                  />
                ))}
              </div>
            ) : (
              <EmptyState
                icon={CalendarDays}
                title="Nenhum evento por aqui ainda"
                description={`A ${firstName(displayName)} está preparando as próximas indicações.`}
              />
            )}
          </section>

          {/* 8. Diário */}
          <DiarySection
            featuredPosts={(featuredPostsQuery.data ?? []).filter(
              (p) => !hiddenIds.has(p.id),
            )}
            posts={(postsQuery.data?.pages.flat() ?? []).filter(
              (p) => !hiddenIds.has(p.id),
            )}
            reactions={reactionsQuery.data ?? []}
            editorialFontFamily={editorialFontFamily}
            redirectTo={redirectTo}
            canManage={canManage}
            reactionColor={reactionColor}
            hasNextPage={Boolean(postsQuery.hasNextPage)}
            isFetchingNextPage={postsQuery.isFetchingNextPage}
            fetchNextPage={() => postsQuery.fetchNextPage()}
            onEdit={(post) => {
              setEditingPost(post);
              setActiveSheet("post");
            }}
            onDelete={(id) => handleDeletePost(id)}
          />

          {/* 9. Sobre */}
          {about && (
            <section className={SECTION_GAP}>
              <h2 className="text-xl font-extrabold tracking-tight text-[#241F1C]">
                Sobre
              </h2>
              <div className="rounded-3xl bg-white p-5">
                {/* shortcut: parágrafos ficam no mesmo <p> (whitespace-pre-line),
                    a linha em branco do \n\n aproxima o espaçamento de 12px em
                    vez de <p> por parágrafo; troque se a medição de 6 linhas
                    precisar ser exata por parágrafo */}
                <ExpandableText
                  text={about}
                  maxLines={6}
                  className="text-sm leading-relaxed whitespace-pre-line text-[#6B625B]"
                />
                {areas.length > 0 && (
                  <div className="mt-4 flex flex-wrap gap-2">
                    {areas.map((area) => (
                      <span
                        key={area}
                        className="inline-flex h-8 items-center rounded-full bg-[#F6F2EC] px-3 text-xs font-semibold text-[#241F1C]"
                      >
                        {area}
                      </span>
                    ))}
                  </div>
                )}
                {instagramHandle && (
                  <a
                    href={`https://instagram.com/${instagramHandle.replace(/^@/, "")}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-[#241F1C] hover:underline focus-visible:ring-2 focus-visible:ring-[#241F1C] focus-visible:outline-none"
                  >
                    <Instagram className="size-3.5" />
                    {instagramHandle}
                  </a>
                )}
              </div>
            </section>
          )}
        </div>
      </div>

      {canManage && (
        <>
          <CuratorFab
            color={curatorColor}
            onSelect={(action) => {
              if (action === "profile") {
                router.push(`/curadoria/${curator.slug}/editar`);
                return;
              }
              setEditingEvent(null);
              setEditingPost(null);
              setEditingHighlight(null);
              setActiveSheet(action);
            }}
          />
          <AddEventSheet
            open={activeSheet === "event"}
            onClose={() => {
              setActiveSheet(null);
              setEditingEvent(null);
            }}
            collaboratorId={curator.id}
            initialData={editingEvent ?? undefined}
          />
          <AddPostSheet
            open={activeSheet === "post"}
            onClose={() => {
              setActiveSheet(null);
              setEditingPost(null);
            }}
            collaboratorId={curator.id}
            initialData={editingPost ?? undefined}
          />
          <AddHighlightSheet
            open={activeSheet === "highlight"}
            onClose={() => {
              setActiveSheet(null);
              setEditingHighlight(null);
            }}
            collaboratorId={curator.id}
            initialData={editingHighlight ?? undefined}
          />
        </>
      )}

      <Navbar />

      {storyIndex !== null && (
        <StoryViewer
          items={storyItems}
          startIndex={storyIndex}
          curatorName={displayName}
          curatorAvatar={avatar}
          curatorColor={curatorColor}
          editorialFontFamily={editorialFontFamily}
          onClose={closeStoryViewer}
        />
      )}
    </div>
  );
}

function StatItem({ value }: { value: string }) {
  const [count, ...labelParts] = value.split(" ");
  return (
    <div>
      <p className="text-lg font-extrabold text-[#241F1C]">{count}</p>
      <p className="text-[11px] text-[#6B625B]">{labelParts.join(" ")}</p>
    </div>
  );
}

function UpdatesSection({
  updates,
  isLoading,
  curatorColor,
  onOpen,
}: {
  updates: Array<{
    kind: "post";
    item_id: string;
    title: string | null;
    image_url: string | null;
    is_new: boolean;
  }>;
  isLoading: boolean;
  curatorColor: string;
  onOpen: (index: number, trigger: HTMLElement) => void;
}) {
  if (isLoading) return null;
  if (updates.length === 0) return null;
  const newCount = updates.filter((u) => u.is_new).length;

  return (
    <section className="space-y-2">
      <h2 className="text-xl font-extrabold tracking-tight text-[#241F1C]">
        Novidades
      </h2>
      {newCount > 0 && (
        <p className="text-xs font-medium text-[#6B625B]">
          {newCount} novas desde sua última visita
        </p>
      )}
      <div className="-mx-page-x px-page-x flex snap-x gap-3 overflow-x-auto pb-1">
        {updates.map((update, index) => {
          const truncatedTitle =
            update.title && update.title.length > 10
              ? `${update.title.slice(0, 10)}…`
              : update.title;
          return (
            <button
              key={update.item_id}
              type="button"
              onClick={(e) => onOpen(index, e.currentTarget)}
              className="flex w-16 shrink-0 snap-start flex-col items-center gap-1 text-center focus-visible:ring-2 focus-visible:ring-[#241F1C] focus-visible:outline-none"
            >
              <div
                className="flex size-16 items-center justify-center overflow-hidden rounded-full border-2 bg-white"
                style={{
                  borderColor: update.is_new ? curatorColor : "#D8CEC5",
                }}
              >
                {update.image_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={update.image_url}
                    alt={update.title ?? ""}
                    className="size-full object-cover"
                  />
                ) : (
                  <span
                    className="flex size-full items-center justify-center text-lg font-extrabold text-white"
                    style={{ backgroundColor: curatorColor }}
                  >
                    {update.title?.trim()?.[0]?.toUpperCase() ?? "?"}
                  </span>
                )}
              </div>
              <span className="w-full text-[10px] text-[#6B625B]">
                {truncatedTitle}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function AgendaEventCard({
  event,
  curatorColor,
  editorialFontFamily,
  canManage,
  onEdit,
  onDelete,
}: {
  event: Event;
  curatorColor: string;
  editorialFontFamily: string;
  canManage?: boolean;
  onEdit?: () => void;
  onDelete?: () => void;
}) {
  const { client, user } = useSupabase();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { day, month } = formatDayMonth(event.start_date);
  const weekday = new Intl.DateTimeFormat("pt-BR", { weekday: "short" }).format(
    new Date(`${event.start_date}T12:00:00`),
  );

  const interestQuery = useQuery({
    queryKey: ["event-interest", event.id],
    queryFn: () => fetchEventInterestCounts([event.id]),
    enabled: Boolean(canManage),
  });
  const wantToGo =
    interestQuery.data?.find((row) => row.event_id === event.id)?.want_to_go ??
    0;

  const wantMutation = useMutation({
    mutationFn: async () => {
      if (!client || !user) {
        router.push(
          `/login?redirectTo=${encodeURIComponent(window.location.pathname)}`,
        );
        return;
      }
      await addEventWantToGo(client, user.id, event.id);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["event-interest", event.id] });
    },
  });

  return (
    <div className="flex items-center gap-3 rounded-[18px] bg-white p-3">
      <div className="flex w-12 shrink-0 flex-col items-center">
        <span className="text-[11px] font-bold text-[#B4482C] capitalize">
          {weekday}
        </span>
        <span className="text-xl font-extrabold text-[#241F1C]">{day}</span>
        <span className="text-[10px] font-semibold text-[#6B625B]">
          {month}
        </span>
      </div>
      <div className="size-14 shrink-0 overflow-hidden rounded-[12px]">
        {event.cover_image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={event.cover_image}
            alt={event.name}
            className="size-full object-cover"
          />
        ) : (
          <EditorialCover
            color={curatorColor}
            title={event.name}
            editorialFontFamily={editorialFontFamily}
            className="p-1.5"
          />
        )}
      </div>
      <Link
        href={`/experiencias/${event.slug}` as never}
        className="min-w-0 flex-1"
      >
        {event.category?.name && (
          <p className="text-[11px] font-semibold tracking-wide text-[#6B625B] uppercase">
            {event.category.name}
          </p>
        )}
        <p className="truncate text-sm font-semibold text-[#241F1C]">
          {event.name}
        </p>
        <p className="truncate text-xs text-[#6B625B]">
          {getEventLocationLabel(event)} · {getEventPriceLabel(event)}
        </p>
      </Link>
      <button
        type="button"
        aria-label="Quero ir"
        onClick={() => wantMutation.mutate()}
        disabled={wantMutation.isPending}
        className="flex size-11 shrink-0 items-center justify-center rounded-full bg-[#F6F2EC] text-[#241F1C] disabled:opacity-60"
      >
        <Bookmark className="size-5" />
      </button>
      {canManage && (
        <ItemActionsMenu
          buttonClassName="bg-[#F6F2EC] shadow-none"
          onEdit={onEdit}
          onDelete={() => onDelete?.()}
          confirmMessage={
            wantToGo > 0
              ? `${wantToGo} pessoa${wantToGo === 1 ? "" : "s"} marcaram Quero ir. Excluir mesmo assim?`
              : `Excluir "${event.name}"? Essa ação não pode ser desfeita.`
          }
        />
      )}
    </div>
  );
}

const reactionIcons = {
  amei: Heart,
  quero_ir: Bookmark,
  fui: Check,
} as const;

function PostReactionPill({
  postId,
  kind,
  label,
  count,
  isMine,
  redirectTo,
  color,
}: {
  postId: string;
  kind: "amei" | "quero_ir" | "fui";
  label: string;
  count: number;
  isMine: boolean;
  redirectTo: string;
  color: string;
}) {
  const { client, user } = useSupabase();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [pulse, setPulse] = useState(false);

  const mutation = useMutation({
    mutationFn: async () => {
      if (!client || !user) {
        router.push(`/login?redirectTo=${encodeURIComponent(redirectTo)}`);
        return;
      }
      await togglePostReaction(client, user.id, postId, kind, isMine);
    },
    onMutate: async () => {
      if (!user) return;
      await queryClient.cancelQueries({ queryKey: ["curator-post-reactions"] });
      queryClient.setQueriesData<
        Array<{
          post_id: string;
          amei: number;
          quero_ir: number;
          fui: number;
          mine: string[];
        }>
      >({ queryKey: ["curator-post-reactions"] }, (old) =>
        (old ?? []).map((r) =>
          r.post_id === postId
            ? {
                ...r,
                [kind]: r[kind] + (isMine ? -1 : 1),
                mine: isMine
                  ? r.mine.filter((k) => k !== kind)
                  : [...r.mine, kind],
              }
            : r,
        ),
      );
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["curator-post-reactions"] });
    },
  });

  const Icon = reactionIcons[kind];

  return (
    <button
      type="button"
      aria-label={label}
      onClick={() => {
        setPulse(true);
        setTimeout(() => setPulse(false), 200);
        navigator.vibrate?.(10);
        mutation.mutate();
      }}
      disabled={mutation.isPending}
      className={cn(
        "inline-flex h-9 shrink-0 scale-100 items-center gap-1.5 rounded-full border px-3 text-[13px] font-semibold whitespace-nowrap transition-transform duration-150 disabled:opacity-60",
        pulse && "scale-[1.05]",
        "focus-visible:ring-2 focus-visible:ring-[#241F1C] focus-visible:outline-none",
      )}
      style={
        isMine
          ? { backgroundColor: color, borderColor: color, color: "#FFFFFF" }
          : {
              backgroundColor: "transparent",
              borderColor: color,
              color: "#241F1C",
            }
      }
    >
      <Icon
        className="size-4 shrink-0"
        style={{ color: isMine ? "#FFFFFF" : color }}
      />
      <span>{label}</span>
      {count > 0 && (
        <span className="tabular-nums" style={{ opacity: 0.7 }}>
          {count}
        </span>
      )}
    </button>
  );
}

function DiarySection({
  featuredPosts,
  posts,
  reactions,
  editorialFontFamily,
  redirectTo,
  canManage,
  reactionColor,
  hasNextPage,
  isFetchingNextPage,
  fetchNextPage,
  onEdit,
  onDelete,
}: {
  featuredPosts: CuratorPost[];
  posts: CuratorPost[];
  reactions: Array<{
    post_id: string;
    amei: number;
    quero_ir: number;
    fui: number;
    mine: string[];
  }>;
  editorialFontFamily: string;
  redirectTo: string;
  canManage: boolean;
  reactionColor: string;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  fetchNextPage: () => void;
  onEdit?: (post: CuratorPost) => void;
  onDelete?: (id: string) => void;
}) {
  const sentinelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasNextPage) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting) fetchNextPage();
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasNextPage, fetchNextPage]);

  const featuredIds = new Set(featuredPosts.map((p) => p.id));
  const allPosts = [
    ...featuredPosts,
    ...posts.filter((p) => !featuredIds.has(p.id)),
  ];

  if (allPosts.length === 0) {
    if (!canManage) return null;
    return (
      <section className={SECTION_GAP}>
        <h2 className="text-xl font-extrabold tracking-tight text-[#241F1C]">
          Diário
        </h2>
        <EmptyState
          icon={CalendarDays}
          title="Escreva seu primeiro post"
          description="Seus seguidores vão ver nas novidades."
        />
      </section>
    );
  }
  const reactionByPost = new Map(reactions.map((r) => [r.post_id, r]));

  return (
    <section className={SECTION_GAP}>
      <h2 className="text-xl font-extrabold tracking-tight text-[#241F1C]">
        Diário
      </h2>

      <div className="space-y-2">
        {allPosts.map((post) => (
          <DiaryPostCard
            key={post.id}
            post={post}
            pinned={featuredIds.has(post.id)}
            reaction={reactionByPost.get(post.id)}
            editorialFontFamily={editorialFontFamily}
            redirectTo={redirectTo}
            reactionColor={reactionColor}
            canManage={canManage}
            onEdit={onEdit ? () => onEdit(post) : undefined}
            onDelete={onDelete ? () => onDelete(post.id) : undefined}
          />
        ))}
      </div>

      {hasNextPage && (
        <div ref={sentinelRef} className="h-1">
          {isFetchingNextPage && (
            <p className="text-center text-xs text-[#6B625B]">
              Carregando mais...
            </p>
          )}
        </div>
      )}
    </section>
  );
}

function DiaryPostCard({
  post,
  pinned,
  reaction,
  editorialFontFamily,
  redirectTo,
  reactionColor,
  canManage,
  onEdit,
  onDelete,
}: {
  post: CuratorPost;
  pinned: boolean;
  reaction:
    { amei: number; quero_ir: number; fui: number; mine: string[] } | undefined;
  editorialFontFamily: string;
  redirectTo: string;
  reactionColor: string;
  canManage?: boolean;
  onEdit?: () => void;
  onDelete?: () => void;
}) {
  const mine = reaction?.mine ?? [];

  return (
    <div
      id={`post-${post.id}`}
      className="flex flex-col rounded-[20px] bg-white p-5"
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium text-[#6B625B]">
          {post.published_at ? formatRelativeTime(post.published_at) : ""}
        </p>
        <div className="flex items-center gap-2">
          {pinned && (
            <span className="rounded-full bg-[#F4EDE8] px-2 py-0.5 text-[10px] font-bold tracking-wide text-[#6B625B] uppercase">
              Fixado
            </span>
          )}
          {canManage && (
            <ItemActionsMenu
              buttonClassName="size-11 bg-[#F6F2EC] shadow-none"
              onEdit={onEdit}
              onDelete={() => onDelete?.()}
            />
          )}
        </div>
      </div>
      <h3
        className="mt-2 text-[20px] font-bold text-[#241F1C]"
        style={{ fontFamily: editorialFontFamily }}
      >
        {post.title}
      </h3>
      {post.image_url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={post.image_url}
          alt={post.title}
          className="mt-3 aspect-[4/5] w-full rounded-2xl object-cover"
        />
      ) : (
        <EditorialCover
          color={reactionColor}
          title={post.title}
          editorialFontFamily={editorialFontFamily}
          className="mt-3 aspect-[4/5] rounded-2xl"
          showText={false}
        />
      )}
      {post.body && (
        <ExpandableText
          text={post.body}
          className="mt-3 text-[15px] leading-relaxed text-[#3B342F]"
        />
      )}
      <div className="mt-4 flex [scrollbar-width:none] gap-2 overflow-x-auto [&::-webkit-scrollbar]:hidden">
        <PostReactionPill
          postId={post.id}
          kind="amei"
          label="Amei"
          count={reaction?.amei ?? 0}
          isMine={mine.includes("amei")}
          redirectTo={redirectTo}
          color={reactionColor}
        />
        <PostReactionPill
          postId={post.id}
          kind="quero_ir"
          label="Quero ir"
          count={reaction?.quero_ir ?? 0}
          isMine={mine.includes("quero_ir")}
          redirectTo={redirectTo}
          color={reactionColor}
        />
        <PostReactionPill
          postId={post.id}
          kind="fui"
          label="Fui!"
          count={reaction?.fui ?? 0}
          isMine={mine.includes("fui")}
          redirectTo={redirectTo}
          color={reactionColor}
        />
      </div>
    </div>
  );
}
