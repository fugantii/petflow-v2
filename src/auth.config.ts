import type { NextAuthConfig } from "next-auth";
import type { UserRole } from "@prisma/client";

const PUBLIC_EXACT_ROUTES = new Set([
  "/login",
  "/redefinir-senha",
  "/apresentacao",
  "/privacidade",
  "/termos",
  "/manifest.webmanifest",
  "/api/manifest",
  "/api/health",
]);

const PUBLIC_PREFIX_ROUTES = [
  "/login/",
  "/redefinir-senha/",
  "/apresentacao/",
  "/proposta/",
  "/contrato-saas/",
  "/api/public/commercial/",
  "/api/auth/",
  "/api/cron/",
  "/api/manifest/",
  "/audio/",
  "/images/",
  "/downloads/",
];

const PUBLIC_EXTENSIONS = /\.(?:svg|png|jpg|jpeg|gif|webp|ico|mp3|wav|ogg|m4a|xlsx|csv)$/i;

export function isPublicRoute(pathname: string): boolean {
  if (PUBLIC_EXACT_ROUTES.has(pathname)) {
    return true;
  }
  if (PUBLIC_EXTENSIONS.test(pathname)) {
    return true;
  }
  return PUBLIC_PREFIX_ROUTES.some((prefix) => pathname.startsWith(prefix));
}

export const authConfig: NextAuthConfig = {
  pages: {
    signIn: "/login",
  },
  session: {
    strategy: "jwt",
  },
  providers: [],
  callbacks: {
    authorized({ auth, request: { nextUrl } }) {
      const { pathname } = nextUrl;

      if (
        pathname.startsWith("/audio/") ||
        pathname.startsWith("/images/") ||
        pathname.startsWith("/downloads/") ||
        isPublicRoute(pathname)
      ) {
        return true;
      }

      return Boolean(auth?.user);
    },
    jwt({ token, user }) {
      if (user) {
        token.id = user.id as string;
        token.tenantId = user.tenantId ?? null;
        token.tenantSlug = user.tenantSlug ?? null;
        token.role = user.role;
        token.jobRoles = user.jobRoles ?? [];
        token.allowedBranchIds = user.allowedBranchIds ?? [];
        token.isAlsoTutor = Boolean(user.isAlsoTutor);
      }
      return token;
    },
    session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        session.user.tenantId = (token.tenantId as string | null) ?? null;
        session.user.tenantSlug = (token.tenantSlug as string | null) ?? null;
        session.user.role = token.role as UserRole;
        session.user.jobRoles = (token.jobRoles as string[]) ?? [];
        session.user.allowedBranchIds = (token.allowedBranchIds as string[]) ?? [];
        session.user.isAlsoTutor = Boolean(token.isAlsoTutor);
      }
      return session;
    },
  },
};
