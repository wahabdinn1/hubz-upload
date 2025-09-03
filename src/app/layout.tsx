import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/theme-provider";
import { Toaster } from "sonner";
import { Navbar } from "@/components/navbar";
import { AuthProvider } from "@/components/auth-provider";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Hubz Upload",
  description: "Multi-host video uploader",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${geistSans.variable} ${geistMono.variable} antialiased nb-bg-page min-h-screen`}> 
        <AuthProvider>
          <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false}>
            <Navbar />
            <main className="nb-container nb-container-wide px-2 md:px-4 py-8 grid gap-6">{children}</main>
            <footer className="nb-container nb-container-wide px-2 md:px-4 pb-10">
              <div className="nb-section bg-[var(--nb-yellow)]/50 px-5 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <span className="nb-text">🎨 Neobrutal Hubz</span>
                <span className="text-sm">Playful multi-host uploader • {new Date().getFullYear()}</span>
              </div>
            </footer>
            <Toaster richColors position="top-right" closeButton />
          </ThemeProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
