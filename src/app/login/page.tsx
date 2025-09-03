"use client";

import React, { Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { signIn, useSession } from "next-auth/react";
import { toast } from "sonner";
import { Label } from "@/components/ui/label";

function LoginForm() {
  const { status } = useSession();
  const router = useRouter();
  const search = useSearchParams();
  const callbackUrl = search.get("callbackUrl") || "/";

  const [tab, setTab] = React.useState<"login" | "info">("login");
  const [username, setUsername] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [loading, setLoading] = React.useState(false);

  React.useEffect(() => {
    if (status === "authenticated") {
      router.replace(callbackUrl);
    }
  }, [status, callbackUrl, router]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!username || !password) {
      toast.warning("Please enter username and password");
      return;
    }
    setLoading(true);
    const res = await signIn("credentials", {
      username,
      password,
      redirect: false,
      callbackUrl,
    });
    setLoading(false);
    if (res?.ok) {
      toast.success("Signed in");
      router.push(callbackUrl);
    } else {
      toast.error("Invalid credentials");
    }
  }

  return (
    <div className="nb-container nb-container-wide max-w-xl mx-auto w-full">
      <div className="nb-section bg-[var(--nb-yellow)]/40 p-4 md:p-6">
        <div className="flex items-center gap-2 mb-4">
          <h1 className="nb-text text-2xl">🔐 Login</h1>
          <span className="ml-auto nb-badge bg-secondary/70 text-foreground">Protected</span>
        </div>

        {/* Tabs header (neobrutalism style) */}
        <div className="flex gap-2 mb-4">
          <button
            type="button"
            className={`nb-chip nb-hover-pop ${tab === "login" ? "bg-[var(--nb-cyan)]" : "bg-card"}`}
            onClick={() => setTab("login")}
          >
            <span className="nb-dot" /> Login
          </button>
          <button
            type="button"
            className={`nb-chip nb-hover-pop ${tab === "info" ? "bg-[var(--nb-cyan)]" : "bg-card"}`}
            onClick={() => setTab("info")}
          >
            <span className="nb-dot" /> Info
          </button>
        </div>

        {tab === "login" ? (
          <form onSubmit={onSubmit} className="grid gap-4">
            <div className="grid gap-2">
              <Label className="nb-text">Username</Label>
              <input
                className="nb-input"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="admin"
                autoFocus
              />
            </div>
            <div className="grid gap-2">
              <Label className="nb-text">Password</Label>
              <input
                className="nb-input"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                className="nb-btn nb-hover-pop bg-[var(--nb-purple)] text-foreground disabled:opacity-60"
                disabled={loading}
              >
                {loading ? "Signing in..." : "Sign in"}
              </button>
            </div>
          </form>
        ) : (
          <div className="grid gap-3">
            <p>
              Use the credentials configured in <code>.hubz/auth.json</code>. For local development the default is
              <span className="font-bold"> admin / admin</span>.
            </p>
            <p>
              After a successful login you will be redirected to <code>{callbackUrl}</code>.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={
      <div className="nb-container nb-container-wide max-w-xl mx-auto w-full">
        <div className="nb-section bg-[var(--nb-yellow)]/40 p-4 md:p-6">
          <div className="animate-spin w-8 h-8 border-4 border-foreground border-t-transparent rounded-full mx-auto" />
        </div>
      </div>
    }>
      <LoginForm />
    </Suspense>
  );
}
