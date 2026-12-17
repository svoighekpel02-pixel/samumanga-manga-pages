import { createFileRoute } from "@tanstack/react-router";
import { AuthPanel } from "@/components/AuthPanel";

export const Route = createFileRoute("/login")({
  head: () => ({ meta: [
    { title: "Entrar — SamuManga" },
    { name: "description", content: "Accede a tus obras y videos de SamuManga." },
    { property: "og:title", content: "Entrar — SamuManga" },
    { property: "og:description", content: "Accede a tus obras y videos de SamuManga." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: AuthPanel,
});
