-- profiles_public_read only granted SELECT to `authenticated`, so every
-- server-rendered /profile/[username] request (anon key, no session) was
-- blocked by RLS and fell through to notFound(), even though the row
-- exists. Sibling tables used on the same page (reviews, profile_interests,
-- profile_social_links) already grant their public-read policy to anon too.
ALTER POLICY profiles_public_read ON public.profiles TO anon, authenticated;
