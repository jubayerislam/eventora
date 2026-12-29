"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "@tanstack/react-form";
import { useMutation } from "@tanstack/react-query";
import { KeyRound, Lock, Mail } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { resetPasswordAction } from "@/app/reset-password/_actions";
import { useLogout } from "@/hooks/useLogout";
import { getFirstError } from "@/lib/getFirstError";
import { IResetPasswordPayload, PASSWORD_MAX, resetPasswordZodSchema } from "@/zod/auth.validation";
import AuthField from "./AuthField";
import AuthShell from "./AuthShell";
import { clearResetEmail, readResetEmail } from "./resetEmailStore";

const ResetPasswordForm = () => {
  const [serverError, setServerError] = useState<string | null>(null);
  const router = useRouter();
  const { logout } = useLogout();

  const { mutateAsync, isPending } = useMutation({
    mutationFn: (payload: IResetPasswordPayload) => resetPasswordAction(payload),
  });

  const form = useForm({
    defaultValues: { email: "", otp: "", newPassword: "" },
    onSubmit: async ({ value }) => {
      setServerError(null);
      const toastId = toast.loading("Resetting password...");

      try {
        const res = await mutateAsync(value);

        if (!res.success) {
          setServerError(res.message || "Failed to reset password");
          toast.error(res.message || "Failed to reset password", { id: toastId });
          return;
        }

        toast.success(res.message || "Password reset successfully. Please sign in.", { id: toastId });
        clearResetEmail();
        form.reset();
        // Clear any session + cached user on this browser, then go to login.
        await logout({ redirectTo: "/login", silent: true });
      } catch {
        setServerError("Failed to reset password. Please try again.");
        toast.error("Failed to reset password", { id: toastId });
      }
    },
  });

  // Prefill the email saved by the forgot-password step (kept out of the URL).
  // Old links with ?email= still work, but the param is removed from the address bar.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const fromUrl = params.get("email") ?? "";
    const email = readResetEmail() || fromUrl;
    if (email) form.setFieldValue("email", email);
    if (fromUrl) router.replace("/reset-password");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fieldError = (meta: { isTouched: boolean; errors: unknown[] }) =>
    meta.isTouched && meta.errors.length > 0 ? getFirstError(meta.errors[0]) : undefined;

  return (
    <AuthShell
      title="Reset password"
      subtitle="Enter the 6-digit code from your email and choose a new password."
      footer={
        <div className="flex flex-col items-center gap-2 text-sm font-semibold text-neutral-300">
          <Link href="/forgot-password" className="rounded hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60">
            Didn&apos;t get a code? Send again
          </Link>
          <Link href="/login" className="rounded hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60">
            Back to sign in
          </Link>
        </div>
      }
    >
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          e.stopPropagation();
          form.handleSubmit();
        }}
        className="space-y-4"
      >
        <form.Field
          name="email"
          validators={{
            onChange: ({ value }) => {
              const result = resetPasswordZodSchema.shape.email.safeParse(value);
              return result.success ? undefined : result.error.issues[0].message;
            },
          }}
        >
          {(field) => (
            <AuthField
              id="reset-email"
              name={field.name}
              label="Email address"
              type="email"
              autoComplete="email"
              inputMode="email"
              placeholder="name@example.com"
              icon={Mail}
              value={field.state.value}
              onChange={field.handleChange}
              onBlur={field.handleBlur}
              error={fieldError(field.state.meta)}
            />
          )}
        </form.Field>

        <form.Field
          name="otp"
          validators={{
            onChange: ({ value }) => {
              const result = resetPasswordZodSchema.shape.otp.safeParse(value);
              return result.success ? undefined : result.error.issues[0].message;
            },
          }}
        >
          {(field) => (
            <AuthField
              id="reset-otp"
              name={field.name}
              label="Verification code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="6-digit code"
              icon={KeyRound}
              value={field.state.value}
              onChange={(v) => field.handleChange(v.replace(/\D/g, "").slice(0, 6))}
              onBlur={field.handleBlur}
              error={fieldError(field.state.meta)}
            />
          )}
        </form.Field>

        <form.Field
          name="newPassword"
          validators={{
            onChange: ({ value }) => {
              const result = resetPasswordZodSchema.shape.newPassword.safeParse(value);
              return result.success ? undefined : result.error.issues[0].message;
            },
          }}
        >
          {(field) => (
            <AuthField
              id="reset-new-password"
              name={field.name}
              label="New password"
              isPassword
              autoComplete="new-password"
              maxLength={PASSWORD_MAX}
              placeholder="••••••••"
              icon={Lock}
              value={field.state.value}
              onChange={field.handleChange}
              onBlur={field.handleBlur}
              error={fieldError(field.state.meta)}
            />
          )}
        </form.Field>

        <form.Subscribe selector={(state) => state.canSubmit}>
          {(canSubmit) => (
            <Button
              type="submit"
              disabled={isPending || !canSubmit}
              className="mt-2 h-14 w-full rounded-2xl bg-primary text-xs font-black uppercase tracking-[0.2em] text-white shadow-xl shadow-primary/20 hover:bg-primary/90 disabled:opacity-50"
            >
              {isPending ? "Resetting..." : "Reset password"}
            </Button>
          )}
        </form.Subscribe>

        {serverError && (
          <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-center text-sm font-semibold text-red-300">
            {serverError}
          </p>
        )}
      </form>
    </AuthShell>
  );
};

export default ResetPasswordForm;
