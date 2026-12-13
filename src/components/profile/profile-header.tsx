"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CalendarDays,
  ChevronRight,
  MapPin,
  Share2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { detectPlatform } from "@/lib/social-platforms";
import { normalizeInstagramHandle } from "@/lib/instagram";
import type { Profile } from "@/types/profile";
import type { ProfileInterest } from "@/types/profile-interest";
import type { ProfileSocialLink } from "@/types/profile-social-link";
import { SocialPlatformIcon } from "./social-platform-icon";
import { SocialLinksDisplay } from "./social-links-display";
import { InterestChips } from "./interest-chips";
import { BadgeChipRow, type ProfileBadge } from "./badge-chip-row";
import { ExpandableText } from "@/components/curators/expandable-text";
import { Button } from "@/components/ui";

export type ProfileHeaderProps = {
  profile: Profile;
  reviewCount: number;
  reviewedPlaceCount: number;
  showCity?: boolean;
  showInstagram?: boolean;
  interests?: ProfileInterest[];
  socialLinks?: ProfileSocialLink[];
  badges?: ProfileBadge[];
  /** Dono vendo o próprio perfil: troca "Compartilhar" por "Editar perfil". */
  isOwnProfile?: boolean;
  className?: string;
};

function formatMemberSince(value: string) {
  return new Date(value).toLocaleDateString("pt-BR", {
    month: "long",
    year: "numeric",
  });
}

function getInitials(profile: Profile) {
  const displayName = profile.name ?? `@${profile.username}`;
  return displayName
    .split(" ")
    .map((part: string) => part[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

async function shareProfile(displayName: string) {
  const url = typeof window !== "undefined" ? window.location.href : "";
  if (typeof navigator !== "undefined" && navigator.share) {
    try {
      await navigator.share({ title: displayName, url });
      return;
    } catch (error) {
      // Cancelar a folha de compartilhamento é uma ação intencional:
      // não copie o link para a área de transferência nesse caso.
      if (error instanceof Error && error.name === "AbortError") return;
      // Outros erros podem usar o fallback de cópia.
    }
  }
  if (typeof navigator !== "undefined" && navigator.clipboard) {
    await navigator.clipboard.writeText(url);
  }
}

export function ProfileHeader({
  profile,
  reviewCount,
  reviewedPlaceCount,
  showCity = true,
  showInstagram = true,
  interests = [],
  socialLinks = [],
  badges = [],
  isOwnProfile = false,
  className,
}: ProfileHeaderProps) {
  const router = useRouter();
  const displayName = profile.name ?? `@${profile.username}`;
  const initials = getInitials(profile);
  const instagramHandle = profile.instagram
    ? normalizeInstagramHandle(profile.instagram)
    : null;
  // O Instagram do perfil (campo legado) já aparece como chip próprio abaixo;
  // evita mostrá-lo de novo caso também exista em profile_social_links.
  const otherSocialLinks = socialLinks.filter((link) => {
    const isInstagram = detectPlatform(link.url).name === "instagram";
    // The privacy toggle must hide Instagram in both the legacy profile
    // field and the newer social-links collection.
    if (!showInstagram && isInstagram) return false;
    // When the legacy handle is shown above, avoid rendering it twice.
    if (showInstagram && instagramHandle && isInstagram) return false;
    return true;
  });

  return (
    <header
      className={cn("relative mx-auto w-full md:max-w-[680px]", className)}
    >
      {/* isolate: sem stacking context próprio, o gradiente/botões absolutos
          daqui (position:relative sem z-index) "vazam" para cima do avatar,
          que vem depois no DOM mas não é posicionado — bug real visto em
          produção, não só percepção. */}
      <div
        className={cn(
          "relative isolate h-[170px] overflow-hidden rounded-b-[20px]",
          profile.cover_image
            ? "bg-muted"
            : "bg-gradient-to-b from-[#F8F7F4] to-[#D97757]/15",
        )}
      >
        {profile.cover_image ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={profile.cover_image}
              alt=""
              aria-hidden="true"
              className="size-full object-cover"
            />
            <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/35 to-transparent" />
          </>
        ) : null}

        <button
          type="button"
          onClick={() => router.back()}
          aria-label="Voltar"
          className="absolute top-3 left-3 flex size-10 items-center justify-center rounded-full bg-white/70 text-[#222] shadow-sm backdrop-blur-sm"
        >
          <ArrowLeft className="size-5" />
        </button>
        <button
          type="button"
          onClick={() => shareProfile(displayName)}
          aria-label="Compartilhar perfil"
          className="absolute top-3 right-3 flex size-10 items-center justify-center rounded-full bg-white/70 text-[#222] shadow-sm backdrop-blur-sm"
        >
          <Share2 className="size-5" />
        </button>
      </div>

      {/* px-5 (20px) alinha com o raio do canto arredondado do banner
          (rounded-b-[20px]); com menos inset o avatar cruza a curva do
          canto e cria um recorte estranho atrás dele. */}
      <div className="px-5">
        <div className="flex items-start gap-3">
          {/* relative z-10: o banner é position:relative (para os botões
              absolutos), então mesmo vindo antes no DOM ele pinta por cima
              de um elemento estático como este avatar; sem isso a metade
              sobreposta do avatar ficava escondida atrás do banner. */}
          {profile.avatar_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={profile.avatar_url}
              alt={`Avatar de ${displayName}`}
              className="border-background relative z-10 -mt-11 size-22 shrink-0 rounded-full border-[5px] object-cover shadow-md"
            />
          ) : (
            <div className="border-background bg-primary/10 text-primary relative z-10 -mt-11 flex size-22 shrink-0 items-center justify-center rounded-full border-[5px] text-2xl font-bold shadow-md">
              {initials}
            </div>
          )}

          <div className="min-w-0 flex-1 pt-2">
            <h1 className="text-[22px] font-bold tracking-tight text-[#222]">
              {displayName}
            </h1>
            <p className="text-sm text-[#6f6b66]">@{profile.username}</p>
          </div>
        </div>

        {badges.length > 0 ? (
          <BadgeChipRow badges={badges} className="mt-3" />
        ) : null}

        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm">
          {showInstagram && instagramHandle ? (
            <a
              href={`https://instagram.com/${instagramHandle}`}
              target="_blank"
              rel="noopener noreferrer"
              className="bg-muted inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[#222] transition-colors hover:bg-[#EFEBE4]"
            >
              <SocialPlatformIcon
                platform={{
                  name: "instagram",
                  displayName: "Instagram",
                  hostname: "instagram.com",
                  icon: "Instagram",
                }}
                className="size-3.5 shrink-0"
              />
              <span className="font-semibold">{instagramHandle}</span>
              <ChevronRight className="size-3.5 text-[#6f6b66]" />
            </a>
          ) : null}
          {otherSocialLinks.length > 0 ? (
            <SocialLinksDisplay links={otherSocialLinks} align="start" />
          ) : null}
          {showCity && profile.city ? (
            <span className="flex items-center gap-1 text-[#6f6b66]">
              <MapPin className="size-3.5" />
              {profile.city}
            </span>
          ) : null}
        </div>

        <p className="mt-1.5 flex items-center gap-1 text-sm text-[#6f6b66]">
          <CalendarDays className="size-3.5" />
          No Colalá desde {formatMemberSince(profile.created_at)}
        </p>

        {profile.bio && (
          <ExpandableText
            text={profile.bio}
            className="mt-3 text-sm leading-relaxed text-[#222]/80"
          />
        )}

        <div className="mt-4 flex items-center gap-4 text-sm text-[#6f6b66]">
          <span>
            <strong className="text-[#222]">{reviewCount}</strong>{" "}
            {reviewCount === 1 ? "avaliação" : "avaliações"}
          </span>
          <span>
            <strong className="text-[#222]">{reviewedPlaceCount}</strong>{" "}
            {reviewedPlaceCount === 1 ? "lugar avaliado" : "lugares avaliados"}
          </span>
        </div>

        <div className="mt-3 flex gap-2">
          {isOwnProfile ? (
            <Button asChild className="h-11 flex-1 rounded-full">
              <Link href="/profile/edit">Editar perfil</Link>
            </Button>
          ) : (
            <Button
              className="h-11 flex-1 rounded-full"
              onClick={() => shareProfile(displayName)}
            >
              <Share2 className="size-4" />
              Compartilhar perfil
            </Button>
          )}
        </div>

        {interests.length > 0 ? (
          <div className="mt-5">
            <InterestChips interests={interests} />
          </div>
        ) : null}
      </div>
    </header>
  );
}
