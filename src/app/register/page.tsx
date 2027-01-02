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
import { useRedirectAfterAuth } from "@/hooks/use-redirect-after-auth";
import { safeRedirectPath } from "@/lib/auth-redirect";
import { useSupabase } from "@/providers";
import { PASSWORD_MIN, signUpWithEmail } from "@/services/auth.service";

function RegisterForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { client } = useSupabase();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const redirectTo = safeRedirectPath(searchParams.get("redirectTo"));
  useRedirectAfterAuth(redirectTo);

  const passwordOk = password.length >= PASSWORD_MIN;
  const emailOk = /^\S+@\S+\.\S+$/.test(email.trim());
  const errors = {
    email: emailOk ? null : "Opa, dá uma conferida nesse e-mail.",
    password: passwordOk
      ? null
      : `Sua senha precisa de pelo menos ${PASSWORD_MIN} caracteres.`,
    confirmation:
      confirmation === password ? null : "As duas senhas precisam ser iguais.",
    terms: acceptedTerms
      ? null
      : "Para criar a conta, é preciso concordar com os Termos de Uso.",
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!client || pending) return;
    setSubmitted(true);
    setError(null);
    if (Object.values(errors).some(Boolean)) return;

    setPending(true);
    try {
      const { sessionNeeded } = await signUpWithEmail(
        client,
        email.trim(),
        password,
        `${window.location.origin}/auth/callback?next=${encodeURIComponent(redirectTo)}`,
      );

      // Sem confirmação de e-mail a sessão já existe e useRedirectAfterAuth
      // leva ao onboarding.
      if (sessionNeeded) {
        router.replace(
          `/verify-email?email=${encodeURIComponent(email.trim())}&redirectTo=${encodeURIComponent(redirectTo)}`,
        );
      }
    } catch (err) {
      setError((err as Error).message);
      setPending(false);
    }
  };

  return (
    <WelcomeShell
      title="Vem descobrir a cidade com a gente."
      subtitle="Primeiro, sua conta. Depois, um perfil com a sua cara."
    >
      <GoogleButton redirectTo={redirectTo} onError={setError} />
      <p className="text-muted-foreground mt-3 text-sm leading-relaxed">
        Ao continuar com Google, você concorda com os{" "}
        <Link href="/terms" target="_blank" className="underline">
          Termos de Uso
        </Link>{" "}
        e com a{" "}
        <Link href="/privacy" target="_blank" className="underline">
          Política de Privacidade
        </Link>
        .
      </p>

      <FormDivider>ou crie com seu e-mail</FormDivider>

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
          error={submitted ? errors.email : null}
          hint="Só você vê. Ele nunca aparece no seu perfil."
        />
        <PasswordField
          label="Crie uma senha"
          name="new-password"
          autoComplete="new-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={submitted ? errors.password : null}
          hint={
            passwordOk
              ? "Boa! Tamanho certo."
              : `Pelo menos ${PASSWORD_MIN} caracteres${password ? `. Faltam ${PASSWORD_MIN - password.length}.` : "."}`
          }
        />
        <PasswordField
          label="Repita a senha"
          name="confirm-password"
          autoComplete="new-password"
          value={confirmation}
          onChange={(event) => setConfirmation(event.target.value)}
          error={
            submitted || confirmation.length >= password.length
              ? confirmation || submitted
                ? errors.confirmation
                : null
              : null
          }
        />

        <div>
          <label className="flex cursor-pointer items-start gap-3 py-1 text-sm leading-relaxed">
            <input
              type="checkbox"
              checked={acceptedTerms}
              onChange={(event) => setAcceptedTerms(event.target.checked)}
              aria-describedby="terms-error"
              aria-invalid={submitted && !acceptedTerms}
              className="focus-visible:outline-foreground mt-0.5 size-5 shrink-0 accent-[#222222]"
            />
            <span>
              Li e concordo com os{" "}
              <Link href="/terms" target="_blank" className={TEXT_LINK}>
                Termos de Uso
              </Link>{" "}
              e tive acesso à{" "}
              <Link href="/privacy" target="_blank" className={TEXT_LINK}>
                Política de Privacidade
              </Link>
              .
            </span>
          </label>
          <p
            id="terms-error"
            aria-live="polite"
            className="text-sm text-red-700"
          >
            {submitted ? errors.terms : null}
          </p>
        </div>

        <FormAlert>{error}</FormAlert>

        <ActionButton
          type="submit"
          pending={pending}
          pendingLabel="Criando sua conta..."
        >
          Criar minha conta
        </ActionButton>
      </form>

      <p className="mt-7">
        Já tem conta?{" "}
        <Link
          href={`/login?redirectTo=${encodeURIComponent(redirectTo)}`}
          className={TEXT_LINK}
        >
          Entre por aqui.
        </Link>
      </p>
    </WelcomeShell>
  );
}

export default function RegisterPage() {
  return (
    <Suspense fallback={null}>
      <RegisterForm />
    </Suspense>
  );
}
