import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/apresentacao", "/privacidade", "/termos"],
        disallow: [
          "/dashboard",
          "/tutor",
          "/super-admin",
          "/api",
          "/redefinir-senha",
        ],
      },
    ],
  };
}
