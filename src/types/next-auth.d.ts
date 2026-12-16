import type { UserRole } from "@prisma/client";
import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      tenantId: string | null;
      tenantSlug?: string | null;
      role: UserRole;
      jobRoles: string[];
      allowedBranchIds: string[];
      isAlsoTutor: boolean;
    } & DefaultSession["user"];
  }

  interface User {
    id: string;
    tenantId: string | null;
    tenantSlug?: string | null;
    role: UserRole;
    jobRoles: string[];
    allowedBranchIds: string[];
    isAlsoTutor: boolean;
  }
}

declare module "@auth/core/jwt" {
  interface JWT {
    id: string;
    tenantId: string | null;
    tenantSlug?: string | null;
    role: UserRole;
    jobRoles: string[];
    allowedBranchIds: string[];
    isAlsoTutor: boolean;
  }
}
