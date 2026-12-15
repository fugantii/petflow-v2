import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "PetFlow",
    short_name: "PetFlow",
    description:
      "Plataforma PetFlow para gestão de creches, hotéis, banho & tosa e Portal do Tutor.",
    start_url: "/login",
    display: "standalone",
    background_color: "#FAF6F0",
    theme_color: "#7C4A21",
    orientation: "portrait-primary",
    icons: [
      {
        src: "/icons/petflow-icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
      {
        src: "/favicon.ico",
        sizes: "48x48",
        type: "image/x-icon",
      },
    ],
  };
}
