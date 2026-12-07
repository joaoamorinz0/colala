"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { SECTION_GAP } from "@/constants/design";
import { fetchCuratorsWithUpdates } from "@/services/curators.service";

/**
 * Seção "Curadores" do Discover: avatares circulares clicáveis para
 * /curadoria/[slug]. Loading/erro/empty tratados aqui para nunca travar
 * a página de Discover. Ordenação: seguidas > com novidade > resto.
 * Anel na cor_primaria quando há novidade.
 */
export function CuratorsSection() {
  const curatorsQuery = useQuery({
    queryKey: ["discover-curators"],
    queryFn: fetchCuratorsWithUpdates,
  });

  const curators = [...(curatorsQuery.data ?? [])].sort((a, b) => {
    const rank = (c: typeof a) => (c.is_following ? 0 : c.has_new ? 1 : 2);
    return rank(a) - rank(b);
  });

  if (
    curatorsQuery.isLoading ||
    curatorsQuery.isError ||
    curators.length === 0
  ) {
    return null;
  }

  return (
    <section className={SECTION_GAP}>
      <div className="flex items-center gap-2">
        <Sparkles className="text-primary size-5" />
        <h2 className="text-foreground text-xl font-extrabold tracking-tight">
          Curadores
        </h2>
      </div>

      <div className="flex gap-4 overflow-x-auto pb-1">
        {curators
          .filter((curator) => curator.slug)
          .map((curator) => {
            const displayName = curator.name ?? curator.nome ?? "Curadoria";
            const avatar =
              curator.avatar_url || curator.logo_url || curator.cover_image;

            return (
              <Link
                key={curator.id}
                href={`/curadoria/${curator.slug}`}
                className="flex w-16 shrink-0 flex-col items-center gap-1.5 text-center"
              >
                <div
                  className={cn(
                    "bg-muted text-muted-foreground flex size-14 items-center justify-center overflow-hidden rounded-full text-sm font-bold",
                    curator.has_new ? "border-2" : "border-border border",
                  )}
                  style={
                    curator.has_new
                      ? { borderColor: curator.cor_primaria || undefined }
                      : undefined
                  }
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
                <span className="text-muted-foreground line-clamp-1 w-full text-[11px] font-medium">
                  {displayName}
                </span>
              </Link>
            );
          })}
      </div>
    </section>
  );
}
