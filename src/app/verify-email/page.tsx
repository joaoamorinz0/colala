"use client";

import { Suspense, useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ActionButton,
  FormAlert,
  TEXT_LINK,
} from "@/components/auth/auth-controls";
import { WelcomeShell } from "@/components/auth/welcome-shell";
import { TextField } from "@/components/ui/text-field";
import { useToast } from "@/components/ui/toast";
import { useRedirectAfterAuth } from "@/hooks/use-redirect-after-auth";
import { safeRedirectPath } from "@/lib/auth-redirect";
import { useSupabase } from "@/providers";
import { resendEmailConfirmation } from "@/services/auth.service";

function VerifyEmailContent() {
  const searchParams = useSearchParams();
  const toast = useToast();
  const { client } = useSupabase();
  const initialEmail = searchParams.get("email") ?? "";
  const redirectTo = safeRedirectPath(searchParams.get("redirectTo"));
  const [email, setEmail] = useState(initialEmail);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useRedirectAfterAuth(redirectTo);

  const handleResend = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!client || pending) return;
    setError(null);
    setPending(true);

    try {
      await resendEmailConfirmation(
        client,
        email.trim(),
        `${window.location.origin}/auth/callback?next=${encodeURIComponent(redirectTo)}`,
      );
      toast.show("Link enviado de novo.", "success");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setPending(false);
    }
  };

  return (
    <WelcomeShell
      title="Falta só confirmar seu e-mail."
      subtitle={
        <>
          Se{" "}
          <span className="text-foreground font-semibold break-words">
            {initialEmail || "seu e-mail"}
          </span>{" "}
          ainda não tem conta, o link de confirmação está a caminho. Olhe também
          o spam.
        </>
      }
    >
      <form onSubmit={handleResend} className="space-y-5">
        <TextField
          label="Não chegou? Confira o e-mail e peça outro"
          type="email"
          name="email"
          autoComplete="username"
          inputMode="email"
          autoCapitalize="none"
          spellCheck={false}
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        <FormAlert>{error}</FormAlert>
        <ActionButton
          type="submit"
          variant="outline"
          pending={pending}
          pendingLabel="Enviando..."
        >
          Enviar de novo
        </ActionButton>
      </form>

      <p className="mt-7 leading-relaxed">
        Já confirmou ou já tinha conta?{" "}
        <Link
          href={`/login?redirectTo=${encodeURIComponent(redirectTo)}`}
          className={TEXT_LINK}
        >
          Entre por aqui
        </Link>{" "}
        ou{" "}
        <Link href="/forgot-password" className={TEXT_LINK}>
          crie uma nova senha.
        </Link>
      </p>
    </WelcomeShell>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={null}>
      <VerifyEmailContent />
    </Suspense>
  );
}
