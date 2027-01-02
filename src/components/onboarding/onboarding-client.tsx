"use client";

import {
  useEffect,
  useRef,
  useState,
  useTransition,
  type ChangeEvent,
} from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { User } from "@supabase/supabase-js";
import { ActionButton, FormAlert } from "@/components/auth/auth-controls";
import { WelcomeShell } from "@/components/auth/welcome-shell";
import { BioField } from "@/components/profile/bio-field";
import { InterestPicker } from "@/components/profile/interest-picker";
import { UsernameField } from "@/components/profile/username-field";
import { TextField } from "@/components/ui/text-field";
import { useToast } from "@/components/ui/toast";
import { safeRedirectPath } from "@/lib/auth-redirect";
import { cropToAspect } from "@/lib/image-compress";
import { initials } from "@/lib/initials";
import { isGeneratedUsername, usernameProblem } from "@/lib/username";
import { cn } from "@/lib/utils";
import { useSupabase } from "@/providers";
import { signOut } from "@/services/auth.service";
import { categoriesService } from "@/services/categories";
import {
  fetchProfileInterests,
  saveProfileInterests,
} from "@/services/profile-interests.service";
import {
  deleteStoredAvatar,
  profileErrorMessage,
  updateProfile,
  uploadProfileAvatar,
} from "@/services/profile.service";
import type { Profile } from "@/types/profile";

const STEPS = ["nome", "foto", "sobre", "interesses", "previa"] as const;
type Step = (typeof STEPS)[number];

const TITLES: Record<Step, { title: string; subtitle: string }> = {
  nome: {
    title: "Como podemos te chamar?",
    subtitle: "É assim que as pessoas vão te encontrar por aqui.",
  },
  foto: {
    title: "Uma foto pra dar cara ao seu perfil.",
    subtitle: "Se preferir, suas iniciais seguram bem o lugar.",
  },
  sobre: {
    title: "Conta um pouquinho sobre você.",
    subtitle: "Fica visível no seu perfil. Escreva só o que quiser mostrar.",
  },
  interesses: {
    title: "Qual é a sua praia?",
    subtitle:
      "Escolha o que faz seus olhos brilharem. Assim, fica mais fácil encontrar experiências com a sua cara.",
  },
  previa: {
    title: "Olha só, seu perfil está tomando forma!",
    subtitle: "É assim que outras pessoas vão te ver. Tudo pode mudar depois.",
  },
};

const QUIET_BUTTON =
  "focus-visible:ring-foreground inline-flex min-h-11 items-center justify-center rounded-lg px-2 text-sm font-semibold! underline underline-offset-4 focus-visible:ring-2 focus-visible:outline-none disabled:opacity-50";

function Avatar({
  url,
  name,
  className,
}: {
  url: string | null;
  name: string;
  className: string;
}) {
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt="Sua foto de perfil"
      referrerPolicy="no-referrer"
      className={cn("shrink-0 rounded-full object-cover", className)}
    />
  ) : (
    <div
      aria-hidden="true"
      className={cn(
        "bg-primary/20 flex shrink-0 items-center justify-center rounded-full font-bold",
        className,
      )}
    >
      {initials(name)}
    </div>
  );
}

export function OnboardingClient() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const searchParams = useSearchParams();
  const { user, profile, isLoading } = useSupabase();
  const next = safeRedirectPath(searchParams.get("next"));
  const done = Boolean(profile?.onboarded_at);

  useEffect(() => {
    if (isLoading) return;
    if (!user) router.replace(`/login?redirectTo=${encodeURIComponent(next)}`);
    else if (done) router.replace(next as never);
  }, [isLoading, user, done, next, router]);

  if (user && profile && !done) {
    return <OnboardingSteps key={user.id} user={user} profile={profile} />;
  }

  const failed = !isLoading && user && !profile;
  return (
    <WelcomeShell
      title={failed ? "Não conseguimos abrir seu perfil." : "Só um instante."}
      subtitle={
        failed
          ? "Confira sua conexão e tente de novo."
          : "Preparando tudo por aqui..."
      }
    >
      {failed ? (
        <ActionButton
          onClick={() =>
            queryClient.refetchQueries({ queryKey: ["profile", user.id] })
          }
        >
          Tentar de novo
        </ActionButton>
      ) : null}
    </WelcomeShell>
  );
}

function OnboardingSteps({ user, profile }: { user: User; profile: Profile }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { client } = useSupabase();
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Dados do Google são só sugestão: nada vira público sem a pessoa continuar.
  const googleName: string = user.user_metadata?.full_name ?? "";
  const googlePhoto: string | null = user.user_metadata?.avatar_url ?? null;
  const hasOwnUsername =
    Boolean(profile.username) &&
    !isGeneratedUsername(profile.username!, user.id);
  const hasIdentity = hasOwnUsername && Boolean(profile.name);

  const [name, setName] = useState(
    hasOwnUsername ? (profile.name ?? googleName) : googleName,
  );
  const [username, setUsername] = useState(
    hasOwnUsername ? profile.username! : "",
  );
  const [photo, setPhoto] = useState<{ url: string | null; file?: File }>({
    url: profile.avatar_url ?? googlePhoto,
  });
  const [bio, setBio] = useState(profile.bio ?? "");
  const [picked, setPicked] = useState<Set<string> | null>(null);
  const [errors, setErrors] = useState<{
    name?: string;
    username?: string;
    form?: string;
  }>({});
  const [pending, setPending] = useState<"next" | "finish" | null>(null);
  const [isNavigating, startNavigation] = useTransition();
  const busy = Boolean(pending) || isNavigating;

  const requested = searchParams.get("etapa") as Step;
  const step: Step =
    hasIdentity && STEPS.includes(requested) ? requested : "nome";
  const stepIndex = STEPS.indexOf(step);
  // Edição aberta pela prévia volta para ela, sem repetir as outras etapas.
  const isEditing = searchParams.has("editando");

  const categoriesQuery = useQuery({
    queryKey: ["categories"],
    queryFn: () => categoriesService.getAll(),
  });
  const interestsQuery = useQuery({
    queryKey: ["profile-interests", user.id],
    queryFn: () => fetchProfileInterests(client!, user.id),
  });
  const selected =
    picked ?? new Set(interestsQuery.data?.map((item) => item.category_id));

  const goTo = (target: Step, editing = false) => {
    setErrors({});
    const params = new URLSearchParams(searchParams);
    params.set("etapa", target);
    if (editing) params.set("editando", "1");
    else params.delete("editando");
    startNavigation(() => router.push(`/onboarding?${params}` as never));
  };

  const save = async (changes: Partial<Profile>) => {
    const updated = await updateProfile(client!, user.id, changes);
    queryClient.setQueryData(["profile", user.id], updated);
  };

  const saveStep = async () => {
    if (step === "nome") {
      await save({ name: name.trim(), username });
    } else if (step === "foto") {
      const previous = profile.avatar_url;
      const url = photo.file
        ? await uploadProfileAvatar(client!, user.id, photo.file)
        : photo.url;
      if (url !== previous) {
        await save({ avatar_url: url });
        await deleteStoredAvatar(client!, user.id, previous);
      }
      setPhoto({ url });
    } else if (step === "sobre") {
      await save({ bio: bio.trim() || null });
    } else if (step === "interesses" && picked) {
      await saveProfileInterests(client!, user.id, [...picked]);
      await queryClient.invalidateQueries({
        queryKey: ["profile-interests", user.id],
      });
    }
  };

  /** Salva a etapa e segue adiante, ou encerra o onboarding. */
  const advance = async (mode: "next" | "finish") => {
    if (busy) return;

    if (step === "nome") {
      const nextErrors = {
        name: name.trim() ? undefined : "Opa, faltou seu nome.",
        username:
          username === profile.username
            ? undefined
            : (usernameProblem(username) ?? undefined),
      };
      setErrors(nextErrors);
      if (nextErrors.name || nextErrors.username) return;
    }

    setErrors({});
    setPending(mode);
    try {
      await saveStep();
      if (mode === "finish") {
        // OnboardingClient percebe a conclusão e leva à página de origem.
        await save({ onboarded_at: new Date().toISOString() });
        toast.show(
          "Pronto! Agora o Colalá conhece um pouquinho mais de você.",
          "success",
        );
        return;
      }
      goTo(isEditing ? "previa" : STEPS[stepIndex + 1]);
    } catch (error) {
      const code = (error as { code?: string }).code;
      // 23505: outra pessoa pegou o apelido; 23514: o banco recusou o valor.
      if (step === "nome" && (code === "23505" || code === "23514"))
        setErrors({ username: profileErrorMessage(error) });
      else setErrors({ form: profileErrorMessage(error) });
    } finally {
      setPending(null);
    }
  };

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setErrors({});
    try {
      // Redesenhar a imagem também descarta os metadados, como o GPS.
      const cropped = await cropToAspect(file, 1);
      setPhoto({ url: URL.createObjectURL(cropped), file: cropped });
    } catch (error) {
      setErrors({
        form:
          error instanceof Error && error.message.includes("HEIC")
            ? error.message
            : "Não conseguimos abrir essa imagem. Tente uma foto JPG, PNG ou WebP.",
      });
    }
  };

  const toggleInterest = (id: string) => {
    const nextSelected = new Set(selected);
    if (!nextSelected.delete(id)) nextSelected.add(id);
    setPicked(nextSelected);
  };

  const handleSignOut = async () => {
    try {
      await signOut(client!);
      router.replace("/login");
    } catch (error) {
      setErrors({ form: (error as Error).message });
    }
  };

  const isEmpty =
    (step === "foto" && !photo.url) ||
    (step === "sobre" && !bio.trim()) ||
    (step === "interesses" && selected.size === 0);
  const continueLabel =
    step === "previa"
      ? "Concluir meu perfil"
      : !isEmpty
        ? isEditing
          ? "Salvar"
          : "Continuar"
        : step === "foto"
          ? "Continuar sem foto"
          : "Pular por enquanto";

  return (
    <WelcomeShell
      {...TITLES[step]}
      step={stepIndex + 1}
      totalSteps={STEPS.length}
      topBar={
        stepIndex > 0 || isEditing ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => goTo(isEditing ? "previa" : STEPS[stepIndex - 1])}
            className={QUIET_BUTTON}
          >
            Voltar
          </button>
        ) : (
          <button
            type="button"
            onClick={handleSignOut}
            className={QUIET_BUTTON}
          >
            Sair
          </button>
        )
      }
    >
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void advance(step === "previa" ? "finish" : "next");
        }}
      >
        <div key={step} className="animate-fade-in">
          {step === "nome" ? (
            <div className="space-y-5">
              <TextField
                label="Nome de exibição"
                name="name"
                placeholder="Seu nome por aqui"
                autoComplete="name"
                maxLength={50}
                value={name}
                onChange={(event) => setName(event.target.value)}
                error={errors.name}
              />
              <UsernameField
                label="Escolha um apelido para o Colalá"
                value={username}
                onChange={(value) => {
                  setUsername(value);
                  setErrors((current) => ({ ...current, username: undefined }));
                }}
                current={hasOwnUsername ? profile.username : null}
                error={errors.username}
              />
            </div>
          ) : null}

          {step === "foto" ? (
            <div className="flex flex-col items-center">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFile}
                aria-label="Escolher foto de perfil"
                className="hidden"
              />
              <Avatar
                url={photo.url}
                name={name}
                className="size-44 text-5xl"
              />
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                <ActionButton
                  type="button"
                  variant="outline"
                  className="w-auto"
                  onClick={() => fileInputRef.current?.click()}
                >
                  {photo.url ? "Trocar foto" : "Escolher uma foto"}
                </ActionButton>
                {photo.url ? (
                  <button
                    type="button"
                    onClick={() => setPhoto({ url: null })}
                    className={cn(QUIET_BUTTON, "px-4")}
                  >
                    Remover
                  </button>
                ) : null}
              </div>
              <p className="text-muted-foreground mt-4 text-center text-sm leading-relaxed">
                {photo.url && photo.url === googlePhoto
                  ? "Esta é a foto da sua conta Google. Ela só entra no perfil se você continuar com ela."
                  : "JPG, PNG ou WebP. A gente centraliza e recorta para você."}
              </p>
            </div>
          ) : null}

          {step === "sobre" ? (
            <BioField
              label="O que a gente deveria saber sobre você?"
              value={bio}
              onChange={setBio}
              current={profile.bio}
            />
          ) : null}

          {step === "interesses" ? (
            categoriesQuery.isError || interestsQuery.isError ? (
              <div className="space-y-3">
                <p>Não deu para carregar os interesses agora.</p>
                <button
                  type="button"
                  className={QUIET_BUTTON}
                  onClick={() => {
                    void categoriesQuery.refetch();
                    void interestsQuery.refetch();
                  }}
                >
                  Tentar de novo
                </button>
              </div>
            ) : (
              <>
                {categoriesQuery.isPending || interestsQuery.isPending ? (
                  <p className="text-muted-foreground">
                    Preparando tudo por aqui...
                  </p>
                ) : (
                  <InterestPicker
                    categories={categoriesQuery.data}
                    selected={selected}
                    onToggle={toggleInterest}
                  />
                )}
                <p aria-live="polite" className="mt-6 text-sm font-semibold">
                  {selected.size === 0
                    ? "Nenhum escolhido ainda"
                    : selected.size === 1
                      ? "1 escolhido"
                      : `${selected.size} escolhidos`}
                </p>
                <p className="text-muted-foreground mt-1 text-sm leading-relaxed">
                  Não precisa escolher tudo agora. Seus interesses podem mudar
                  junto com você. Eles aparecem no seu perfil.
                </p>
              </>
            )
          ) : null}

          {step === "previa" ? (
            <div className="bg-card rounded-card-lg border-foreground/15! border p-5">
              <div className="flex items-center gap-4">
                <Avatar
                  url={profile.avatar_url}
                  name={profile.name ?? ""}
                  className="size-20 text-2xl"
                />
                <div className="min-w-0">
                  <p className="text-xl leading-tight font-bold break-words">
                    {profile.name}
                  </p>
                  <p className="text-muted-foreground break-words">
                    @{profile.username}
                  </p>
                </div>
              </div>
              {profile.bio ? (
                <p className="mt-4 leading-relaxed break-words whitespace-pre-line">
                  {profile.bio}
                </p>
              ) : null}
              {interestsQuery.data?.length ? (
                <ul
                  aria-label="Interesses"
                  className="mt-4 flex flex-wrap gap-2"
                >
                  {interestsQuery.data.map(({ category_id, category }) => (
                    <li
                      key={category_id}
                      className="bg-muted rounded-full px-3 py-1.5 text-sm font-medium"
                    >
                      <span aria-hidden="true">{category?.icon} </span>
                      {category?.name}
                    </li>
                  ))}
                </ul>
              ) : null}
              <div className="border-foreground/15! mt-5 flex flex-wrap items-center gap-x-2 border-t pt-2">
                <span className="text-muted-foreground text-sm">Editar</span>
                {(
                  [
                    ["nome", "nome"],
                    ["foto", "foto"],
                    ["sobre", "bio"],
                    ["interesses", "interesses"],
                  ] as const
                ).map(([target, label]) => (
                  <button
                    key={target}
                    type="button"
                    aria-label={`Editar ${label}`}
                    onClick={() => goTo(target, true)}
                    className={QUIET_BUTTON}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </div>

        <div className="mt-7 space-y-3">
          <FormAlert>{errors.form}</FormAlert>
          <ActionButton
            type="submit"
            disabled={busy}
            pending={
              pending === "next" || (step === "previa" && Boolean(pending))
            }
            pendingLabel="Salvando..."
          >
            {continueLabel}
          </ActionButton>
          {step !== "nome" && step !== "previa" ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => advance("finish")}
              className={cn(QUIET_BUTTON, "w-full")}
            >
              {pending === "finish"
                ? "Concluindo..."
                : "Concluir agora e completar depois"}
            </button>
          ) : null}
        </div>
      </form>
    </WelcomeShell>
  );
}
