"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { KeyRound, Mail, Trash2, UserPlus, Users } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  EmptyState,
  ErrorState,
  InitialsAvatar,
  ListCard,
  ListPageHeader,
  StatusPill,
  TableSkeletonRows,
  headRowClass,
  rowClass,
  thClass,
  thFirstClass,
  thLastClass,
  theadClass,
} from "@/components/DashboardCommonFile/listUI";
import { CopyButton } from "@/components/module/payment/paymentUi";
import { createStaff, getStaffList, removeStaff, updateStaff } from "@/components/services/staff.service";
import type { ICreatedStaff } from "@/types/staff.types";

const errorMessage = (error: unknown) => (error instanceof Error ? error.message : "Something went wrong");

/** Owner: /owner-dashboard/staff — invite / create staff who can only check guests in (C5). */
export default function StaffManager() {
  const queryClient = useQueryClient();
  const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: ["staff"], queryFn: getStaffList });
  const staff = data?.data ?? [];
  const [created, setCreated] = React.useState<ICreatedStaff | null>(null);

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["staff"] });

  const toggle = useMutation({
    mutationFn: (args: { id: string; is_active: boolean }) => updateStaff(args.id, { is_active: args.is_active }),
    onSuccess: (res) => {
      toast.success(res.data.is_active ? "Staff account active" : "Staff account paused");
      refresh();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const remove = useMutation({
    mutationFn: (id: string) => removeStaff(id),
    onSuccess: (res) => {
      toast.success(res.message);
      refresh();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <div className="mx-auto w-full space-y-6 pb-10">
      <ListPageHeader
        title="Staff"
        total={staff.length}
        description="Guides and gate crew can check guests in and see today's guest list. They never see earnings or settings."
      />

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-5">
          <AddStaffForm
            onCreated={(s) => {
              setCreated(s);
              refresh();
            }}
          />
          {created && <CreatedNotice staff={created} onDismiss={() => setCreated(null)} />}
        </div>

        <div className="lg:col-span-7">
          <ListCard>
            {isError ? (
              <ErrorState message={errorMessage(error)} onRetry={() => refetch()} />
            ) : staff.length === 0 && !isLoading ? (
              <EmptyState icon={Users} title="No staff yet" description="Add your first staff member with the form." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-left">
                  <caption className="sr-only">Staff members</caption>
                  <thead className={theadClass}>
                    <tr className={headRowClass}>
                      <th scope="col" className={thFirstClass}>Name</th>
                      <th scope="col" className={thClass}>Status</th>
                      <th scope="col" className={thClass}>Active</th>
                      <th scope="col" className={thLastClass}><span className="sr-only">Actions</span></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {isLoading && <TableSkeletonRows columns={4} rows={3} />}
                    {staff.map((s) => (
                      <tr key={s.id} className={rowClass}>
                        <td className="py-3.5 pl-6 pr-3">
                          <div className="flex items-center gap-3">
                            <InitialsAvatar name={s.name} />
                            <div>
                              <p className="text-sm font-medium text-slate-900">{s.name}</p>
                              <p className="text-xs text-slate-500">{s.email}{s.phone_number ? ` · ${s.phone_number}` : ""}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-3.5">
                          {!s.is_active ? (
                            <StatusPill status="INACTIVE" label="Paused" />
                          ) : s.user.needPasswordChange ? (
                            <StatusPill status="PENDING" label="Invited" />
                          ) : (
                            <StatusPill status="ACTIVE" />
                          )}
                        </td>
                        <td className="px-3 py-3.5">
                          <Switch
                            checked={s.is_active}
                            aria-label={`${s.is_active ? "Pause" : "Activate"} ${s.name}`}
                            disabled={toggle.isPending && toggle.variables?.id === s.id}
                            onCheckedChange={(v) => toggle.mutate({ id: s.id, is_active: v })}
                          />
                        </td>
                        <td className="py-3.5 pl-3 pr-6 text-right">
                          <ConfirmDialog
                            trigger={
                              <Button variant="ghost" size="sm" className="h-8 gap-1 rounded-lg text-rose-600 hover:bg-rose-50 hover:text-rose-700">
                                <Trash2 size={14} aria-hidden="true" /> Remove
                              </Button>
                            }
                            title={`Remove ${s.name}?`}
                            description="They are logged out immediately and can no longer sign in. Past check-ins keep their name."
                            confirmLabel="Remove"
                            destructive
                            pending={remove.isPending}
                            onConfirm={async () => {
                              try {
                                await remove.mutateAsync(s.id);
                              } catch {
                                return false;
                              }
                            }}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </ListCard>
        </div>
      </div>
    </div>
  );
}

function AddStaffForm({ onCreated }: { onCreated: (staff: ICreatedStaff) => void }) {
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [password, setPassword] = React.useState("");
  const mutation = useMutation({
    mutationFn: () =>
      createStaff({
        name: name.trim(),
        email: email.trim(),
        ...(phone.trim() ? { phone_number: phone.trim() } : {}),
        ...(password ? { password } : {}),
      }),
    onSuccess: (res) => {
      toast.success(res.message);
      setName("");
      setEmail("");
      setPhone("");
      setPassword("");
      onCreated(res.data);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim().length < 2) return toast.error("Enter the name");
        if (!/^\S+@\S+\.\S+$/.test(email.trim())) return toast.error("Enter a valid e-mail");
        if (password && password.length < 8) return toast.error("Password needs at least 8 characters");
        mutation.mutate();
      }}
      className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:p-6"
      aria-labelledby="add-staff-heading"
    >
      <div>
        <h2 id="add-staff-heading" className="flex items-center gap-2 text-base font-semibold text-slate-900">
          <UserPlus size={18} className="text-primary" aria-hidden="true" /> Add staff
        </h2>
        <p className="mt-0.5 text-sm text-slate-500">We e-mail them a login. Leave the password empty to send a temporary one.</p>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="staff-name">Name</Label>
        <Input id="staff-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} className="h-10 rounded-xl" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="staff-email">E-mail</Label>
        <Input id="staff-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="h-10 rounded-xl" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="staff-phone">Phone (optional)</Label>
          <Input id="staff-phone" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={20} className="h-10 rounded-xl" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="staff-password">Password (optional)</Label>
          <Input id="staff-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" maxLength={64} className="h-10 rounded-xl" />
        </div>
      </div>
      <Button type="submit" disabled={mutation.isPending} className="h-10 w-full gap-2 rounded-xl">
        <Mail size={16} aria-hidden="true" /> {mutation.isPending ? "Adding…" : "Add & invite"}
      </Button>
    </form>
  );
}

function CreatedNotice({ staff, onDismiss }: { staff: ICreatedStaff; onDismiss: () => void }) {
  return (
    <div role="status" className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
      <p className="font-semibold">{staff.name} was added.</p>
      <p>{staff.invite_sent ? "We sent them an e-mail with the login details." : "The invite e-mail could not be sent. Share the login yourself."}</p>
      {staff.temporary_password && (
        <div className="flex items-center gap-2 rounded-xl bg-white p-3">
          <KeyRound size={16} className="text-emerald-700" aria-hidden="true" />
          <span className="text-slate-600">Temporary password:</span>
          <code className="font-mono font-semibold text-slate-900">{staff.temporary_password}</code>
          <CopyButton value={staff.temporary_password} label="Password" className="ml-auto" />
        </div>
      )}
      <p className="text-xs text-emerald-800">Shown only once. They must change it after the first login.</p>
      <Button type="button" variant="ghost" size="sm" onClick={onDismiss} className="rounded-lg text-emerald-800 hover:bg-emerald-100">
        Dismiss
      </Button>
    </div>
  );
}
