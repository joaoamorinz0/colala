import {
  Hammer,
  Music,
  Palette,
  Sparkles,
  Store,
  UtensilsCrossed,
  type LucideIcon,
} from "lucide-react";

// categories.icon é emoji; o app usa ícones de traço (lucide), mapeados por nome.
const ICONS: Record<string, LucideIcon> = {
  arte: Palette,
  musica: Music,
  oficinas: Hammer,
  feiras: Store,
  gastronomico: UtensilsCrossed,
};

const norm = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();

export function CategoryIcon({
  name,
  className,
}: {
  name?: string | null;
  className?: string;
}) {
  const Icon = (name && ICONS[norm(name)]) || Sparkles;
  return <Icon aria-hidden className={className} />;
}
