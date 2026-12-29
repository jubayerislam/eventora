"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertTriangle, Info, Pause, Pencil, Play, Plus, ShieldCheck, Trash2, Upload, Wallet } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ErrorState, ListPageHeader, StatusPill } from "@/components/DashboardCommonFile/listUI";
import {
  createPaymentAccount,
  deletePaymentAccount,
  getPaymentAccounts,
  updatePaymentAccount,
} from "@/components/services/payment.service";
import {
  ACCOUNT_TYPE_LABEL,
  METHOD_LABEL,
  type IPaymentAccount,
  type PaymentAccountType,
  type QrMethod,
} from "@/types/payment.types";
import { cn } from "@/lib/utils";
import { IMAGE_ACCEPT } from "@/lib/fileValidation";
import { METHOD_STYLE, MethodBadge, QrImage } from "./paymentUi";

const METHODS: QrMethod[] = ["BKASH", "NAGAD", "ROCKET"];
const ACCOUNT_TYPES: PaymentAccountType[] = ["MERCHANT", "PERSONAL", "AGENT"];
const MAX_QR_BYTES = 1024 * 1024;
const BD_MOBILE = /^(?:\+?88)?01[3-9]\d{8,9}$/;

const errorMessage = (error: unknown) => (error instanceof Error ? error.message : "Something went wrong");
const inputClass = "h-10 rounded-xl border-slate-200";

type Mode = "owner" | "platform";

interface FormState {
  method: QrMethod;
  account_type: PaymentAccountType;
  number: string;
  holder_name: string;
  qrFile: File | null;
  qrPreview: string | null;
}

/**
 * Receiving accounts for bKash / Nagad / Rocket (A2).
 * - `owner`: the owner's own accounts; new or changed accounts wait for admin approval.
 * - `platform`: the admin's platform accounts (used in PLATFORM receiver mode; approved right away).
 */
export default function PaymentAccountsManager({ mode = "owner", embedded = false }: { mode?: Mode; embedded?: boolean }) {
  const queryClient = useQueryClient();
  const [editing, setEditing] = React.useState<{ account: IPaymentAccount | null; method: QrMethod } | null>(null);
  const queryString = mode === "platform" ? "scope=platform" : "";

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["payment-accounts", mode],
    queryFn: () => getPaymentAccounts(queryString),
  });
  const accounts = React.useMemo(() => data?.data?.data ?? [], [data]);
  const byMethod = React.useMemo(() => new Map(accounts.map((a) => [a.method, a] as const)), [accounts]);

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["payment-accounts"] });

  const toggleMutation = useMutation({
    mutationFn: (account: IPaymentAccount) => {
      const fd = new FormData();
      fd.append("is_active", String(!account.is_active));
      return updatePaymentAccount(account.id, fd);
    },
    onSuccess: (res) => {
      toast.success(res.data.is_active ? "Account is visible to customers again" : "Account paused");
      refresh();
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deletePaymentAccount(id),
    onSuccess: () => {
      toast.success("Account removed");
      refresh();
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  const approvedCount = accounts.filter((a) => a.status === "APPROVED" && a.is_active).length;

  return (
    <div className={cn("mx-auto w-full space-y-6", !embedded && "pb-10")}>
      {!embedded && (
        <ListPageHeader
          title="Payment accounts"
          description="Your bKash, Nagad and Rocket numbers and QR codes. Customers pay you directly and you verify the TrxID."
        />
      )}

      {mode === "owner" && (
        <div className="flex gap-3 rounded-2xl border border-sky-200 bg-sky-50/60 p-4 text-sm text-sky-900">
          <Info size={18} className="mt-0.5 shrink-0 text-sky-600" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-medium">How it works</p>
            <p className="text-sky-800">
              Upload the &ldquo;My QR&rdquo; image from your app with the same number and account holder name. An admin checks it
              before customers can see it, and every change to the number, type or QR is checked again. Merchant accounts are
              recommended for business payments; agent numbers only accept Cash In.
            </p>
            <p className="text-sky-800">
              {approvedCount > 0
                ? `${approvedCount} account${approvedCount === 1 ? " is" : "s are"} live at checkout.`
                : "No account is live yet, so customers can only pay by card for now."}
            </p>
          </div>
        </div>
      )}

      {isError ? (
        <div className="rounded-2xl border border-slate-200 bg-white">
          <ErrorState message="We couldn't load the payment accounts." onRetry={() => refetch()} />
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {METHODS.map((method) => {
            const account = byMethod.get(method);
            const style = METHOD_STYLE[method];
            if (isLoading) {
              return <div key={method} className="h-72 animate-pulse rounded-2xl border border-slate-200 bg-white" />;
            }
            if (!account) {
              return (
                <div
                  key={method}
                  className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center"
                >
                  <div className={cn("flex h-12 w-12 items-center justify-center rounded-full", style.soft)}>
                    <Wallet size={22} className={style.text} aria-hidden="true" />
                  </div>
                  <div>
                    <p className="font-medium text-slate-900">{METHOD_LABEL[method]}</p>
                    <p className="mt-1 text-sm text-slate-500">Not set up yet</p>
                  </div>
                  <Button variant="outline" className="h-10 gap-2 rounded-xl" onClick={() => setEditing({ account: null, method })}>
                    <Plus size={16} aria-hidden="true" /> Add {METHOD_LABEL[method]}
                  </Button>
                </div>
              );
            }
            const statusLabel =
              account.status === "PENDING" ? "Pending approval" : account.status === "REJECTED" ? "Rejected" : account.is_active ? "Live" : "Paused";
            const statusKey = account.status === "APPROVED" && !account.is_active ? "INACTIVE" : account.status;
            return (
              <article key={method} className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <header className="flex items-center justify-between gap-2 border-b border-slate-100 px-5 py-3">
                  <MethodBadge method={method} />
                  <StatusPill status={statusKey} label={statusLabel} />
                </header>
                <div className="flex flex-1 gap-4 p-5">
                  <QrImage
                    src={account.qr_image_url}
                    alt={`${METHOD_LABEL[method]} QR code`}
                    className="h-28 w-28 shrink-0 border border-slate-100 p-1"
                  />
                  <dl className="min-w-0 space-y-2 text-sm">
                    <div>
                      <dt className="text-xs text-slate-500">Number</dt>
                      <dd className="font-mono font-medium text-slate-900">{account.number}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500">Account holder</dt>
                      <dd className="truncate font-medium text-slate-900">{account.holder_name}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500">Type</dt>
                      <dd className="font-medium text-slate-900">{ACCOUNT_TYPE_LABEL[account.account_type]}</dd>
                    </div>
                  </dl>
                </div>
                {account.status === "REJECTED" && account.reject_reason && (
                  <p className="mx-5 mb-4 flex gap-2 rounded-xl bg-rose-50 p-3 text-xs text-rose-800">
                    <AlertTriangle size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
                    <span>
                      <strong>Reason:</strong> {account.reject_reason}. Edit the account to send it for review again.
                    </span>
                  </p>
                )}
                {account.status === "PENDING" && (
                  <p className="mx-5 mb-4 rounded-xl bg-amber-50 p-3 text-xs text-amber-800">
                    Waiting for an admin to check it. Customers will see it once approved.
                  </p>
                )}
                <footer className="flex flex-wrap items-center gap-2 border-t border-slate-100 px-5 py-3">
                  <Button variant="outline" size="sm" className="h-8 gap-1.5 rounded-lg" onClick={() => setEditing({ account, method })}>
                    <Pencil size={14} aria-hidden="true" /> Edit
                  </Button>
                  {account.status === "APPROVED" && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 gap-1.5 rounded-lg"
                      disabled={toggleMutation.isPending}
                      onClick={() => toggleMutation.mutate(account)}
                    >
                      {account.is_active ? <Pause size={14} aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}
                      {account.is_active ? "Pause" : "Resume"}
                    </Button>
                  )}
                  <ConfirmDialog
                    title={`Remove ${METHOD_LABEL[method]} account?`}
                    description="Customers will no longer be able to pay you with this method. Past payments are kept."
                    confirmLabel="Remove account"
                    destructive
                    pending={deleteMutation.isPending}
                    onConfirm={async () => {
                      try {
                        await deleteMutation.mutateAsync(account.id);
                        return true;
                      } catch {
                        return false;
                      }
                    }}
                    trigger={
                      <Button variant="ghost" size="sm" className="ml-auto h-8 gap-1.5 rounded-lg text-rose-700 hover:bg-rose-50 hover:text-rose-800">
                        <Trash2 size={14} aria-hidden="true" /> Remove
                      </Button>
                    }
                  />
                </footer>
              </article>
            );
          })}
        </div>
      )}

      {editing && (
        <AccountFormDialog
          mode={mode}
          method={editing.method}
          account={editing.account}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            refresh();
          }}
        />
      )}
    </div>
  );
}

function AccountFormDialog({
  mode,
  method,
  account,
  onClose,
  onSaved,
}: {
  mode: Mode;
  method: QrMethod;
  account: IPaymentAccount | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = React.useState<FormState>({
    method,
    account_type: account?.account_type ?? "MERCHANT",
    number: account?.number ?? "",
    holder_name: account?.holder_name ?? "",
    qrFile: null,
    qrPreview: account?.qr_image_url ?? null,
  });
  const [errors, setErrors] = React.useState<Record<string, string>>({});

  React.useEffect(() => {
    return () => {
      if (form.qrPreview?.startsWith("blob:")) URL.revokeObjectURL(form.qrPreview);
    };
  }, [form.qrPreview]);

  const mutation = useMutation({
    mutationFn: () => {
      const fd = new FormData();
      if (!account) fd.append("method", form.method);
      fd.append("account_type", form.account_type);
      fd.append("number", form.number.trim());
      fd.append("holder_name", form.holder_name.trim());
      if (form.qrFile) fd.append("qr_image", form.qrFile);
      return account ? updatePaymentAccount(account.id, fd) : createPaymentAccount(fd);
    },
    onSuccess: (res) => {
      toast.success(
        mode === "owner" && res.data.status === "PENDING" ? "Saved. An admin will check it shortly." : "Payment account saved",
      );
      onSaved();
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  const pickFile = (file?: File) => {
    if (!file) return;
    if (!IMAGE_ACCEPT.split(",").includes(file.type)) {
      setErrors((e) => ({ ...e, qr: "Use a JPG, PNG or WEBP image" }));
      return;
    }
    if (file.size > MAX_QR_BYTES) {
      setErrors((e) => ({ ...e, qr: "The QR image must be 1 MB or smaller" }));
      return;
    }
    setErrors((e) => ({ ...e, qr: "" }));
    setForm((f) => ({ ...f, qrFile: file, qrPreview: URL.createObjectURL(file) }));
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (!BD_MOBILE.test(form.number.replace(/[\s-]/g, ""))) next.number = "Enter a valid number, e.g. 01712345678";
    if (form.holder_name.trim().length < 2) next.holder_name = "Enter the name registered on the account";
    if (!form.qrPreview && form.account_type !== "AGENT") next.qr = "Upload the QR code from your app";
    setErrors(next);
    if (Object.values(next).some(Boolean)) return;
    mutation.mutate();
  };

  const identityChanged =
    account &&
    (account.number !== form.number.trim() ||
      account.holder_name !== form.holder_name.trim() ||
      account.account_type !== form.account_type ||
      Boolean(form.qrFile));

  return (
    <Dialog open onOpenChange={(open) => !open && !mutation.isPending && onClose()}>
      <DialogContent className="rounded-2xl border-slate-200 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg font-semibold">
            {account ? "Edit" : "Add"} {METHOD_LABEL[method]} account
          </DialogTitle>
          <DialogDescription className="text-sm">
            {mode === "owner"
              ? "Use the same details as in your app. The admin compares the holder name with the QR."
              : "Platform account used when payments go to the platform (receiver mode: Platform)."}
          </DialogDescription>
        </DialogHeader>

        <form className="space-y-4" onSubmit={submit} noValidate>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-slate-800">Account type</legend>
            <div className="grid grid-cols-3 gap-2">
              {ACCOUNT_TYPES.map((type) => (
                <label
                  key={type}
                  className={cn(
                    "flex cursor-pointer flex-col items-center rounded-xl border px-3 py-2.5 text-sm transition-colors focus-within:ring-2 focus-within:ring-primary",
                    form.account_type === type ? "border-primary bg-primary/5 font-semibold text-primary" : "border-slate-200 text-slate-700 hover:bg-slate-50",
                  )}
                >
                  <input
                    type="radio"
                    name="account_type"
                    value={type}
                    checked={form.account_type === type}
                    onChange={() => setForm((f) => ({ ...f, account_type: type }))}
                    className="sr-only"
                  />
                  {ACCOUNT_TYPE_LABEL[type]}
                  {type === "MERCHANT" && <span className="text-[10px] font-medium text-emerald-700">Recommended</span>}
                </label>
              ))}
            </div>
            {form.account_type === "AGENT" && (
              <p className="text-xs text-amber-700">Customers cannot Send Money to agent numbers; checkout will show Cash In instructions.</p>
            )}
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="acc-number">{METHOD_LABEL[method]} number</Label>
              <Input
                id="acc-number"
                inputMode="tel"
                placeholder={method === "ROCKET" ? "01XXXXXXXXXX" : "01XXXXXXXXX"}
                value={form.number}
                onChange={(e) => setForm((f) => ({ ...f, number: e.target.value }))}
                className={inputClass}
                aria-invalid={Boolean(errors.number)}
                aria-describedby={errors.number ? "acc-number-error" : undefined}
              />
              {errors.number && <p id="acc-number-error" className="text-xs text-rose-600">{errors.number}</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="acc-holder">Account holder name</Label>
              <Input
                id="acc-holder"
                value={form.holder_name}
                onChange={(e) => setForm((f) => ({ ...f, holder_name: e.target.value }))}
                className={inputClass}
                aria-invalid={Boolean(errors.holder_name)}
                aria-describedby={errors.holder_name ? "acc-holder-error" : undefined}
              />
              {errors.holder_name && <p id="acc-holder-error" className="text-xs text-rose-600">{errors.holder_name}</p>}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="acc-qr">QR code image</Label>
            <div className="flex items-center gap-4 rounded-xl border border-slate-200 p-3">
              <QrImage src={form.qrPreview} alt="QR preview" className="h-24 w-24 shrink-0 border border-slate-100 p-1" />
              <div className="space-y-2 text-xs text-slate-500">
                <p>In your app open &ldquo;My QR&rdquo; and download it. JPG, PNG or WEBP, max 1 MB.</p>
                <label
                  htmlFor="acc-qr"
                  className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-within:ring-2 focus-within:ring-primary"
                >
                  <Upload size={14} aria-hidden="true" /> {form.qrPreview ? "Replace image" : "Upload image"}
                  <input id="acc-qr" type="file" accept={IMAGE_ACCEPT} className="sr-only" onChange={(e) => pickFile(e.target.files?.[0])} />
                </label>
              </div>
            </div>
            {errors.qr && <p className="text-xs text-rose-600">{errors.qr}</p>}
          </div>

          {mode === "owner" && identityChanged && account?.status === "APPROVED" && (
            <p className="flex gap-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-800">
              <ShieldCheck size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
              Changing these details hides the account from checkout until an admin approves it again.
            </p>
          )}

          <DialogFooter className="gap-2">
            <Button type="button" variant="ghost" onClick={onClose} disabled={mutation.isPending}>
              Cancel
            </Button>
            <Button type="submit" disabled={mutation.isPending} className="rounded-xl">
              {mutation.isPending ? "Saving…" : mode === "owner" && !account ? "Submit for approval" : "Save"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
