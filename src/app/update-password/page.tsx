"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ActionButton, FormAlert } from "@/components/auth/auth-controls";
import { WelcomeShell } from "@/components/auth/welcome-shell";
import { PasswordField } from "@/components/ui/text-field";
import { useToast } from "@/components/ui/toast";
import { useSupabase } from "@/providers";
import { PASSWORD_MIN, updateUserPassword } from "@/services/auth.service";

export default function UpdatePasswordPage() {
  const router = useRouter();
  const toast = useToast();
  const { client, user, isLoading } = useSupabase();
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const passwordError =
    password.length >= PASSWORD_MIN
      ? null
      : `Sua senha precisa de pelo menos ${PASSWORD_MIN} caracteres.`;
  const confirmationError =
    confirmation === password ? null : "As duas senhas precisam ser iguais.";

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!client || pending) return;
    setSubmitted(true);
    setError(null);
    if (passwordError || confirmationError) return;

    setPending(true);
    try {
      await updateUserPassword(client, password);
      toast.show("Senha nova salva.", "success");
      router.replace("/profile");
    } catch (err) {
      setError((err as Error).message);
      setPending(false);
    }
  };

  // O link do e-mail cria a sessão no callback; sem sessão, ele expirou.
  if (!user && !isLoading) {
    return (
      <WelcomeShell
        title="Esse link não vale mais."
        subtitle="Ele pode ter expirado ou já ter sido usado. Peça um novo e abra neste mesmo navegador."
      >
        <ActionButton asChild>
          <Link href="/forgot-password">Pedir um novo link</Link>
        </ActionButton>
      </WelcomeShell>
    );
  }

  return (
    <WelcomeShell
      title="Crie uma senha nova."
      subtitle="Escolha uma que você ainda não usa em outros lugares."
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        <PasswordField
          label="Nova senha"
          autoComplete="new-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={submitted ? passwordError : null}
          hint={`Pelo menos ${PASSWORD_MIN} caracteres.`}
        />
        <PasswordField
          label="Repita a nova senha"
          autoComplete="new-password"
          value={confirmation}
          onChange={(event) => setConfirmation(event.target.value)}
          error={submitted ? confirmationError : null}
        />
        <FormAlert>{error}</FormAlert>
        <ActionButton
          type="submit"
          disabled={isLoading}
          pending={pending}
          pendingLabel="Salvando..."
        >
          Salvar nova senha
        </ActionButton>
      </form>
    </WelcomeShell>
  );
}
