"use client";

import { useQuery } from "@tanstack/react-query";
import { TextField } from "@/components/ui/text-field";
import { useDebouncedValue } from "@/hooks";
import {
  normalizeUsername,
  USERNAME_MAX,
  usernameProblem,
} from "@/lib/username";
import { useSupabase } from "@/providers";
import { isUsernameAvailable } from "@/services/profile.service";

type UsernameFieldProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** Apelido já salvo: não é revalidado enquanto não mudar. */
  current?: string | null;
  /** Erro vindo do envio do formulário. */
  error?: string | null;
};

export function UsernameField({
  label,
  value,
  onChange,
  current,
  error,
}: UsernameFieldProps) {
  const { client } = useSupabase();
  const debounced = useDebouncedValue(value, 400);
  const changed = value !== "" && value !== current;
  const problem = changed ? usernameProblem(value) : null;

  const availability = useQuery({
    queryKey: ["username-available", debounced],
    queryFn: () => isUsernameAvailable(client!, debounced),
    enabled: Boolean(
      client &&
      debounced &&
      debounced !== current &&
      !usernameProblem(debounced),
    ),
    staleTime: 0,
  });

  // Enquanto a pessoa digita, a resposta ainda é do valor anterior.
  const settled = changed && !problem && debounced === value;
  const taken = settled && availability.data === false;

  let hint = "Letras, números, ponto e underline. Dá para mudar depois.";
  if (changed && !problem) {
    if (!settled || availability.isFetching) hint = "Vendo se está livre...";
    else if (availability.data)
      hint = "Esse apelido está disponível. Pode ser seu!";
    else if (availability.isError)
      hint = "Não deu para conferir agora. A gente confere ao salvar.";
  }

  return (
    <TextField
      label={label}
      prefix="@"
      name="username"
      placeholder="ex.: joao.silva"
      autoComplete="off"
      autoCapitalize="none"
      autoCorrect="off"
      spellCheck={false}
      maxLength={USERNAME_MAX + 1}
      value={value}
      onChange={(event) => onChange(normalizeUsername(event.target.value))}
      error={
        error ??
        problem ??
        (taken ? "Esse já tem dono. Vamos tentar outro?" : null)
      }
      hint={hint}
    />
  );
}
