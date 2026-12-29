"use client";

import Link from "next/link";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { IOwner } from "@/types/account.types";
import { updateOwnerApprovalStatus } from "@/components/services/owner.service";
import Image from "next/image";
import { formatDhakaDate } from "@/components/DashboardCommonFile/statusStyles";

/** Show only the last 4 digits of a bank account number. */
const maskAccount = (value?: string | null) => (value ? `•••• ${String(value).slice(-4)}` : "N/A");

type AdminOwnerDetailsProps = {
  owner: IOwner;
};

const AdminOwnerDetails = ({ owner }: AdminOwnerDetailsProps) => {
  const router = useRouter();
  const [isApproved, setIsApproved] = useState(owner.isApproved);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const { mutateAsync, isPending } = useMutation({
    mutationFn: (approve: boolean) => updateOwnerApprovalStatus(owner.id, approve),
  });

  const handleApprovalUpdate = async () => {
    const toastId = toast.loading("Updating owner approval...");
    // Toggle: approve a pending owner, or revoke an approved one.
    const approve = !isApproved;

    try {
      const response = await mutateAsync(approve);

      if (!response.success) {
        toast.error(response.message || "Failed to update approval status.", {
          id: toastId,
        });
        return;
      }

      setIsApproved(approve);
      setIsModalOpen(false);
      toast.success(
        response.message || (approve ? "Owner approved." : "Owner approval revoked."),
        { id: toastId },
      );
      router.refresh();
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : "Failed to update approval status.";
      toast.error(message, { id: toastId });
    }
  };

  return (
    <section className="space-y-6 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Owner Details</h1>
          <p className="text-sm text-muted-foreground">Owner ID: {owner?.id}</p>
        </div>
        <div className="flex items-center gap-2">
          <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
            <DialogTrigger asChild>
              <Button variant={isApproved ? "destructive" : "default"}>
                {isApproved ? "Revoke Approval" : "Approve Owner"}
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{isApproved ? "Revoke owner approval?" : "Approve this owner?"}</DialogTitle>
                <DialogDescription>
                  {isApproved
                    ? "This owner will be moved back to pending status."
                    : "This owner will be marked as approved."}
                </DialogDescription>
              </DialogHeader>

              <DialogFooter>
                <Button
                  variant="outline"
                  onClick={() => setIsModalOpen(false)}
                  disabled={isPending}
                >
                  Cancel
                </Button>
                <Button
                  variant={isApproved ? "destructive" : "default"}
                  onClick={handleApprovalUpdate}
                  disabled={isPending}
                >
                  {isPending ? "Saving..." : isApproved ? "Revoke Approval" : "Approve Owner"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
          <Button asChild variant="outline">
            <Link href="/admin-dashboard/owner">Back to Owners</Link>
          </Button>
        </div>
      </div>

      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        <div className="rounded-2xl border bg-white p-5 shadow-sm">
          <p className="text-xs text-muted-foreground">Name</p>
          <p className="font-semibold">{owner?.name}</p>
        </div>
        <div className="rounded-2xl border bg-white p-5 shadow-sm">
          <p className="text-xs text-muted-foreground">Email</p>
          <p className="font-semibold break-all">{owner?.email}</p>
        </div>
        <div className="rounded-2xl border bg-white p-5 shadow-sm">
          <p className="text-xs text-muted-foreground">Phone</p>
          <p className="font-semibold">{owner?.phone_number || "N/A"}</p>
        </div>
        <div className="rounded-2xl border bg-white p-5 shadow-sm">
          <p className="text-xs text-muted-foreground">Business Name</p>
          <p className="font-semibold">{owner?.business_name || "N/A"}</p>
        </div>
        <div className="rounded-2xl border bg-white p-5 shadow-sm">
          <p className="text-xs text-muted-foreground">Business Address</p>
          <p className="font-semibold">{owner?.business_address || "N/A"}</p>
        </div>
        <div className="rounded-2xl border bg-white p-5 shadow-sm">
          <p className="text-xs text-muted-foreground">Address</p>
          <p className="font-semibold">{owner?.address || "N/A"}</p>
        </div>
        <div className="rounded-2xl border bg-white p-5 shadow-sm">
          <p className="text-xs text-muted-foreground">Rating</p>
          <p className="font-semibold">{owner?.rating ?? 0}</p>
        </div>
        <div className="rounded-2xl border bg-white p-5 shadow-sm">
          <p className="text-xs text-muted-foreground">Total Reviews</p>
          <p className="font-semibold">{owner?.total_reviews}</p>
        </div>
        <div className="rounded-2xl border bg-white p-5 shadow-sm">
          <p className="text-xs text-muted-foreground">Approval Status</p>
          <Badge className={isApproved ? "bg-green-100 text-green-700" : "bg-yellow-100 text-yellow-700"}>
            {isApproved ? "APPROVED" : "PENDING"}
          </Badge>
        </div>
      </div>

      <div className="rounded-2xl border bg-white p-5 shadow-sm">
        <p className="text-xs text-muted-foreground">Description</p>
        <p className="mt-2 text-sm leading-relaxed">{owner?.description || "N/A"}</p>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <div className="rounded-2xl border bg-white p-5 shadow-sm">
          <p className="text-xs text-muted-foreground">Trade License</p>
          {owner?.trade_license ? (
            <a
              href={owner?.trade_license}
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-block text-sm font-semibold text-primary underline"
            >
              View Trade License
            </a>
          ) : (
            <p className="mt-2 text-sm">N/A</p>
          )}
        </div>
        <div className="rounded-2xl border bg-white p-5 shadow-sm">
          <p className="text-xs text-muted-foreground">Bank Account</p>
          <p className="mt-2 text-sm font-semibold font-mono">{maskAccount(owner?.bank_account)}</p>
        </div>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <div className="rounded-2xl border bg-white p-5 shadow-sm">
          <p className="text-xs text-muted-foreground">Created At</p>
          <p className="font-semibold">{formatDhakaDate(owner?.createdAt, { dateStyle: "medium", timeStyle: "short" })}</p>
        </div>
        <div className="rounded-2xl border bg-white p-5 shadow-sm">
          <p className="text-xs text-muted-foreground">Updated At</p>
          <p className="font-semibold">{formatDhakaDate(owner?.updatedAt, { dateStyle: "medium", timeStyle: "short" })}</p>
        </div>
      </div>

      {
        owner?.profile_picture && owner?.profile_picture?.length > 0 && <div className="rounded-2xl border bg-white p-5 shadow-sm">
          <p className="text-xs text-muted-foreground mb-2">Profile picture</p>
          <Image src={owner.profile_picture} alt={`${owner?.name ?? "Owner"} profile picture`} width={96} height={96} className="h-24 w-24 rounded-xl object-cover" />
        </div>
      }

    </section>
  );
};

export default AdminOwnerDetails;
