"use client";

import { useState } from "react";
import { 
  Dialog, 
  DialogContent, 
  DialogHeader, 
  DialogTitle, 
  DialogDescription,
  DialogFooter
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Loader2, CheckCircle2, XCircle, Clock } from "lucide-react";
import { EventStatus } from "@/types/event.types"; 

interface UpdateEventStatusModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (status: EventStatus) => Promise<void>;
  currentStatus: EventStatus;
  isPending: boolean;
}

export function UpdateEventStatusModal({
  isOpen,
  onClose,
  onSubmit,
  currentStatus,
  isPending
}: UpdateEventStatusModalProps) {
  const [status, setStatus] = useState<EventStatus>(currentStatus);

  // Reset the selection to the current status whenever the dialog opens (or the
  // status changes while open). Adjusting state during render avoids an effect.
  const [synced, setSynced] = useState({ isOpen, currentStatus });
  if (synced.isOpen !== isOpen || synced.currentStatus !== currentStatus) {
    setSynced({ isOpen, currentStatus });
    if (isOpen) setStatus(currentStatus);
  }

  const handleUpdate = async () => {
    await onSubmit(status);
    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && !isPending && onClose()}>
      <DialogContent className="sm:max-w-[400px] rounded-xl border-secondary/10 bg-white p-6">
        <DialogHeader className="space-y-1.5">
          <DialogTitle className="text-xl font-semibold text-slate-900">
            Update Event Status
          </DialogTitle>
          <DialogDescription className="text-sm text-slate-500">
            Change the current approval status for this event.
          </DialogDescription>
        </DialogHeader>

        <div className="py-6 space-y-2">
          <Label htmlFor="event-status-select" className="text-sm font-medium text-slate-700">
            Status
          </Label>
          <Select 
            value={status} 
            onValueChange={(value) => setStatus(value as EventStatus)}
          >
            <SelectTrigger id="event-status-select" className="h-11 rounded-md border-slate-200 bg-white focus:ring-primary/20">
              <SelectValue placeholder="Select status" />
            </SelectTrigger>
            <SelectContent className="rounded-md border-slate-200">
              <SelectItem value="APPROVED" className="cursor-pointer">
                <div className="flex items-center gap-2 text-sm text-emerald-700">
                  <CheckCircle2 size={16} aria-hidden="true" /> Approved
                </div>
              </SelectItem>
              <SelectItem value="PENDING" className="cursor-pointer">
                <div className="flex items-center gap-2 text-sm text-amber-700">
                  <Clock size={16} aria-hidden="true" /> Pending
                </div>
              </SelectItem>
              <SelectItem value="REJECTED" className="cursor-pointer">
                <div className="flex items-center gap-2 text-sm text-rose-700">
                  <XCircle size={16} aria-hidden="true" /> Rejected
                </div>
              </SelectItem>
            </SelectContent>
          </Select>
        </div>

        <DialogFooter className="flex flex-row justify-end gap-3">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium rounded-md"
          >
            Cancel
          </Button>
          <Button
            onClick={handleUpdate}
            disabled={isPending || status === currentStatus}
            className="px-4 py-2 text-sm font-medium rounded-md"
          >
            {isPending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Saving…
              </>
            ) : (
              "Save Changes"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}