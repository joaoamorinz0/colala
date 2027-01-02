export const USERNAME_MAX = 30;

/** Aceita colar "@Nome " ou digitar com maiúscula; o banco normaliza igual. */
export function normalizeUsername(value: string): string {
  return value.trim().replace(/^@/, "").toLowerCase();
}

/** Mesmo formato de public.is_username_allowed (a validação final é do banco). */
export function usernameProblem(username: string): string | null {
  if (username.length < 3) return "Use pelo menos 3 caracteres.";
  if (username.length > USERNAME_MAX)
    return `Use no máximo ${USERNAME_MAX} caracteres.`;
  if (!/^[a-z0-9._]+$/.test(username))
    return "Use só letras sem acento, números, ponto e underline.";
  if (!/^[a-z0-9_]+(\.[a-z0-9_]+)*$/.test(username))
    return "O ponto só pode ficar entre letras ou números.";
  return null;
}

/** Apelido gerado no cadastro, que a pessoa nunca escolheu. */
export function isGeneratedUsername(username: string, userId: string): boolean {
  return (
    username === `user_${userId.replaceAll("-", "").slice(0, 12)}` ||
    username.endsWith(`-${userId.slice(0, 8)}`)
  );
}
