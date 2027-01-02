"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import {
  ActionButton,
  FormAlert,
  TEXT_LINK,
} from "@/components/auth/auth-controls";
import { WelcomeShell } from "@/components/auth/welcome-shell";
import { TextField } from "@/components/ui/text-field";
import { useSupabase } from "@/providers";
import { resetPasswordForEmail } from "@/services/auth.service";

export default function ForgotPasswordPage() {
  const { client } = useSupabase();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [pending, setPending] = useState(false);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!client || pending) return;
    const valid = /^\S+@\S+\.\S+$/.test(email.trim());
    setFieldError(valid ? null : "Opa, dá uma conferida nesse e-mail.");
    setError(null);
    if (!valid) return;

    setPending(true);
    try {
      await resetPasswordForEmail(
        client,
        email.trim(),
        `${window.location.origin}/auth/callback?next=${encodeURIComponent("/update-password")}`,
      );
      setSent(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setPending(false);
    }
  };

  return (
    <WelcomeShell
      title={sent ? "Confira seu e-mail." : "Acontece. Vamos resolver."}
      subtitle={
        sent
          ? `Se existir uma conta com ${email.trim()}, o link para criar uma nova senha chega em instantes. Abra neste mesmo navegador e olhe também o spam.`
          : "Diga qual e-mail você usa por aqui e enviaremos um link para criar uma nova senha."
      }
    >
      {sent ? (
        <ActionButton
          type="button"
          variant="outline"
          onClick={() => setSent(false)}
        >
          Usar outro e-mail
        </ActionButton>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-5">
          <TextField
            label="Seu e-mail"
            type="email"
            name="email"
            autoComplete="username"
            inputMode="email"
            autoCapitalize="none"
            spellCheck={false}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            error={fieldError}
          />
          <FormAlert>{error}</FormAlert>
          <ActionButton
            type="submit"
            pending={pending}
            pendingLabel="Enviando o link..."
          >
            Enviar link
          </ActionButton>
        </form>
      )}
      <p className="mt-7">
        Lembrou?{" "}
        <Link href="/login" className={TEXT_LINK}>
          Volte para o login.
        </Link>
      </p>
    </WelcomeShell>
  );
}
