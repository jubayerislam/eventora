"use client";

/** A4: admin manages event categories. B1: recommendation status, recompute and offline evaluation. */
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { FlaskConical, LayoutGrid, Pencil, Plus, RefreshCw, Sparkles, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  EmptyState,
  ErrorState,
  ListCard,
  ListPageHeader,
  headRowClass,
  rowClass,
  theadClass,
  thClass,
  thFirstClass,
  thLastClass,
  TableSkeletonRows,
} from "@/components/DashboardCommonFile/listUI";
import { StatTile } from "@/components/module/payment/paymentUi";
import {
  createCategory,
  deleteCategory,
  evaluateRecommendations,
  getAdminCategories,
  getRecommendationStatus,
  recomputeRecommendations,
  updateCategory,
} from "@/components/services/discovery.service";
import type { IAdminCategory, ICategoryInput, IRecommendationEvaluation } from "@/types/discovery.types";

const errorMessage = (error: unknown) => (error instanceof Error ? error.message : "Something went wrong");
const pct = (value: number) => `${(value * 100).toFixed(1)}%`;

interface Draft {
  name: string;
  name_bn: string;
  slug: string;
  icon: string;
  description: string;
  sort_order: string;
}

const emptyDraft: Draft = { name: "", name_bn: "", slug: "", icon: "", description: "", sort_order: "0" };
const toDraft = (c: IAdminCategory): Draft => ({
  name: c.name,
  name_bn: c.name_bn ?? "",
  slug: c.slug,
  icon: c.icon ?? "",
  description: c.description ?? "",
  sort_order: String(c.sort_order),
});
const toPayload = (d: Draft): ICategoryInput => ({
  name: d.name.trim(),
  name_bn: d.name_bn.trim() || null,
  // empty slug: generated from the name (new) / unchanged (edit)
  ...(d.slug.trim() ? { slug: d.slug.trim().toLowerCase() } : {}),
  icon: d.icon.trim() || null,
  description: d.description.trim() || null,
  sort_order: Number(d.sort_order) || 0,
});

function CategoryForm({
  draft,
  onChange,
  idPrefix,
}: {
  draft: Draft;
  onChange: (draft: Draft) => void;
  idPrefix: string;
}) {
  const field = (key: keyof Draft, label: string, placeholder = "", extra?: Partial<React.ComponentProps<typeof Input>>) => (
    <div className="space-y-1.5">
      <Label htmlFor={`${idPrefix}-${key}`} className="text-xs font-medium text-slate-600">
        {label}
      </Label>
      <Input
        id={`${idPrefix}-${key}`}
        value={draft[key]}
        placeholder={placeholder}
        onChange={(e) => onChange({ ...draft, [key]: e.target.value })}
        className="h-10 rounded-xl"
        {...extra}
      />
    </div>
  );
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {field("name", "Name *", "Water Sports")}
      {field("name_bn", "Bangla name", "ওয়াটার স্পোর্টস")}
      {field("slug", "Slug (URL)", "auto from name")}
      {field("icon", "Icon (lucide name)", "waves")}
      {field("sort_order", "Order", "0", { type: "number", min: 0, inputMode: "numeric" })}
      {field("description", "Short description", "Surfing, jet ski and more")}
    </div>
  );
}

function CategoriesSection() {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [editing, setEditing] = useState<IAdminCategory | null>(null);
  const [editDraft, setEditDraft] = useState<Draft>(emptyDraft);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["admin-categories"],
    queryFn: getAdminCategories,
  });
  const categories = data?.data ?? [];

  const invalidate = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["admin-categories"] }),
      queryClient.invalidateQueries({ queryKey: ["categories"] }),
    ]);

  const create = useMutation({
    mutationFn: () => createCategory(toPayload(draft)),
    onSuccess: async () => {
      toast.success("Category added");
      setDraft(emptyDraft);
      await invalidate();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const update = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: ICategoryInput }) => updateCategory(id, payload),
    onSuccess: async () => {
      toast.success("Category saved");
      setEditing(null);
      await invalidate();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const remove = useMutation({
    mutationFn: (id: string) => deleteCategory(id),
    onSuccess: async () => {
      toast.success("Category deleted");
      await invalidate();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:p-6">
        <h2 className="mb-1 text-base font-semibold text-slate-900">Add a category</h2>
        <p className="mb-4 text-sm text-slate-500">Owners pick one category per event; guests filter by it on the events page.</p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (draft.name.trim().length < 2) return toast.error("Name must be at least 2 characters");
            create.mutate();
          }}
          className="space-y-4"
        >
          <CategoryForm draft={draft} onChange={setDraft} idPrefix="new-category" />
          <Button type="submit" disabled={create.isPending} className="h-10 gap-2 rounded-xl">
            <Plus size={16} aria-hidden="true" /> {create.isPending ? "Adding…" : "Add category"}
          </Button>
        </form>
      </section>

      <ListCard>
        {isError ? (
          <ErrorState message={errorMessage(error)} onRetry={() => refetch()} />
        ) : !isLoading && categories.length === 0 ? (
          <EmptyState icon={LayoutGrid} title="No categories yet" description="Add the first one above." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className={theadClass}>
                <tr className={headRowClass}>
                  <th className={thFirstClass}>Category</th>
                  <th className={thClass}>Slug</th>
                  <th className={thClass}>Events</th>
                  <th className={thClass}>Order</th>
                  <th className={thClass}>Visible</th>
                  <th className={thLastClass}>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {isLoading ? (
                  <TableSkeletonRows columns={6} />
                ) : (
                  categories.map((c) => (
                    <tr key={c.id} className={rowClass}>
                      <td className="py-3 pl-6 pr-3">
                        <p className="font-medium text-slate-900">{c.name}</p>
                        {c.name_bn && <p className="text-xs text-slate-500">{c.name_bn}</p>}
                      </td>
                      <td className="px-3 py-3 font-mono text-xs text-slate-600">{c.slug}</td>
                      <td className="px-3 py-3 tabular-nums text-slate-700">{c.event_count}</td>
                      <td className="px-3 py-3 tabular-nums text-slate-700">{c.sort_order}</td>
                      <td className="px-3 py-3">
                        <Switch
                          checked={c.isActive}
                          aria-label={`${c.isActive ? "Hide" : "Show"} ${c.name}`}
                          disabled={update.isPending}
                          onCheckedChange={(checked) => update.mutate({ id: c.id, payload: { isActive: checked } })}
                        />
                      </td>
                      <td className="py-3 pl-3 pr-6">
                        <div className="flex justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            className="rounded-lg"
                            aria-label={`Edit ${c.name}`}
                            onClick={() => {
                              setEditing(c);
                              setEditDraft(toDraft(c));
                            }}
                          >
                            <Pencil size={14} aria-hidden="true" />
                          </Button>
                          <ConfirmDialog
                            trigger={
                              <Button variant="ghost" size="sm" className="rounded-lg text-rose-600 hover:text-rose-700" aria-label={`Delete ${c.name}`}>
                                <Trash2 size={14} aria-hidden="true" />
                              </Button>
                            }
                            title={`Delete “${c.name}”?`}
                            description={
                              c.event_count > 0
                                ? `${c.event_count} event(s) use this category, so it cannot be deleted. Hide it instead.`
                                : "This cannot be undone."
                            }
                            confirmLabel="Delete"
                            destructive
                            pending={remove.isPending}
                            onConfirm={async () => {
                              try {
                                await remove.mutateAsync(c.id);
                              } catch {
                                return false;
                              }
                            }}
                          />
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </ListCard>

      <Dialog open={Boolean(editing)} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Edit category</DialogTitle>
            <DialogDescription>Changing the slug changes shared filter links (?category=…).</DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!editing) return;
              if (editDraft.name.trim().length < 2) return toast.error("Name must be at least 2 characters");
              update.mutate({ id: editing.id, payload: toPayload(editDraft) });
            }}
            className="space-y-4"
          >
            <CategoryForm draft={editDraft} onChange={setEditDraft} idPrefix="edit-category" />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" className="rounded-xl" onClick={() => setEditing(null)}>
                Cancel
              </Button>
              <Button type="submit" className="rounded-xl" disabled={update.isPending}>
                {update.isPending ? "Saving…" : "Save"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function RecommendationsSection() {
  const queryClient = useQueryClient();
  const [evaluation, setEvaluation] = useState<IRecommendationEvaluation | null>(null);
  const status = useQuery({ queryKey: ["recommendation-status"], queryFn: getRecommendationStatus });
  const s = status.data?.data;

  const recompute = useMutation({
    mutationFn: recomputeRecommendations,
    onSuccess: async (res) => {
      const r = res.data;
      toast.success(r ? `Recomputed ${r.rows} recommendations in ${r.duration_ms} ms` : "Recomputed");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["recommendation-status"] }),
        queryClient.invalidateQueries({ queryKey: ["recommendations"] }),
      ]);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const evaluate = useMutation({
    mutationFn: () => evaluateRecommendations(5),
    onSuccess: (res) => setEvaluation(res.data ?? null),
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
      <header className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between md:px-6">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <Sparkles size={16} className="text-primary" aria-hidden="true" /> Recommendations
          </h2>
          <p className="mt-0.5 text-sm text-slate-500">
            Content-based + “guests also booked” + popularity. Rebuilt every night at 02:30; full or weather-unsafe events are pushed down live.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" className="h-10 gap-2 rounded-xl" onClick={() => evaluate.mutate()} disabled={evaluate.isPending}>
            <FlaskConical size={16} aria-hidden="true" /> {evaluate.isPending ? "Evaluating…" : "Evaluate"}
          </Button>
          <Button className="h-10 gap-2 rounded-xl" onClick={() => recompute.mutate()} disabled={recompute.isPending}>
            <RefreshCw size={16} className={recompute.isPending ? "animate-spin" : ""} aria-hidden="true" /> Recompute now
          </Button>
        </div>
      </header>
      <div className="space-y-5 p-5 md:p-6">
        {status.isError ? (
          <ErrorState message={errorMessage(status.error)} onRetry={() => status.refetch()} />
        ) : (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <StatTile label="For customers" value={s?.counts.USER ?? "…"} />
            <StatTile label="Similar events" value={s?.counts.SIMILAR ?? "…"} />
            <StatTile label="Popular" value={s?.counts.POPULAR ?? "…"} />
            <StatTile
              label="Last computed"
              value={<span className="text-sm">{s?.computed_at ? new Date(s.computed_at).toLocaleString("en-GB", { timeZone: "Asia/Dhaka" }) : "Never"}</span>}
            />
          </div>
        )}

        {evaluation && (
          <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
            <p className="mb-3 text-sm text-slate-600">
              Held out the newest 20% of bookings ({evaluation.test_bookings} of {evaluation.train_bookings + evaluation.test_bookings}) and checked{" "}
              {evaluation.users_evaluated} customer(s)&apos; top {evaluation.k}.
            </p>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <StatTile label={`Precision@${evaluation.k}`} value={pct(evaluation.precision_at_k)} tone="emerald" />
              <StatTile label={`Recall@${evaluation.k}`} value={pct(evaluation.recall_at_k)} tone="emerald" />
              <StatTile label="Popularity only · P" value={pct(evaluation.baseline_precision_at_k)} />
              <StatTile label="Popularity only · R" value={pct(evaluation.baseline_recall_at_k)} />
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

export default function AdminDiscoveryManager() {
  return (
    <div className="space-y-6 p-4 md:p-8">
      <ListPageHeader
        title="Categories & recommendations"
        description="Manage the event categories used by the search filters, and the recommendation engine."
      />
      <RecommendationsSection />
      <CategoriesSection />
    </div>
  );
}
