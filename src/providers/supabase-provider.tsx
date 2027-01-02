"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createSupabaseBrowserClient } from "@/lib/supabase";
import { ensureProfile } from "@/services/profile.service";
import type { Profile } from "@/types/profile";
import type { SupabaseClientStatus } from "@/types/supabase";
import type { Session, User } from "@supabase/supabase-js";

type SupabaseClient = ReturnType<typeof createSupabaseBrowserClient>;

type SupabaseContextValue = {
  client: SupabaseClient | null;
  status: SupabaseClientStatus;
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  isLoading: boolean;
};

const SupabaseContext = createContext<SupabaseContextValue | null>(null);

type SupabaseProviderProps = {
  children: ReactNode;
};

export function SupabaseProvider({ children }: SupabaseProviderProps) {
  const client = useMemo<SupabaseClient | null>(
    () => createSupabaseBrowserClient(),
    [],
  );
  const queryClient = useQueryClient();
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [isSessionLoading, setIsSessionLoading] = useState(true);

  // Mesma chave usada pelas telas de perfil: salvar lá atualiza aqui também.
  const userId = user?.id;
  const profileQuery = useQuery({
    queryKey: ["profile", userId],
    queryFn: () => ensureProfile(client!, userId!),
    enabled: Boolean(client && userId),
    staleTime: 1000 * 60,
  });
  const profile = profileQuery.data ?? null;
  const isLoading = isSessionLoading || profileQuery.isLoading;

  useEffect(() => {
    if (!client) return;

    const supabase = client;

    let isMounted = true;

    function loadSession(nextSession: Session | null) {
      if (!isMounted) return;
      setSession(nextSession);
      const nextUser = nextSession?.user ?? null;
      setUser(nextUser);

      if (!nextUser) {
        queryClient.clear();
      }
    }

    supabase.auth.getSession().then(({ data }) => {
      loadSession(data.session ?? null);
      if (isMounted) setIsSessionLoading(false);
    });

    const { data: authListener } = supabase.auth.onAuthStateChange(
      (_event, nextSession) => loadSession(nextSession),
    );

    return () => {
      isMounted = false;
      authListener.subscription?.unsubscribe();
    };
  }, [client, queryClient]);

  const value = useMemo<SupabaseContextValue>(() => {
    return {
      client,
      status: client ? "ready" : "not-configured",
      session,
      user,
      profile,
      isLoading,
    };
  }, [client, session, user, profile, isLoading]);

  return (
    <SupabaseContext.Provider value={value}>
      {children}
    </SupabaseContext.Provider>
  );
}

export function useSupabase() {
  const context = useContext(SupabaseContext);

  if (!context) {
    throw new Error("useSupabase must be used within SupabaseProvider.");
  }

  return context;
}
