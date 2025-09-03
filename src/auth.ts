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
        
        try {
          // Import fs modules for user database access
          const fs = await import("fs/promises");
          const path = await import("path");
          
          const usersPath = path.join(process.cwd(), 'users.json');
          
          let usersDb;
          try {
            const data = await fs.readFile(usersPath, 'utf-8');
            usersDb = JSON.parse(data);
          } catch {
            // Fall back to legacy config if users.json doesn't exist
            const { readAuthConfig } = await import("@/lib/server/auth-config");
            const cfg = await readAuthConfig();
            if (
              credentials.username === cfg.username &&
              credentials.password === cfg.password
            ) {
              return { id: cfg.username, name: cfg.username };
            }
            return null;
          }
          
          // Find user in database
          const user = usersDb.users.find((u: any) => 
            u.username === credentials.username && u.password === credentials.password
          );
          
          if (user) {
            return { id: user.id, name: user.username };
          }
          
          return null;
        } catch (error) {
          console.error("Auth error:", error);
          return null;
        }
      },
    }),
  ],
};
