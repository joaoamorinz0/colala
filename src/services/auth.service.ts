import type { createSupabaseBrowserClient } from "@/lib/supabase";

type SupabaseBrowserClient = NonNullable<
  ReturnType<typeof createSupabaseBrowserClient>
>;

export const PASSWORD_MIN = 8;

/**
 * Erro do Supabase Auth em pt-BR, com o código original em `cause`. Mensagem
 * desconhecida vira um texto genérico para não expor detalhe interno.
 */
function authError(error: { message: string; code?: string }): Error {
  const normalized = error.message.toLowerCase();
  let message = "Algo não saiu como esperado. Tente de novo em instantes.";

  if (normalized.includes("invalid login credentials")) {
    message = "Não conseguimos entrar. Confira seus dados e tente novamente.";
  } else if (normalized.includes("email not confirmed")) {
    message =
      "Falta confirmar seu e-mail. O link está na sua caixa de entrada.";
  } else if (
    normalized.includes("rate limit") ||
    normalized.includes("for security purposes")
  ) {
    message = "Foram muitas tentativas. Espere um pouco e tente de novo.";
  } else if (normalized.includes("should be different")) {
    message = "Essa já é a sua senha atual. Escolha uma diferente.";
  } else if (error.code === "weak_password") {
    message = "Essa senha é fácil de adivinhar. Tente uma mais longa.";
  } else if (
    normalized.includes("unable to validate email") ||
    error.code === "email_address_invalid"
  ) {
    message = "Esse e-mail não parece certo. Dá uma conferida.";
  } else if (
    normalized.includes("fetch") ||
    normalized.includes("network") ||
    normalized.includes("load failed")
  ) {
    message = "Sem conexão por aqui. Confira sua internet e tente de novo.";
  }

  return new Error(message, { cause: error.code });
}

export type SignUpResult = {
  /** true quando o Supabase exige confirmação de e-mail (nenhuma sessão criada). */
  sessionNeeded: boolean;
};

export async function signInWithEmail(
  client: SupabaseBrowserClient,
  email: string,
  password: string,
) {
  const { data, error } = await client.auth.signInWithPassword({
    email,
    password,
  });

  if (error) {
    throw authError(error);
  }

  return data;
}

/**
 * Inicia o login com Google via OAuth.
 *
 * A URL de redirect é montada aqui, de forma centralizada, usando
 * `window.location.origin` para garantir um endereço absoluto e correto
 * (ex.: https://usecolala.com.br/auth/callback?next=...). Isso evita que
 * seja passada uma URL relativa ou que o domínio do Supabase se misture
 * com o do site sem o protocolo https://.
 */
export async function signInWithGoogle(
  client: SupabaseBrowserClient,
  nextPath = "/discover",
) {
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const redirectTo = `${origin}/auth/callback?next=${encodeURIComponent(nextPath)}`;

  const { error } = await client.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo,
      scopes: "email profile openid",
    },
  });

  if (error) {
    throw authError(error);
  }
}

/**
 * Cria a conta por e-mail/senha.
 *
 * E-mail já cadastrado segue o mesmo caminho de um novo (o Supabase responde
 * ora com sucesso, ora com user_already_exists): dizer que a conta existe
 * permitiria descobrir quem usa o Colalá. A tela de verificação orienta os dois.
 */
export async function signUpWithEmail(
  client: SupabaseBrowserClient,
  email: string,
  password: string,
  redirectTo: string,
): Promise<SignUpResult> {
  const { data, error } = await client.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: redirectTo,
    },
  });

  if (error?.code === "user_already_exists") return { sessionNeeded: true };
  if (error) {
    throw authError(error);
  }

  return {
    sessionNeeded: data.session === null,
  };
}

/** Reenvia o e-mail de confirmação de cadastro. */
export async function resendEmailConfirmation(
  client: SupabaseBrowserClient,
  email: string,
  redirectTo: string,
) {
  const { error } = await client.auth.resend({
    type: "signup",
    email,
    options: { emailRedirectTo: redirectTo },
  });

  if (error) {
    throw authError(error);
  }
}

/** Envia o e-mail de recuperação de senha. */
export async function resetPasswordForEmail(
  client: SupabaseBrowserClient,
  email: string,
  redirectTo: string,
) {
  const { error } = await client.auth.resetPasswordForEmail(email, {
    redirectTo,
  });

  if (error) {
    throw authError(error);
  }
}

/** Define uma nova senha para o usuário da sessão atual. */
export async function updateUserPassword(
  client: SupabaseBrowserClient,
  newPassword: string,
) {
  const { error } = await client.auth.updateUser({ password: newPassword });

  if (error) {
    throw authError(error);
  }
}

/**
 * Exclui a conta do usuário autenticado e encerra a sessão. As fotos saem pela
 * Storage API (o banco recusa DELETE direto em storage.objects); o restante, na
 * função `public.delete_account`.
 */
export async function deleteAccount(
  client: SupabaseBrowserClient,
  userId: string,
) {
  const avatars = client.storage.from("avatars");

  for (;;) {
    const { data: files, error: listError } = await avatars.list(userId);
    if (listError) throw listError;
    if (!files.length) break;

    const { data: removed, error: removeError } = await avatars.remove(
      files.map((file) => `${userId}/${file.name}`),
    );
    if (removeError) throw removeError;
    // Sem isto, uma remoção recusada em silêncio repetiria para sempre.
    if (!removed.length)
      throw new Error("Não foi possível remover suas fotos.");
  }

  const { error } = await client.rpc("delete_account");

  if (error) {
    throw authError(error);
  }

  // A conta já não existe: só limpa a sessão deste aparelho.
  await client.auth.signOut({ scope: "local" });
}

export async function signOut(client: SupabaseBrowserClient) {
  const { error } = await client.auth.signOut();
  if (error) {
    throw authError(error);
  }
}
