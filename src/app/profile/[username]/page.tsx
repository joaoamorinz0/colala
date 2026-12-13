import { notFound } from "next/navigation";
import { Navbar } from "@/components/navigation/navbar";
import { PlacesCarouselSection } from "@/components/place";
import {
  ProfileHeader,
  PublicReviewCard,
  VisitorCta,
} from "@/components/profile";
import { APP_SHELL, PAGE_X } from "@/constants/design";
import { cn } from "@/lib/utils";
import {
  createSupabaseServerClient,
  createSupabaseServerSessionClient,
} from "@/lib/supabase/server";
import { fetchPublicPassport } from "@/services/badges.service";
import {
  fetchProfileByUsername,
  fetchProfileInterestsByUser,
  fetchProfileSocialLinksByUser,
  fetchReviewsByUser,
  reviewPlaceToPlace,
} from "@/services/profiles";

// ─── Types ─────────────────────────────────────────────────────────────────────
type PublicProfilePageProps = {
  params: Promise<{ username: string }>;
};

// Next.js hands dynamic segments through still percent-encoded (e.g. a
// trailing space in a username arrives as "%20"), so decode before querying.
function decodeUsername(username: string) {
  try {
    return decodeURIComponent(username);
  } catch {
    return username;
  }
}

// ─── Metadata ──────────────────────────────────────────────────────────────────
export async function generateMetadata({ params }: PublicProfilePageProps) {
  const { username } = await params;
  const profile = await fetchProfileByUsername(decodeUsername(username));

  return {
    title: profile?.name ? `${profile.name} (@${profile.username})` : username,
    description:
      profile?.bio ??
      `Perfil público de @${username} no Colalá. Veja avaliações e lugares favoritos.`,
  };
}

// ─── Main Page ─────────────────────────────────────────────────────────────────
export default async function PublicProfilePage({
  params,
}: PublicProfilePageProps) {
  const { username } = await params;
  const profile = await fetchProfileByUsername(decodeUsername(username));

  if (!profile) {
    notFound();
  }

  const anonClient = createSupabaseServerClient();
  const [reviews, interests, socialLinks, passport, sessionClient] =
    await Promise.all([
      fetchReviewsByUser(profile.id),
      fetchProfileInterestsByUser(profile.id),
      fetchProfileSocialLinksByUser(profile.id),
      anonClient && profile.username
        ? fetchPublicPassport(anonClient, profile.username)
        : null,
      createSupabaseServerSessionClient(),
    ]);
  const uniquePlaces = reviews.filter(
    (review, index, all) =>
      all.findIndex((item) => item.place_id === review.place_id) === index,
  );
  const { data: sessionUser } = sessionClient
    ? await sessionClient.auth.getUser()
    : { data: { user: null } };
  const isOwnProfile = sessionUser.user?.id === profile.id;
  const isAnonymousVisitor = !sessionUser.user;
  const earnedBadges = (passport?.badges ?? []).filter((b) => b.awardedAt);
  const displayName = profile.name ?? `@${profile.username}`;
  const places = uniquePlaces.map(reviewPlaceToPlace);

  return (
    <div className={cn(APP_SHELL, "bg-background relative min-h-dvh")}>
      <div className="pt-4">
        {/* ── Header (respeita toggles de privacidade) ── */}
        <ProfileHeader
          profile={profile}
          reviewCount={reviews.length}
          reviewedPlaceCount={uniquePlaces.length}
          showCity={profile.show_city !== false}
          showInstagram={profile.show_instagram !== false}
          interests={interests}
          socialLinks={socialLinks}
          badges={earnedBadges}
          isOwnProfile={isOwnProfile}
        />
      </div>

      <div className={cn(PAGE_X, "mx-auto pb-36 md:max-w-[680px]")}>
        <div className="block h-px bg-gray-200" />

        {/* ── Places evaluated (carrossel) ── */}
        <PlacesCarouselSection
          title="Lugares avaliados"
          places={places}
          className="mt-8"
        />

        {/* ── Public reviews ── */}
        <section className="mt-8">
          <h2 className="text-foreground text-lg font-bold tracking-tight">
            Avaliações
          </h2>
          {reviews.length > 0 ? (
            <div className="mt-4 space-y-3">
              {reviews.map((review) => (
                <PublicReviewCard
                  key={review.id}
                  review={review}
                  variant="profile"
                />
              ))}
            </div>
          ) : (
            <p className="text-muted-foreground mt-4 text-sm">
              Este usuário ainda não avaliou nenhum lugar.
            </p>
          )}
        </section>
      </div>

      {isAnonymousVisitor ? (
        <VisitorCta firstName={displayName.split(" ")[0]} />
      ) : null}

      <Navbar />
    </div>
  );
}
