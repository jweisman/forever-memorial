import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import Nodemailer from "next-auth/providers/nodemailer";
import { PrismaAdapter } from "@auth/prisma-adapter";
import { prisma } from "@/lib/prisma";
import type { Role } from "@/generated/prisma/enums";

// Use a unique cookie name to avoid collisions with other Next.js apps running
// on the same host (cookies are domain-scoped, not port-scoped).
export const SESSION_COOKIE_NAME = "forever.authjs.session-token";
export const SECURE_SESSION_COOKIE_NAME = `__Secure-${SESSION_COOKIE_NAME}`;

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: PrismaAdapter(prisma),
  session: { strategy: "jwt" },
  pages: {
    signIn: "/auth/signin",
  },
  cookies: {
    sessionToken: {
      name: SESSION_COOKIE_NAME,
      options: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: process.env.NODE_ENV === "production",
      },
    },
  },
  providers: [
    Google({
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
      allowDangerousEmailAccountLinking: true,
    }),
    Nodemailer({
      server: process.env.EMAIL_SERVER ?? "smtp://localhost:1025",
      from: process.env.FROM_EMAIL || "Forever <noreply@forever.local>",
    }),
  ],
  callbacks: {
    async jwt({ token, user, trigger, session }) {
      if (user) {
        token.id = user.id!;
        // Look up role from DB
        const dbUser = await prisma.user.findUnique({
          where: { id: user.id },
          select: { role: true, disabled: true },
        });
        token.role = dbUser?.role ?? "USER";
        token.disabled = dbUser?.disabled ?? false;
        token.checkedAt = Date.now();

        // Auto-promote admin by email (ADMIN_EMAIL supports comma-separated list)
        const adminEmails = (process.env.ADMIN_EMAIL ?? "")
          .split(",")
          .map((e) => e.trim())
          .filter(Boolean);
        if (adminEmails.includes(user.email!)) {
          token.role = "ADMIN";
          await prisma.user.update({
            where: { id: user.id },
            data: { role: "ADMIN" },
          });
        }
      }

      // Re-check disabled/role from DB every 5 minutes
      const RECHECK_INTERVAL = 5 * 60 * 1000;
      if (
        token.id &&
        (!token.checkedAt ||
          Date.now() - (token.checkedAt as number) > RECHECK_INTERVAL)
      ) {
        const dbUser = await prisma.user.findUnique({
          where: { id: token.id as string },
          select: { role: true, disabled: true },
        });
        // Account deleted: returning null ends the session
        if (!dbUser) return null;
        token.role = dbUser.role;
        token.disabled = dbUser.disabled;
        token.checkedAt = Date.now();
      }

      // Handle client-side session updates (e.g. name change)
      if (trigger === "update" && session?.name !== undefined) {
        token.name = session.name;
      }

      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        session.user.role = token.role as Role;
      }
      return session;
    },
  },
});

// Extend the built-in session types
declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      role: Role;
      name?: string | null;
      email?: string | null;
      image?: string | null;
    };
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id: string;
    role: Role;
    disabled: boolean;
    checkedAt: number;
  }
}
