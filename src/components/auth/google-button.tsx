"use client";

import { useEffect, useState } from "react";
import { ActionButton } from "@/components/auth/auth-controls";
import { useSupabase } from "@/providers";
import { signInWithGoogle } from "@/services/auth.service";

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M21.35 11.1H12v2.8h5.05c-.22 1.2-1.05 2.2-2.24 2.86v2.38h3.62c2.12-1.95 3.34-4.82 3.34-8.48 0-.58-.05-1.14-.14-1.68z"
        fill="#4285F4"
      />
      <path
        d="M12 22c2.43 0 4.47-.8 5.96-2.17l-3.62-2.38c-.99.66-2.25 1.05-3.82 1.05-2.94 0-5.43-1.99-6.32-4.67H1.96v2.93C3.46 19.87 7.47 22 12 22z"
        fill="#34A853"
      />
      <path
        d="M5.68 13.83a7.2 7.2 0 0 1 0-3.66V7.24H1.96a10.99 10.99 0 0 0 0 9.52l3.72-2.93z"
        fill="#FBBC05"
      />
      <path
        d="M12 4.6c1.32 0 2.5.45 3.43 1.34l2.57-2.57C16.44 2.12 14.4 1.2 12 1.2 7.47 1.2 3.46 3.33 1.96 7.24l3.72 2.93C6.57 6.59 9.06 4.6 12 4.6z"
        fill="#EA4335"
      />
    </svg>
  );
}

type GoogleButtonProps = {
  redirectTo: string;
  onError: (message: string | null) => void;
};

export function GoogleButton({ redirectTo, onError }: GoogleButtonProps) {
  const { client } = useSupabase();
  const [pending, setPending] = useState(false);

  // Voltar do Google pelo navegador restaura a página congelada (bfcache).
  useEffect(() => {
    const reset = () => setPending(false);
    window.addEventListener("pageshow", reset);
    return () => window.removeEventListener("pageshow", reset);
  }, []);

  const handleClick = async () => {
    if (!client) return;
    onError(null);
    setPending(true);

    try {
      // Em caso de sucesso o navegador sai desta página.
      await signInWithGoogle(client, redirectTo);
    } catch (error) {
      onError((error as Error).message);
      setPending(false);
    }
  };

  return (
    <ActionButton
      type="button"
      variant="outline"
      pending={pending}
      pendingLabel="Abrindo o Google..."
      onClick={handleClick}
    >
      <GoogleIcon />
      Continuar com Google
    </ActionButton>
  );
}
