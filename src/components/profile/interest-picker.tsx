"use client";

import { Check } from "lucide-react";
import { CategoryChip } from "@/components/search/category-chip";
import type { Category } from "@/types/category";

type InterestPickerProps = {
  categories: Category[];
  selected: ReadonlySet<string>;
  onToggle: (categoryId: string) => void;
  disabled?: boolean;
};

/**
 * Interesses sobre a taxonomia de categories. As subcategorias só aparecem
 * depois que a categoria principal (ou uma delas) é escolhida.
 */
export function InterestPicker({
  categories,
  selected,
  onToggle,
  disabled,
}: InterestPickerProps) {
  const renderChip = (category: Category) => {
    const id = String(category.id);
    const active = selected.has(id);

    return (
      <CategoryChip
        key={id}
        active={active}
        aria-pressed={active}
        disabled={disabled}
        onClick={() => onToggle(id)}
        icon={
          active ? (
            <Check aria-hidden="true" className="size-4" strokeWidth={3} />
          ) : category.icon ? (
            <span aria-hidden="true">{category.icon}</span>
          ) : undefined
        }
        className="focus-visible:ring-foreground text-foreground h-11 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
      >
        {category.name}
      </CategoryChip>
    );
  };

  const groups = categories
    .filter((category) => category.parent_id === null)
    .map((main) => ({
      main,
      children: categories.filter((item) => item.parent_id === main.id),
    }));
  const openGroups = groups.filter(
    ({ main, children }) =>
      children.length > 0 &&
      [main, ...children].some((item) => selected.has(String(item.id))),
  );

  return (
    <div className="space-y-6">
      <div
        role="group"
        aria-label="Categorias"
        className="flex flex-wrap gap-2"
      >
        {groups.map(({ main }) => renderChip(main))}
      </div>
      {openGroups.map(({ main, children }) => (
        <div
          key={main.id}
          role="group"
          aria-label={`Mais sobre ${main.name}`}
          className="animate-fade-in"
        >
          <p className="mb-2 text-sm font-semibold">
            {main.name}: algo em especial?
          </p>
          <div className="flex flex-wrap gap-2">{children.map(renderChip)}</div>
        </div>
      ))}
    </div>
  );
}
