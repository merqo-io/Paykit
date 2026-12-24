"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
  AuthShell,
  authErrorMessage,
  FestiveLoginDecoration,
  FestiveMotif,
  InfoTooltip,
  PASSWORD_REQUIREMENTS_HINT,
  LoginForm,
  navigatingAway,
  type LoginCredentials,
  type LoginMode,
} from "@merqo/ui";
import { Button } from "@merqo/ui/primitives";

import { createClient } from "@/lib/supabase/client";
import { Wordmark } from "@/components/landing/wordmark";
import { safeNextPath } from "@/lib/return-to";

const OAUTH_ERROR_MESSAGE = "Could not sign in with Google. Try again.";
const LINK_ERROR_MESSAGE =
  "That link is invalid or has expired. Request a new one.";
const CONNECT_ERROR_MESSAGE = "Could not connect. Try again.";

// No `now`: the device clock alone decides here, so there is nothing to
// hydrate differently. Both cards take the same ones, so switching between them
// keeps the layer mounted.
const FESTIVE = {
  signature: <FestiveMotif placement="corner" />,
  decoration: <FestiveLoginDecoration />,
};

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginScreen />
    </Suspense>
  );
}

// Callbacks return final vendor copy, never a raw provider message, so the
// form's `mapError` can pass strings straight through. The shared form only
// hands `mapError` a string, which would drop the HTTP status that the
// rate-limit rule in authErrorMessage matches on.
async function guarded(
  run: () => Promise<string | void>,
): Promise<string | void> {
  try {
    return await run();
  } catch {
    return CONNECT_ERROR_MESSAGE;
  }
}

function LoginScreen() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [mode, setMode] = useState<LoginMode>(() =>
    searchParams.get("mode") === "signup" ? "signup" : "signin",
  );
  // Set once signUp() succeeds without a session (email confirmation on).
  // The shared form can only show an inline notice, so the full "check your
  // email" card stays local.
  const [checkEmail, setCheckEmail] = useState<string | null>(null);
  // The form remounts after "Back to sign in"; without this the carried-back
  // OAuth error would replay on the fresh form.
  const [showInitialError, setShowInitialError] = useState(true);
  const safeNext = safeNextPath(searchParams.get("next"));
  const nextPath = safeNext ?? "/dashboard";
  const callbackUrl = () =>
    `${window.location.origin}/auth/callback${
      safeNext ? `?next=${encodeURIComponent(safeNext)}` : ""
    }`;
  const isSignin = mode === "signin";
  const errorParam = searchParams.get("error");
  let urlError: string | undefined;
  if (errorParam === "oauth") urlError = OAUTH_ERROR_MESSAGE;
  else if (errorParam === "link") urlError = LINK_ERROR_MESSAGE;

  const signIn = ({ email, password }: LoginCredentials) =>
    guarded(async () => {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (error) return authErrorMessage(error, "signin");
      router.push(nextPath);
      router.refresh();
    });

  const signUp = ({ email, password }: LoginCredentials) =>
    guarded(async () => {
      const supabase = createClient();
      const { data: result, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: callbackUrl(),
        },
      });
      if (error) return authErrorMessage(error, "signup");
      if (!result.session) {
        setShowInitialError(false);
        setCheckEmail(email);
        return;
      }
      router.push(nextPath);
      router.refresh();
    });

  const google = () =>
    guarded(async () => {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: callbackUrl(),
          queryParams: { hl: "en" },
        },
      });
      if (error) return authErrorMessage(error, "oauth");
      // The browser is leaving for Google; keep the button disabled.
      await navigatingAway();
    });

  // The reset link must land on /auth/callback (the path the Supabase
  // redirect allowlist permits), which establishes a recovery session and
  // forwards to /reset-password, where the vendor chooses a new password.
  const forgotPassword = (email: string) =>
    guarded(async () => {
      const supabase = createClient();
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
      });
      if (error) return authErrorMessage(error, "reset");
      toast.success(`Password reset link sent to ${email}`);
    });

  if (checkEmail) {
    return (
      <AuthShell
        {...FESTIVE}
        wordmark={
          <span className="relative inline-block">
            <Wordmark className="text-2xl" />
            <FestiveMotif />
          </span>
        }
        title="Check your email"
      >
        <p className="text-sm text-muted-foreground">
          We sent a confirmation link to{" "}
          <span className="font-medium text-foreground">{checkEmail}</span>.
          Open it to activate your account, then sign in.
        </p>
        <Button
          type="button"
          variant="outline"
          className="mt-7 h-11 w-full rounded-lg"
          onClick={() => {
            setCheckEmail(null);
            setMode("signin");
          }}
        >
          Back to sign in
        </Button>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      {...FESTIVE}
      wordmark={
        <>
          <span className="relative inline-block">
            <Wordmark className="text-xl" />
            <FestiveMotif />
          </span>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage your payment setup and transactions.
          </p>
        </>
      }
      title={isSignin ? "Welcome back" : "Create your account"}
      subtitle={
        isSignin
          ? "Sign in to your PayKit dashboard."
          : "Set up a PayKit account in seconds."
      }
    >
      {!isSignin && (
        <div className="mb-4 flex items-center gap-1.5 text-sm text-muted-foreground">
          <span>Password requirements</span>
          <InfoTooltip
            content={PASSWORD_REQUIREMENTS_HINT}
            ariaLabel="Password requirements"
            trigger="tap"
          />
        </div>
      )}
      <LoginForm
        defaultMode={mode}
        onModeChange={setMode}
        onPasswordSignIn={signIn}
        onPasswordSignUp={signUp}
        onGoogleSignIn={google}
        onForgotPassword={forgotPassword}
        mapError={(raw) => raw}
        initialError={showInitialError ? urlError : undefined}
      />
    </AuthShell>
  );
}
