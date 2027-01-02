export type Profile = {
  id: string;
  name: string | null;
  username: string | null;
  avatar_url: string | null;
  cover_image: string | null;
  bio: string | null;
  city: string | null;
  instagram: string | null;
  show_city: boolean | null;
  show_instagram: boolean | null;
  /** null = ainda não passou pelo onboarding. */
  onboarded_at: string | null;
  created_at: string;
  updated_at: string | null;
};
