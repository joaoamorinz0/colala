"use client";

import { useState } from "react";
import { EmptyState } from "@/components/layout";
import { PlaceCard } from "@/components/place";
import { ProfileSearchRow } from "@/components/profile";
import { SkeletonCard } from "@/components/ui/skeleton-card";
import { LIST_STACK, SECTION_GAP } from "@/constants/design";
import { cn } from "@/lib/utils";
import { calculateDistanceKm, type Coordinates } from "@/lib/distance";
import type { Place } from "@/types/place";
import type { Profile } from "@/types/profile";

type UserCoordinates = Coordinates | null;
type SearchTab = "places" | "people";

export type SearchResultsProps = {
  places: Place[];
  profiles: Profile[];
  isLoading: boolean;
  isLoadingProfiles: boolean;
  userCoordinates: UserCoordinates;
  query: string;
};

function getDistanceKm(
  place: Place,
  userCoordinates: UserCoordinates,
): number | undefined {
  if (
    !userCoordinates ||
    typeof place.latitude !== "number" ||
    typeof place.longitude !== "number"
  ) {
    return undefined;
  }

  return calculateDistanceKm(userCoordinates, {
    latitude: place.latitude,
    longitude: place.longitude,
  });
}

/**
 * Resultados de busca do Discover: lugares e perfis públicos.
 * A busca de pessoas só é ativada quando existe um termo digitado.
 */
export function SearchResults({
  places,
  profiles,
  isLoading,
  isLoadingProfiles,
  userCoordinates,
  query,
}: SearchResultsProps) {
  const [tab, setTab] = useState<SearchTab>("places");
  const trimmedQuery = query.trim();
  const showPeopleTab = trimmedQuery.length > 0;

  return (
    <section className={SECTION_GAP}>
      {showPeopleTab ? (
        <div
          className="flex gap-2"
          role="tablist"
          aria-label="Tipo de resultado"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === "places"}
            onClick={() => setTab("places")}
            className={cn(
              "h-10 flex-1 rounded-full border text-sm font-semibold transition-colors",
              tab === "places"
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card text-card-foreground hover:bg-muted",
            )}
          >
            Lugares
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "people"}
            onClick={() => setTab("people")}
            className={cn(
              "h-10 flex-1 rounded-full border text-sm font-semibold transition-colors",
              tab === "people"
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card text-card-foreground hover:bg-muted",
            )}
          >
            Pessoas
          </button>
        </div>
      ) : null}

      {tab === "places" ? (
        <>
          <h1 className="text-foreground text-xl font-extrabold tracking-tight">
            {trimmedQuery ? `Lugares para "${trimmedQuery}"` : "Resultados"}
          </h1>

          {isLoading ? (
            <div className={LIST_STACK}>
              <SkeletonCard lines={3} />
              <SkeletonCard lines={3} />
              <SkeletonCard lines={3} />
            </div>
          ) : places.length > 0 ? (
            <div className={LIST_STACK}>
              {places.map((place) => (
                <PlaceCard
                  key={place.id}
                  place={place}
                  distanceKm={getDistanceKm(place, userCoordinates)}
                />
              ))}
            </div>
          ) : (
            <EmptyState
              title="Nenhum lugar encontrado"
              description="Tente mudar o termo da busca, selecionar outra categoria ou ajustar os filtros."
            />
          )}
        </>
      ) : (
        <>
          <h1 className="text-foreground text-xl font-extrabold tracking-tight">
            Pessoas
          </h1>

          {isLoadingProfiles ? (
            <div className={LIST_STACK}>
              <SkeletonCard lines={2} />
              <SkeletonCard lines={2} />
            </div>
          ) : profiles.length > 0 ? (
            <div className={LIST_STACK}>
              {profiles.map((profile) => (
                <ProfileSearchRow key={profile.id} profile={profile} />
              ))}
            </div>
          ) : (
            <EmptyState
              title="Nenhuma pessoa encontrada"
              description={`Nenhum perfil corresponde a "${trimmedQuery}". Tente buscar pelo nome ou @usuário.`}
            />
          )}
        </>
      )}
    </section>
  );
}
