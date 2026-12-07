import type { Metadata } from "next";
import Link from "next/link";
import { Navbar } from "@/components/navigation/navbar";
import { EmptyState } from "@/components/layout";
import { APP_SHELL, PAGE_X, SECTION_GAP } from "@/constants/design";
import { cn } from "@/lib/utils";
import { fetchActiveCurators } from "@/services/curators.service";
import { Sparkles } from "lucide-react";

export const metadata: Metadata = {
  title: "Curadoria",
  description: "Conheça as curadorias editoriais do Colalá.",
};

export default async function CuratorsIndexPage() {
  const curators = await fetchActiveCurators();

  return (
    <div className={cn(APP_SHELL, "bg-background relative min-h-dvh")}>
      <div className={cn(PAGE_X, "pt-8 pb-36", SECTION_GAP)}>
        <div className="flex items-center gap-2">
          <Sparkles className="text-primary size-5" />
          <h1 className="text-foreground text-2xl font-extrabold tracking-tight">
            Curadoria
          </h1>
        </div>

        {curators.length === 0 ? (
          <EmptyState
            icon={Sparkles}
            title="Nenhuma curadoria disponível"
            description="Ainda não temos curadorias ativas. Volte em breve."
          />
        ) : (
          <div className="space-y-stack-sm">
            {curators.map((curator) => {
              const displayName = curator.name ?? curator.nome ?? "Curadoria";
              const avatar =
                curator.cover_image || curator.avatar_url || curator.logo_url;
              const tagline = curator.tagline || curator.short_description;
              const areas = curator.areas ?? [];

              return (
                <Link
                  key={curator.id}
                  href={`/curadoria/${curator.slug}`}
                  className="border-border bg-card hover:bg-muted rounded-card flex items-center gap-3 border p-4 transition-colors"
                >
                  <div className="border-border bg-muted text-muted-foreground flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-full border text-sm font-bold">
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

                  <div className="min-w-0 flex-1">
                    <h2 className="text-card-foreground truncate text-base font-semibold">
                      {displayName}
                    </h2>
                    {tagline && (
                      <p className="text-muted-foreground mt-0.5 line-clamp-2 text-sm leading-relaxed">
                        {tagline}
                      </p>
                    )}
                    {areas.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {areas.slice(0, 3).map((area) => (
                          <span
                            key={area}
                            className="bg-primary/10 text-primary inline-flex h-6 items-center rounded-full px-2 text-[11px] font-semibold"
                          >
                            {area}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
      <Navbar />
    </div>
  );
}
