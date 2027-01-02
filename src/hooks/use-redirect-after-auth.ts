import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { onboardingPath } from "@/lib/auth-redirect";
import { useSupabase } from "@/providers";

/** Tira da tela de entrada quem já tem sessão, passando pelo onboarding se faltar. */
export function useRedirectAfterAuth(redirectTo: string) {
  const router = useRouter();
  const { user, profile, isLoading } = useSupabase();

  useEffect(() => {
    if (!user || isLoading) return;
    const needsOnboarding = profile && !profile.onboarded_at;
    router.replace(
      (needsOnboarding ? onboardingPath(redirectTo) : redirectTo) as never,
    );
  }, [user, profile, isLoading, redirectTo, router]);
}
