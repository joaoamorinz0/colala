"use client";

import { Suspense, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  ActionButton,
  FormAlert,
  FormDivider,
  TEXT_LINK,
} from "@/components/auth/auth-controls";
import { GoogleButton } from "@/components/auth/google-button";
import { WelcomeShell } from "@/components/auth/welcome-shell";
import { PasswordField, TextField } from "@/components/ui/text-field";
import { useToast } from "@/components/ui/toast";
import { useRedirectAfterAuth } from "@/hooks/use-redirect-after-auth";
import { safeRedirectPath } from "@/lib/auth-redirect";
import { useSupabase } from "@/providers";
import { signInWithEmail } from "@/services/auth.service";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const toast = useToast();
  const { client } = useSupabase();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{
    email?: string;
    password?: string;
  }>({});
  const [error, setError] = useState<string | null>(
    // O link aberto em outro navegador confirma o e-mail, mas não cria sessão.
    searchParams.get("error")
      ? "Não conseguimos entrar por esse link. Se você acabou de confirmar seu e-mail, é só entrar aqui embaixo."
      : null,
  );
  const [pending, setPending] = useState(false);

  const redirectTo = safeRedirectPath(searchParams.get("redirectTo"));
  useRedirectAfterAuth(redirectTo);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!client || pending) return;

    const trimmedEmail = email.trim();
    const nextErrors = {
      email: !trimmedEmail
        ? "Opa, faltou seu e-mail."
        : trimmedEmail.startsWith("@") || !trimmedEmail.includes("@")
          ? "Por aqui a entrada é com o e-mail da conta, não com o apelido."
          : undefined,
      password: password ? undefined : "Opa, faltou sua senha.",
    };
    setFieldErrors(nextErrors);
    setError(null);
    if (nextErrors.email || nextErrors.password) return;

    setPending(true);
    try {
      await signInWithEmail(client, trimmedEmail, password);
      // O redirecionamento acontece em useRedirectAfterAuth, com a sessão ativa.
      toast.show("Bem-vindo de volta!", "success");
    } catch (err) {
      if ((err as Error).cause === "email_not_confirmed") {
        router.push(
          `/verify-email?email=${encodeURIComponent(trimmedEmail)}&redirectTo=${encodeURIComponent(redirectTo)}`,
        );
        return;
      }
      setError((err as Error).message);
      setPending(false);
    }
  };

  return (
    <WelcomeShell
      title="Que bom te ver de novo."
      subtitle="Tem muita coisa acontecendo por aí. Vamos encontrar seu próximo rolê?"
    >
      <GoogleButton redirectTo={redirectTo} onError={setError} />

      <FormDivider>ou entre com seu e-mail</FormDivider>

      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        <TextField
          label="Qual e-mail você usa por aqui?"
          type="email"
          name="email"
          autoComplete="username"
          inputMode="email"
          autoCapitalize="none"
          spellCheck={false}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          error={fieldErrors.email}
        />
        <PasswordField
          label="Sua senha"
          name="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={fieldErrors.password}
        />
        <p className="text-sm">
          Esqueceu a senha?{" "}
          <Link href="/forgot-password" className={TEXT_LINK}>
            A gente te ajuda.
          </Link>
        </p>

        <FormAlert>{error}</FormAlert>

        <ActionButton
          type="submit"
          pending={pending}
          pendingLabel="Entrando..."
        >
          Entrar
        </ActionButton>
      </form>

      <p className="mt-7">
        Ainda não tem uma conta?{" "}
        <Link
          href={`/register?redirectTo=${encodeURIComponent(redirectTo)}`}
          className={TEXT_LINK}
        >
          Vem pro Colalá.
        </Link>
      </p>
      <p className="text-muted-foreground mt-5 text-sm leading-relaxed">
        Ao continuar, você concorda com os{" "}
        <Link href="/terms" className="underline">
          Termos de Uso
        </Link>{" "}
        e com a{" "}
        <Link href="/privacy" className="underline">
          Política de Privacidade
        </Link>
        .
      </p>
    </WelcomeShell>
  );
}

export function LoginView() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}
