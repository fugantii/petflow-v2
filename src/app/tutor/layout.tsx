import type { Metadata } from "next";
import { resolveAuthContextOrNull } from "@/lib/auth-context";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function generateMetadata(): Promise<Metadata> {
  const ctx = await resolveAuthContextOrNull();
  if (ctx?.tenant?.slug) {
    return {
      manifest: `/api/manifest/${ctx.tenant.slug}`,
      appleWebApp: {
        capable: true,
        title: ctx.tenant.name,
        statusBarStyle: "default",
      },
    };
  }
  return {
    manifest: "/api/manifest",
  };
}

export default function TutorLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return <>{children}</>;
}
