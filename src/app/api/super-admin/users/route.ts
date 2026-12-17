import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { z } from "zod";
import { resolveAuthContextOrNull } from "@/lib/auth-context";
import { validateStrongPassword } from "@/lib/password-policy";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const createSuperAdminSchema = z.object({
  name: z.string().trim().min(2, "Informe o nome (mínimo 2 caracteres).").max(120),
  email: z.string().trim().email("Informe um e-mail válido.").max(180),
  password: z
    .string()
    .min(8, "A senha inicial deve ter no mínimo 8 caracteres.")
    .max(128),
});

export async function GET() {
  const ctx = await resolveAuthContextOrNull();
  if (!ctx || !ctx.isSuperAdmin) {
    return NextResponse.json(
      { error: "Acesso restrito ao Super-Admin." },
      { status: 403 }
    );
  }

  const users = await prisma.user.findMany({
    where: { role: "SUPER_ADMIN" },
    select: {
      id: true,
      name: true,
      email: true,
      isActive: true,
      createdAt: true,
    },
    orderBy: { createdAt: "asc" },
  });

  return NextResponse.json({
    users: users.map((u) => ({
      ...u,
      createdAt: u.createdAt.toISOString(),
    })),
  });
}

export async function POST(request: Request) {
  const ctx = await resolveAuthContextOrNull();
  if (!ctx || !ctx.isSuperAdmin) {
    return NextResponse.json(
      { error: "Acesso restrito ao Super-Admin." },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Corpo inválido." }, { status: 400 });
  }

  const parsed = createSuperAdminSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Dados inválidos." },
      { status: 400 }
    );
  }

  const normalizedEmail = parsed.data.email.toLowerCase();
  const pwdCheck = validateStrongPassword(parsed.data.password, {
    email: normalizedEmail,
    name: parsed.data.name,
  });
  if (!pwdCheck.valid) {
    return NextResponse.json(
      {
        error:
          pwdCheck.errors[0] ??
          "A senha inicial não atende à política de senha forte.",
      },
      { status: 400 }
    );
  }
  const existing = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    select: { id: true },
  });
  if (existing) {
    return NextResponse.json(
      { error: "Já existe um usuário cadastrado com este e-mail." },
      { status: 409 }
    );
  }

  const passwordHash = await bcrypt.hash(parsed.data.password, 10);

  const created = await prisma.user.create({
    data: {
      name: parsed.data.name,
      email: normalizedEmail,
      passwordHash,
      passwordChangedAt: new Date(),
      role: "SUPER_ADMIN",
      tenantId: null,
      isActive: true,
    },
    select: {
      id: true,
      name: true,
      email: true,
      isActive: true,
      createdAt: true,
    },
  });

  return NextResponse.json(
    {
      user: {
        ...created,
        createdAt: created.createdAt.toISOString(),
      },
      message: `Super-Admin ${created.name} criado com sucesso.`,
    },
    { status: 201 }
  );
}
