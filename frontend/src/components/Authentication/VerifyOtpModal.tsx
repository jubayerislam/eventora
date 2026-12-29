"use client";

import React, { useEffect, useState } from "react";
import { MailCheck, X } from "lucide-react";
import { REGEXP_ONLY_DIGITS } from "input-otp";
import { toast } from "sonner";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "../ui/input-otp";
import type { ICurrentUser } from "@/types/auth.types";
import { resendVerificationOtpAction, verifyAction } from "./actions";

const RESEND_COOLDOWN_SECONDS = 60;

interface VerifyOtpModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Email to verify. The password is never passed here or kept in state. */
  email: string | null;
  /** Called after a successful verification. `signedIn` = API also started a session. */
  onVerified?: (result: { signedIn: boolean; user: ICurrentUser | null }) => void;
}

const VerifyOtpModal: React.FC<VerifyOtpModalProps> = ({ isOpen, onClose, email, onVerified }) => {
  const [value, setValue] = useState("");
  const [cooldown, setCooldown] = useState(RESEND_COOLDOWN_SECONDS);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || cooldown <= 0) return;
    const interval = setInterval(() => setCooldown((prev) => Math.max(0, prev - 1)), 1000);
    return () => clearInterval(interval);
  }, [isOpen, cooldown]);

  const handleVerifyOtp = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!email) {
      setError("Email is missing. Please sign in again.");
      return;
    }
    if (value.length !== 6) {
      setError("Enter the 6-digit code from your email.");
      return;
    }

    setIsVerifying(true);
    setError(null);
    const toastId = toast.loading("Verifying code...");

    try {
      const response = await verifyAction({ email, otp: value });
      if (!response.success) {
        setError(response.message || "OTP verification failed.");
        toast.error(response.message || "OTP verification failed.", { id: toastId });
        return;
      }
      toast.success(response.message || "Email verified successfully", { id: toastId });
      const user = response.data.signedIn ? (response.data.user as ICurrentUser) : null;
      onVerified?.({ signedIn: response.data.signedIn && !!user, user });
      onClose();
    } catch {
      setError("Failed to verify the code. Please try again.");
      toast.error("Failed to verify the code.", { id: toastId });
    } finally {
      setIsVerifying(false);
    }
  };

  const handleResend = async () => {
    if (!email || cooldown > 0) return;
    setIsResending(true);
    setError(null);
    try {
      const response = await resendVerificationOtpAction(email);
      if (!response.success) {
        setError(response.message);
        toast.error(response.message);
        return;
      }
      setValue("");
      setCooldown(RESEND_COOLDOWN_SECONDS);
      toast.success(response.message);
    } finally {
      setIsResending(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className="sm:max-w-[425px]"
        // Prevent accidental dismissal by clicking the backdrop; Esc and the X still close it.
        onInteractOutside={(e) => e.preventDefault()}
      >
        <DialogClose
          className="absolute right-4 top-4 rounded-md p-1 text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          aria-label="Close"
        >
          <X size={18} aria-hidden="true" />
        </DialogClose>

        <DialogHeader className="items-center text-center">
          <div className="mb-2 flex h-14 w-14 items-center justify-center rounded-full bg-primary/10 text-primary">
            <MailCheck size={28} aria-hidden="true" />
          </div>
          <DialogTitle className="text-center text-lg font-semibold">Verify your email</DialogTitle>
          <DialogDescription className="text-center">
            Enter the 6-digit code we sent to{" "}
            <span className="font-medium text-neutral-900">{email ?? "your email"}</span>.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleVerifyOtp} className="flex flex-col items-center gap-5">
          <InputOTP
            maxLength={6}
            pattern={REGEXP_ONLY_DIGITS}
            inputMode="numeric"
            autoComplete="one-time-code"
            onChange={(otp) => {
              setValue(otp);
              setError(null);
            }}
            value={value}
            aria-label="Verification code"
            aria-invalid={error ? true : undefined}
          >
            <InputOTPGroup>
              {[0, 1, 2, 3, 4, 5].map((index) => (
                <InputOTPSlot key={index} index={index} />
              ))}
            </InputOTPGroup>
          </InputOTP>

          {error && (
            <p role="alert" className="text-center text-sm font-medium text-red-600">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={isVerifying || value.length !== 6}
            className="w-full rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-60 sm:w-[60%]"
          >
            {isVerifying ? "Verifying..." : "Verify code"}
          </button>

          <p className="text-sm text-neutral-600" aria-live="polite">
            Didn&apos;t get a code?{" "}
            {cooldown > 0 ? (
              <span className="font-medium text-neutral-500">Resend in {cooldown}s</span>
            ) : (
              <button
                type="button"
                onClick={handleResend}
                disabled={isResending}
                className="rounded font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-60"
              >
                {isResending ? "Sending..." : "Resend code"}
              </button>
            )}
          </p>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default VerifyOtpModal;
