"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import React from "react";
import { useTheme } from "next-themes";
import { useSession, signOut } from "next-auth/react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

const navItems = [
  { href: "/", label: "🎥 Upload" },
  { href: "/settings", label: "⚙️ Settings" },
  { href: "/admin/users", label: "👥 Users" },
];

export function Navbar() {
  const pathname = usePathname();
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);
  const { status } = useSession();

  function toggleTheme() {
    if (!mounted) return;
    setTheme(resolvedTheme === "dark" ? "light" : "dark");
  }
  return (
    <header className="sticky top-0 z-50">
      <div className="nb-container">
        <div
          className="nb-section mt-4 bg-[var(--nb-pink)] text-foreground overflow-hidden"
          style={{ borderWidth: 4 }}
        >
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 px-5 py-4">
            <div className="flex items-center gap-3">
              <Link href="/" className="nb-text text-xl">Hubz Upload</Link>
              <span className="nb-badge bg-secondary/70 text-foreground">Multi-host Uploader</span>
            </div>
            <nav className="flex items-center gap-2">
              {navItems.map((item) => {
                const handleSignOut = (e: React.MouseEvent) => {
                  e.preventDefault();
                  signOut({ callbackUrl: "/login" });
                };
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`nb-chip nb-hover-pop text-sm ${
                      active ? "bg-card" : "bg-[var(--nb-yellow)]"
                    }`}
                  >
                    <span className="nb-dot" />
                    {item.label}
                  </Link>
                );
              })}
              {status === "authenticated" && (
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <button className="nb-chip nb-hover-pop text-sm bg-[var(--nb-red)] text-foreground">
                      <span className="nb-dot" />
                      Sign out
                    </button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>🚪 Sign Out Confirmation</AlertDialogTitle>
                      <AlertDialogDescription>
                        Are you sure you want to sign out? You&apos;ll need to enter your credentials again to access the uploader.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancel</AlertDialogCancel>
                      <AlertDialogAction onClick={() => signOut({ callbackUrl: "/login" })}>
                        Sign Out
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              )}
              <button
                onClick={toggleTheme}
                className="nb-chip nb-hover-pop text-sm bg-[var(--nb-cyan)]"
                aria-label="Toggle dark mode"
              >
                <span className="nb-dot" />
                {mounted && resolvedTheme === "dark" ? "🌞 Light" : "🌙 Dark"}
              </button>
            </nav>
          </div>
          <div className="nb-divider mx-5 mb-4" />
        </div>
      </div>
    </header>
  );
}
