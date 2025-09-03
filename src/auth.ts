import type { NextAuthOptions } from "next-auth";
import Credentials from "next-auth/providers/credentials";

export const authOptions: NextAuthOptions = {
  secret: process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET || "dev-secret",
  session: { strategy: "jwt" },
  pages: { signIn: "/login" },
  providers: [
    Credentials({
      name: "Credentials",
      credentials: {
        username: { label: "Username", type: "text" },
        password: { label: "Password", type: "password" },
      },
      authorize: async (credentials) => {
        if (!credentials?.username || !credentials?.password) return null;
        // Dynamically import server-only config to avoid Edge runtime issues
        const { readAuthConfig } = await import("@/lib/server/auth-config");
        const cfg = await readAuthConfig();
        if (
          credentials.username === cfg.username &&
          credentials.password === cfg.password
        ) {
          return { id: cfg.username, name: cfg.username };
        }
        return null;
      },
    }),
  ],
};
