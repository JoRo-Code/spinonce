"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { isSignInWithEmailLink, sendSignInLinkToEmail, signInWithEmailLink } from "firebase/auth";
import { auth } from "@/lib/firebase";
import { useUser } from "@/lib/hooks";
import { Shell } from "./DrawView";

const KEY = "spinonce:email";

export function Login() {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get("next")?.startsWith("/") ? params.get("next")! : "/host";
  const { user, ready } = useUser();
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"form" | "sent" | "finish" | "busy">("form");
  const [error, setError] = useState<string | null>(null);

  // Coming back from the email link.
  useEffect(() => {
    if (!isSignInWithEmailLink(auth, window.location.href)) return;
    const saved = window.localStorage.getItem(KEY);
    Promise.resolve()
      .then(() => {
        // Opened on another device: ask for the address again.
        if (!saved) return setState("finish");
        setState("busy");
        return signInWithEmailLink(auth, saved, window.location.href).then(() => {
          window.localStorage.removeItem(KEY);
          router.replace(next);
        });
      })
      .catch((e) => {
        setError(e.message);
        setState("form");
      });
  }, [next, router]);

  useEffect(() => {
    if (ready && user && state === "form") router.replace(next);
  }, [ready, user, state, next, router]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setState("busy");
    try {
      if (isSignInWithEmailLink(auth, window.location.href)) {
        await signInWithEmailLink(auth, email, window.location.href);
        router.replace(next);
        return;
      }
      await sendSignInLinkToEmail(auth, email, {
        url: `${window.location.origin}/login?next=${encodeURIComponent(next)}`,
        handleCodeInApp: true,
      });
      window.localStorage.setItem(KEY, email);
      setState("sent");
    } catch (err) {
      setError((err as Error).message);
      setState("form");
    }
  };

  return (
    <Shell>
      <div className="login">
        <h1>{state === "finish" ? "Confirm your email" : "Host a draw"}</h1>
        {state === "sent" ? (
          <p>
            Check <strong>{email}</strong> for a sign-in link. You can close this tab.
          </p>
        ) : (
          <form onSubmit={submit} className="stack">
            <p className="muted">
              {state === "finish"
                ? "Enter the address the link was sent to."
                : "We’ll email you a sign-in link. No password needed. Viewers never need to sign in."}
            </p>
            <input
              className="input"
              type="email"
              required
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <button className="btn btn-primary" disabled={state === "busy"}>
              {state === "finish" ? "Sign in" : state === "busy" ? "Sending…" : "Email me a link"}
            </button>
            {error && <p className="error">{error}</p>}
          </form>
        )}
      </div>
    </Shell>
  );
}
