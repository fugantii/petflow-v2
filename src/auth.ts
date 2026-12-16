import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { authConfig } from "@/auth.config";
import { prisma } from "@/lib/prisma";

class InactiveAccountError extends CredentialsSignin {
  code = "inactive_account";
}

const credentialsSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
  tenantSlug: z.string().optional(),
});

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      name: "Credenciais",
      credentials: {
        email: { label: "E-mail", type: "email" },
        password: { label: "Senha", type: "password" },
        tenantSlug: { label: "Unidade", type: "text" },
      },
      async authorize(rawCredentials) {
        const parsed = credentialsSchema.safeParse(rawCredentials);
        if (!parsed.success) {
          return null;
        }

        const email = parsed.data.email.trim().toLowerCase();
        const password = parsed.data.password;
        const tenantSlug = parsed.data.tenantSlug?.trim().toLowerCase();

        const user = await prisma.user.findUnique({
          where: { email },
          include: {
            tenant: {
              select: {
                id: true,
                slug: true,
                isActive: true,
              },
            },
          },
        });

        if (!user) {
          return null;
        }

        if (user.tenantId && user.tenant && !user.tenant.isActive) {
          return null;
        }

        if (
          tenantSlug &&
          user.role !== "SUPER_ADMIN" &&
          user.tenant?.slug.toLowerCase() !== tenantSlug
        ) {
          return null;
        }

        const passwordMatches = await bcrypt.compare(password, user.passwordHash);
        if (!passwordMatches) {
          return null;
        }

        if (!user.isActive) {
          throw new InactiveAccountError();
        }

        return {
          id: user.id,
          name: user.name,
          email: user.email,
          tenantId: user.tenantId,
          tenantSlug: user.tenant?.slug ?? null,
          role: user.role,
          jobRoles: user.jobRoles,
          allowedBranchIds: user.allowedBranchIds,
          isAlsoTutor: user.isAlsoTutor,
        };
      },
    }),
  ],
});

export const { GET, POST } = handlers;
