"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { LogOutIcon, TicketIcon } from "lucide-react";
import { T } from "@/lib/i18n";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { getMe, googleEnabled, logout, type Me } from "@/lib/api";

const LOGIN_MESSAGES: Record<string, string> = {
  failed: "Google login didn't work. Please try again.",
  denied: "Login was cancelled. You can try again whenever you like.",
};

function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" className="size-4" aria-hidden>
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.9 2.4 30.4 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z" />
      <path fill="#FBBC05" d="M10.5 28.7c-.5-1.5-.8-3-.8-4.7s.3-3.2.8-4.7l-7.9-6.1C.9 16.4 0 20.1 0 24s.9 7.6 2.6 10.8l7.9-6.1z" />
      <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.9 2.3-8.4 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z" />
    </svg>
  );
}

/** A normal link, not fetch: the browser has to follow the redirect to Google. `short` shows "Log in" on small screens. */
export function GoogleLoginLink({ className, short }: { className?: string; short?: boolean }) {
  return (
    <a
      href="/api/auth/google"
      className={cn(
        "inline-flex h-9 items-center justify-center gap-2 rounded-lg border bg-card px-3 text-sm font-medium shadow-xs transition-colors hover:bg-muted",
        className,
      )}
    >
      <GoogleMark />
      {short ? (
        <>
          <span className="hidden sm:inline"><T>Continue with Google</T></span>
          <span className="sm:hidden"><T>Log in</T></span>
        </>
      ) : (
        <T>Continue with Google</T>
      )}
    </a>
  );
}

/** Login button or the signed-in user, plus a message after a failed or cancelled login. Lives in the site header. */
export function AuthControls() {
  // undefined = still checking, null = logged out
  const [me, setMe] = useState<Me | null | undefined>(undefined);
  const [notice, setNotice] = useState<string | null>(null);
  const [canLogin, setCanLogin] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getMe().then((m) => !cancelled && setMe(m));
    googleEnabled().then((ok) => !cancelled && setCanLogin(ok));

    const params = new URLSearchParams(window.location.search);
    const login = params.get("login");
    if (login && LOGIN_MESSAGES[login]) {
      setNotice(LOGIN_MESSAGES[login]);
      // Remove the flag so a refresh doesn't show the message again.
      params.delete("login");
      const qs = params.toString();
      window.history.replaceState(null, "", window.location.pathname + (qs ? `?${qs}` : ""));
    }
    return () => {
      cancelled = true;
    };
  }, []);

  async function onLogout() {
    await logout().catch(() => {});
    setMe(null);
    // Pages other than home show your own data, so leave them.
    if (window.location.pathname !== "/") window.location.assign("/");
  }

  return (
    <>
      {me === undefined ? (
        <span className="skeleton h-9 w-24 rounded-lg" aria-hidden />
      ) : me ? (
        <>
          <Link href="/trips" className={buttonVariants({ variant: "ghost", className: "h-9 px-2.5" })}>
            <TicketIcon /> <span className="hidden sm:inline"><T>My trips</T></span>
            <span className="sr-only sm:hidden"><T>My trips</T></span>
          </Link>
          <span
            className="hidden size-8 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary sm:inline-flex"
            title={me.email ?? undefined}
            aria-hidden
          >
            {(me.name ?? me.email ?? "?").trim().charAt(0).toUpperCase()}
          </span>
          <Button variant="outline" className="h-9 px-2.5" onClick={onLogout}>
            <LogOutIcon /> <span className="hidden sm:inline"><T>Log out</T></span>
            <span className="sr-only sm:hidden"><T>Log out</T></span>
          </Button>
        </>
      ) : canLogin ? (
        <GoogleLoginLink short />
      ) : null}

      {notice && (
        <p
          role="status"
          className="animate-fade-up fixed inset-x-4 top-16 z-50 mx-auto flex max-w-md items-start justify-between gap-3 rounded-xl border bg-card p-3 text-sm shadow-card"
        >
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="shrink-0 text-muted-foreground hover:text-foreground" aria-label="Dismiss">
            ✕
          </button>
        </p>
      )}
    </>
  );
}
