"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  authErrorMessage,
  navigatingAway,
  PasswordRequirementsHint,
  ResetPasswordForm as SharedResetPasswordForm,
} from "@merqo/ui";
import {
  isAuthApiError,
  isAuthSessionMissingError,
} from "@supabase/supabase-js";

import { passwordChangeSchema } from "@/lib/schemas";
import { createClient } from "@/lib/supabase/client";

type SessionState = "checking" | "ready" | "expired" | "failed";

const CONNECT_ERROR_MESSAGE = "Could not connect. Try again.";

// Auth answers these when the token itself is bad. A 429 or 5xx says nothing
// about the link, so those stay retryable.
const DEAD_SESSION_STATUSES = new Set([400, 401, 403]);

function isDeadSession(error: unknown): boolean {
  if (isAuthSessionMissingError(error)) return true;
  return isAuthApiError(error) && DEAD_SESSION_STATUSES.has(error.status);
}

// Sets a new password on the recovery session /auth/callback establishes. A
// missing or rejected session means the link was used or expired, so the vendor
// is sent back to sign in instead of seeing a form whose submit would fail.
export function ResetPasswordForm() {
  const router = useRouter();
  const [supabase] = useState(() => createClient());
  const [retryKey, setRetryKey] = useState(0);
  const [state, setState] = useState<SessionState>("checking");

  useEffect(() => {
    let active = true;
    supabase.auth
      .getUser()
      .then(({ data, error: sessionError }) => {
        if (!active) return;
        if (sessionError) {
          setState(isDeadSession(sessionError) ? "expired" : "failed");
          return;
        }
        setState(data.user ? "ready" : "expired");
      })
      .catch(() => {
        if (active) setState("failed");
      });
    return () => {
      active = false;
    };
  }, [supabase, retryKey]);

  async function onSubmit(password: string) {
    const parsed = passwordChangeSchema.safeParse({
      password,
      confirm: password,
    });
    if (!parsed.success) {
      return { error: { invalid: parsed.error.issues[0]?.message } };
    }
    let updateError;
    try {
      ({ error: updateError } = await supabase.auth.updateUser({
        password: parsed.data.password,
      }));
    } catch {
      return CONNECT_ERROR_MESSAGE;
    }
    if (updateError) return { error: updateError };
    // Navigation stays outside the try so a router failure after a successful
    // update is not reported as a connection error.
    toast.success("Password updated");
    router.push("/dashboard");
    router.refresh();
    await navigatingAway();
  }

  return (
    <SharedResetPasswordForm
      state={state}
      onRetry={() => {
        setState("checking");
        setRetryKey((key) => key + 1);
      }}
      onSubmit={onSubmit}
      mapError={() => CONNECT_ERROR_MESSAGE}
      mapErrorObject={(error) => {
        const invalid = (error as { invalid?: string }).invalid;
        return invalid ?? authErrorMessage(error, "update");
      }}
      minLength={8}
      tooShortMessage="Password must be at least 8 characters"
      mismatchMessage="Passwords do not match"
      failedTitle="Could not check your reset link"
      failedBody="Check your connection and try again."
      signInHref="/login"
      LinkComponent={Link}
      passwordLabelSlot={<PasswordRequirementsHint />}
    />
  );
}
