"use client";

/** A4: category + tags inputs for the owner's event form (styled for the dark side panel). */
import { useQuery } from "@tanstack/react-query";
import { LayoutGrid, Tags } from "lucide-react";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { getCategories } from "@/components/services/discovery.service";
import type { ICategory } from "@/types/discovery.types";

/** "Surf, beach , surf" → ["surf", "beach"] (the server normalises again) */
export const parseTagsInput = (text: string) =>
  Array.from(
    new Set(
      text
        .split(",")
        .map((t) => t.trim().toLowerCase())
        .filter((t) => t.length >= 2 && t.length <= 30),
    ),
  ).slice(0, 10);

export default function EventCategoryTagsFields({
  categoryId,
  onCategoryChange,
  tagsText,
  onTagsTextChange,
  disabled,
  currentCategory,
}: {
  categoryId: string;
  onCategoryChange: (id: string) => void;
  tagsText: string;
  onTagsTextChange: (text: string) => void;
  disabled?: boolean;
  /** keeps an (admin-)hidden category visible in the select while editing */
  currentCategory?: { id: string; name: string } | null;
}) {
  const { data, isLoading } = useQuery({
    queryKey: ["categories"],
    queryFn: getCategories,
    staleTime: 1000 * 60 * 10,
  });
  const categories: ICategory[] = data?.data ?? [];
  const showCurrent = currentCategory && !categories.some((c) => c.id === currentCategory.id);
  const tags = parseTagsInput(tagsText);

  return (
    <>
      <div className="space-y-2">
        <Label htmlFor="event-category" className="text-xs font-bold text-slate-300 uppercase flex items-center gap-2">
          <LayoutGrid size={12} aria-hidden="true" /> Category
        </Label>
        <select
          id="event-category"
          value={categoryId}
          disabled={disabled || isLoading}
          onChange={(e) => onCategoryChange(e.target.value)}
          className="h-11 w-full rounded-xl border border-white/10 bg-white/10 px-3 text-sm text-white outline-none focus-visible:ring-2 focus-visible:ring-white/40 [&>option]:text-slate-900"
        >
          <option value="">{isLoading ? "Loading…" : "No category"}</option>
          {showCurrent && <option value={currentCategory.id}>{currentCategory.name} (hidden)</option>}
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
              {c.name_bn ? ` · ${c.name_bn}` : ""}
            </option>
          ))}
        </select>
        <p className="text-[11px] text-white/60">Helps guests find your event with the category filter.</p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="event-tags" className="text-xs font-bold text-slate-300 uppercase flex items-center gap-2">
          <Tags size={12} aria-hidden="true" /> Tags
        </Label>
        <Input
          id="event-tags"
          value={tagsText}
          disabled={disabled}
          onChange={(e) => onTagsTextChange(e.target.value)}
          placeholder="surf, sunset, family"
          className="bg-white/10 border-white/10 text-white rounded-xl h-11"
          aria-describedby="event-tags-hint"
        />
        <p id="event-tags-hint" className="text-[11px] text-white/60">
          Comma separated, up to 10 (Bangla is fine).
        </p>
        {tags.length > 0 && (
          <ul className="flex flex-wrap gap-1.5" aria-label="Tags preview">
            {tags.map((t) => (
              <li key={t} className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold text-white">
                #{t}
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
