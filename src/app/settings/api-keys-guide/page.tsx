"use client";

import React from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

export default function ApiKeysGuidePage() {
  const { data: session, status } = useSession();
  const router = useRouter();

  React.useEffect(() => {
    if (status === "unauthenticated") {
      router.push("/login");
    }
  }, [status, router]);

  if (status === "loading") {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin w-8 h-8 border-4 border-foreground border-t-transparent rounded-full" />
      </div>
    );
  }

  if (!session) return null;

  return (
    <div className="nb-container nb-container-wide grid grid-cols-1 md:grid-cols-2 gap-6">
      {/* Header / Hero */}
      <div className="nb-section p-4 bg-[var(--nb-yellow)] md:col-span-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="nb-chip bg-[var(--nb-cyan)]">
              <span className="nb-dot" style={{ background: "var(--foreground)" }} />
              <span className="font-bold">Panduan API Keys</span>
            </div>
            <span className="nb-text text-xl">Cara mendapatkan & mengisi API key</span>
          </div>
          <Link href="/settings" className="nb-chip nb-hover-pop bg-[var(--nb-purple)] text-foreground">
            ← Kembali ke Settings
          </Link>
        </div>
        <p className="nb-text text-sm mt-2">
          Ikuti langkah berikut untuk tiap provider. Setelah mendapatkan API key, tempelkan ke field yang sesuai di halaman
          <span className="font-bold"> Settings</span>.
        </p>
      </div>

      {/* Umum */}
      <Card className="nb-card">
        <CardHeader>
          <CardTitle className="nb-text">Umum</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3">
          <Alert className="bg-[var(--nb-lime)]">
            <AlertTitle className="nb-text">Penyimpanan Aman</AlertTitle>
            <AlertDescription className="nb-text">
              API key disimpan di server (file <code>.hubz/keys.json</code>) melalui endpoint Settings dan tidak diekspos ke klien.
            </AlertDescription>
          </Alert>
          <ul className="list-disc pl-6 nb-text">
            <li>Selalu rahasiakan API key Anda.</li>
            <li>Jika terjadi error upload, pastikan API key aktif dan memiliki kuota/izin yang benar.</li>
          </ul>
        </CardContent>
      </Card>

      {/* Doodstream */}
      <Card className="nb-card">
        <CardHeader>
          <CardTitle className="nb-text">Doodstream</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3">
          <div className="grid gap-1">
            <span className="nb-text font-bold">Cara mendapatkan API key</span>
            <ol className="list-decimal pl-6 nb-text">
              <li>Login ke akun di doodstream.com.</li>
              <li>Buka Dashboard atau Profil, lalu cari menu <b>API</b>.</li>
              <li>Salin <b>API Key</b> Anda.</li>
            </ol>
          </div>
          <div className="grid gap-1">
            <span className="nb-text font-bold">Cara mengisi di Settings</span>
            <ul className="list-disc pl-6 nb-text">
              <li>Tempel ke field <b>Doodstream API Key</b>.</li>
            </ul>
          </div>
        </CardContent>
      </Card>

      {/* BigWarp */}
      <Card className="nb-card">
        <CardHeader>
          <CardTitle className="nb-text">BigWarp</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3">
          <div className="grid gap-1">
            <span className="nb-text font-bold">Cara mendapatkan API key</span>
            <ol className="list-decimal pl-6 nb-text">
              <li>Login ke akun di bigwarp.io.</li>
              <li>Buka halaman <b>Account</b> atau <b>Developer/API</b>.</li>
              <li>Generate atau salin <b>API Key</b>.</li>
            </ol>
          </div>
          <div className="grid gap-1">
            <span className="nb-text font-bold">Cara mengisi di Settings</span>
            <ul className="list-disc pl-6 nb-text">
              <li>Tempel ke field <b>Bigwarp API Key</b>.</li>
            </ul>
          </div>
        </CardContent>
      </Card>

      {/* PixelDrain */}
      <Card className="nb-card">
        <CardHeader>
          <CardTitle className="nb-text">PixelDrain</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3">
          <div className="grid gap-1">
            <span className="nb-text font-bold">Cara mendapatkan API key</span>
            <ol className="list-decimal pl-6 nb-text">
              <li>Login ke pixeldrain.com.</li>
              <li>Buka <b>Account Settings</b> lalu tab <b>API</b>.</li>
              <li>Buat/generate token lalu salin <b>API Key</b>.</li>
            </ol>
          </div>
          <div className="grid gap-1">
            <span className="nb-text font-bold">Cara mengisi di Settings</span>
            <ul className="list-disc pl-6 nb-text">
              <li>Tempel ke field <b>Pixeldrain API Key</b>.</li>
            </ul>
          </div>
        </CardContent>
      </Card>

      {/* Streamtape */}
      <Card className="nb-card">
        <CardHeader>
          <CardTitle className="nb-text">Streamtape</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3">
          <div className="grid gap-1">
            <span className="nb-text font-bold">Cara mendapatkan kredensial</span>
            <ol className="list-decimal pl-6 nb-text">
              <li>Login ke streamtape.com.</li>
              <li>Buka <b>Account</b> → <b>API</b> (atau <b>Developer</b>).</li>
              <li>Catat <b>Login</b> (user/token) dan <b>API Key</b>.</li>
            </ol>
          </div>
          <div className="grid gap-1">
            <span className="nb-text font-bold">Cara mengisi di Settings</span>
            <ul className="list-disc pl-6 nb-text">
              <li>Isi <b>Streamtape Login</b> dan <b>Streamtape API Key</b> sesuai data akun Anda.</li>
            </ul>
          </div>
        </CardContent>
      </Card>

      {/* Krakenfiles */}
      <Card className="nb-card">
        <CardHeader>
          <CardTitle className="nb-text">Krakenfiles</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3">
          <div className="grid gap-1">
            <span className="nb-text font-bold">Cara mendapatkan API key</span>
            <ol className="list-decimal pl-6 nb-text">
              <li>Login ke krakenfiles.com.</li>
              <li>Buka menu <b>API</b> pada dashboard akun.</li>
              <li>Generate/salin <b>API Key</b>.</li>
            </ol>
          </div>
          <div className="grid gap-1">
            <span className="nb-text font-bold">Cara mengisi di Settings</span>
            <ul className="list-disc pl-6 nb-text">
              <li>Tempel ke field <b>Krakenfiles API Key</b>.</li>
            </ul>
          </div>
        </CardContent>
      </Card>

      {/* Footer navigation */}
      <div className="flex justify-end md:col-span-2">
        <Link href="/settings" className="nb-btn nb-hover-pop bg-[var(--nb-purple)] text-foreground">
          Selesai • Kembali ke Settings
        </Link>
      </div>
    </div>
  );
}
