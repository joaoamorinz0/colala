"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { isAuthFlowPath, onboardingPath } from "@/lib/auth-redirect";
import { useSupabase } from "@/providers/supabase-provider";

/**
 * Leva ao onboarding quem tem sessão mas ainda não configurou o perfil
 * (contas antigas e primeiro acesso com Google) e guarda a página de origem.
 */
export function OnboardingGate() {
  const router = useRouter();
  const pathname = usePathname();
  const { profile } = useSupabase();

  useEffect(() => {
    if (!profile || profile.onboarded_at) return;
    if (isAuthFlowPath(pathname)) return;
    if (pathname === "/terms" || pathname === "/privacy") return;

    router.replace(onboardingPath(pathname + window.location.search) as never);
  }, [profile, pathname, router]);

  return null;
}
