"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "@tanstack/react-form";
import { useMutation } from "@tanstack/react-query";
import { Mail } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { forgotPasswordAction } from "@/app/forgot-password/_actions";
import { getFirstError } from "@/lib/getFirstError";
import { forgotPasswordZodSchema, IForgotPasswordPayload } from "@/zod/auth.validation";
import AuthField from "./AuthField";
import AuthShell from "./AuthShell";
import { saveResetEmail } from "./resetEmailStore";

const ForgotPasswordForm = () => {
  const [serverError, setServerError] = useState<string | null>(null);
  const router = useRouter();

  const { mutateAsync, isPending } = useMutation({
    mutationFn: (payload: IForgotPasswordPayload) => forgotPasswordAction(payload),
  });

  const form = useForm({
    defaultValues: { email: "" },
    onSubmit: async ({ value }) => {
      setServerError(null);
      const toastId = toast.loading("Sending code...");

      try {
        const res = await mutateAsync(value);

        if (!res.success) {
          setServerError(res.message || "Failed to send reset code");
          toast.error(res.message || "Failed to send reset code", { id: toastId });
          return;
        }

        toast.success(res.message || "Reset code sent to your email", { id: toastId });
        saveResetEmail(value.email);
        router.push("/reset-password");
      } catch {
        setServerError("Failed to send reset code. Please try again.");
        toast.error("Failed to send reset code", { id: toastId });
      }
    },
  });

  return (
    <AuthShell
      title="Forgot password"
      subtitle="Enter your email and we'll send you a 6-digit code to reset your password."
      footer={
        <Link
          href="/login"
          className="block rounded text-center text-sm font-semibold text-neutral-300 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
        >
          Back to sign in
        </Link>
      }
    >
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          e.stopPropagation();
          form.handleSubmit();
        }}
        className="space-y-5"
      >
        <form.Field
          name="email"
          validators={{
            onChange: ({ value }) => {
              const result = forgotPasswordZodSchema.shape.email.safeParse(value);
              return result.success ? undefined : result.error.issues[0].message;
            },
          }}
        >
          {(field) => (
            <AuthField
              id="forgot-email"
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
              error={
                field.state.meta.isTouched && field.state.meta.errors.length > 0
                  ? getFirstError(field.state.meta.errors[0])
                  : undefined
              }
            />
          )}
        </form.Field>

        <form.Subscribe selector={(state) => state.canSubmit}>
          {(canSubmit) => (
            <Button
              type="submit"
              disabled={isPending || !canSubmit}
              className="h-14 w-full rounded-2xl bg-primary text-xs font-black uppercase tracking-[0.2em] text-white shadow-xl shadow-primary/20 hover:bg-primary/90 disabled:opacity-50"
            >
              {isPending ? "Sending..." : "Send code"}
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

export default ForgotPasswordForm;
