import {
  createFileRoute,
  Link,
  notFound,
  useNavigate,
  useRouter,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { queryOptions, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef } from "react";
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { asuraComicUrl } from "@/lib/asura";
import { getAsuraSeries, readAsuraChapter } from "@/lib/asura.functions";
import { img } from "@/lib/catalog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { MangaPagesDownloader } from "@/components/MangaPagesDownloader";

const seriesQuery = (slug: string) =>
  queryOptions({
    queryKey: ["asura-series", slug],
    queryFn: () => getAsuraSeries({ data: { url: asuraComicUrl(slug) } }),
    staleTime: 1000 * 60 * 10,
  });

export const Route = createFileRoute("/asura/$slug")({
  ssr: false,
  validateSearch: (search: Record<string, unknown>): { chapter?: string } => {
    const chapter = search["chapter"];
    return typeof chapter === "string" && /^\d+(?:\.\d+)?$/.test(chapter) ? { chapter } : {};
  },
  loader: ({ context, params }) => {
    if (!/^[a-z0-9-]+$/i.test(params.slug)) throw notFound();
    return context.queryClient.ensureQueryData(seriesQuery(params.slug));
  },
  head: () => ({
    meta: [
      { title: "Leer Asura Scans — SamuManga" },
      {
        name: "description",
        content: "Lee los capítulos de Asura Scans dentro de tu catálogo privado de SamuManga.",
      },
      { property: "og:title", content: "Leer Asura Scans — SamuManga" },
      {
        property: "og:description",
        content: "Catálogo, capítulos y lectura privada de Asura Scans en SamuManga.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  errorComponent: AsuraError,
  notFoundComponent: () => <main className="p-32 text-center">Esa obra de Asura no existe.</main>,
  component: AsuraReaderPage,
});

function AsuraError({ reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center">
      <h1 className="font-display text-4xl">No se pudo abrir Asura Scans</h1>
      <p className="text-muted-foreground">
        Comprueba la conexión del proveedor e inténtalo de nuevo.
      </p>
      <Button
        onClick={() => {
          void router.invalidate();
          reset();
        }}
      >
        <RefreshCw className="mr-2 h-4 w-4" />
        Reintentar
      </Button>
    </main>
  );
}

function AsuraReaderPage() {
  const { slug } = Route.useParams();
  const { chapter: selectedChapter } = Route.useSearch();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data } = useSuspenseQuery(seriesQuery(slug));
  const read = useServerFn(readAsuraChapter);
  const readerRef = useRef<HTMLElement>(null);
  const series = data.series;
  const chapterUrl = series && selectedChapter ? `${series.url}/chapter/${selectedChapter}` : "";
  const chapterQuery = useQuery({
    queryKey: ["asura-chapter", chapterUrl],
    queryFn: () => read({ data: { url: chapterUrl } }),
    enabled: Boolean(chapterUrl),
    staleTime: 1000 * 60 * 30,
  });
  const content = chapterQuery.data?.chapter ?? null;

  useEffect(() => {
    if (content) readerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [content?.url]);

  async function openChapter(number: string) {
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) {
      toast.error("Inicia sesión para leer capítulos dentro de SamuManga.");
      await navigate({ to: "/login" });
      return;
    }
    await navigate({ to: "/asura/$slug", params: { slug }, search: { chapter: number } });
  }

  if (!series) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center">
        <h1 className="font-display text-4xl">Asura no respondió</h1>
        <p className="text-muted-foreground">{data.error}</p>
        <Button
          onClick={() => void queryClient.invalidateQueries({ queryKey: ["asura-series", slug] })}
        >
          <RefreshCw className="mr-2 h-4 w-4" />
          Recargar obra
        </Button>
      </main>
    );
  }

  const currentIndex = series.chapters.findIndex((chapter) => chapter.number === selectedChapter);
  const previous = currentIndex > 0 ? series.chapters[currentIndex - 1] : undefined;
  const next = currentIndex >= 0 ? series.chapters[currentIndex + 1] : undefined;

  return (
    <main className="min-h-screen pb-20 pt-24">
      <section className="mx-auto grid max-w-6xl gap-8 px-6 md:grid-cols-[220px_minmax(0,1fr)] md:px-12">
        <img
          src={img(series.cover, series.url)}
          alt={series.title}
          width={400}
          height={600}
          fetchPriority="high"
          className="aspect-[2/3] w-full max-w-[220px] rounded-lg object-cover"
        />
        <div className="min-w-0">
          <p className="text-sm font-semibold uppercase tracking-[0.25em] text-primary">
            Asura Scans · Lectura privada
          </p>
          <h1 className="mt-2 font-display text-5xl tracking-wide md:text-7xl">{series.title}</h1>
          <div className="mt-4 flex flex-wrap gap-2">
            {series.rating && <Badge variant="secondary">★ {series.rating}</Badge>}
            <Badge variant="secondary">{series.chapters.length} capítulos</Badge>
            {series.type && <Badge variant="secondary">{series.type}</Badge>}
            {series.status && <Badge variant="secondary">{series.status}</Badge>}
          </div>
          <p className="mt-5 max-w-3xl leading-7 text-muted-foreground">{series.synopsis}</p>
          {series.author && (
            <p className="mt-3 text-sm">
              Autor: <span className="text-muted-foreground">{series.author}</span>
            </p>
          )}
          <div className="mt-6 flex flex-wrap gap-3">
            {series.chapters[0] && (
              <Button size="lg" onClick={() => void openChapter(series.chapters[0]?.number ?? "1")}>
                <BookOpen className="mr-2 h-5 w-5" />
                Leer capítulo 1
              </Button>
            )}
            <Button asChild variant="outline" size="lg">
              <a href={series.url} target="_blank" rel="noreferrer">
                <ExternalLink className="mr-2 h-4 w-4" />
                Ver en Asura
              </a>
            </Button>
          </div>
        </div>
      </section>

      {selectedChapter && (
        <section
          ref={readerRef}
          aria-label={`Lector del capítulo ${selectedChapter}`}
          className="mx-auto mt-12 max-w-4xl scroll-mt-24 px-3 md:px-6"
        >
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card p-3">
            <Button
              variant="outline"
              size="sm"
              disabled={!previous}
              onClick={() => previous && void openChapter(previous.number)}
            >
              <ChevronLeft className="mr-1 h-4 w-4" />
              Anterior
            </Button>
            <div className="text-center">
              <h2 className="font-display text-3xl tracking-wide">Capítulo {selectedChapter}</h2>
              <p className="text-xs text-muted-foreground">Fuente: Asura Scans</p>
            </div>
            <Button
              variant="outline"
              size="sm"
              disabled={!next}
              onClick={() => next && void openChapter(next.number)}
            >
              Siguiente
              <ChevronRight className="ml-1 h-4 w-4" />
            </Button>
          </div>
          {chapterQuery.isLoading ? (
            <p className="flex items-center justify-center gap-2 py-20 text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin" />
              Cargando páginas del capítulo…
            </p>
          ) : chapterQuery.isError ? (
            <div className="rounded-lg border border-border p-8 text-center">
              <p className="text-muted-foreground">
                Necesitas iniciar sesión para leer este capítulo aquí.
              </p>
              <Button asChild className="mt-4">
                <Link to="/login">Entrar</Link>
              </Button>
            </div>
          ) : !content || !chapterQuery.data?.ok ? (
            <div className="rounded-lg border border-border p-8 text-center">
              <p className="text-muted-foreground">
                {chapterQuery.data?.error || "No se pudo abrir el capítulo."}
              </p>
              <Button className="mt-4" onClick={() => void chapterQuery.refetch()}>
                <RefreshCw className="mr-2 h-4 w-4" />
                Reintentar
              </Button>
            </div>
          ) : (
            <div className="mx-auto max-w-[760px] overflow-hidden rounded-md bg-card">
              {content.pages.map((page, index) => (
                <img
                  key={page.url}
                  src={img(page.url, content.url)}
                  alt={`Página ${index + 1} del capítulo ${selectedChapter}`}
                  width={page.width || 760}
                  height={page.height || 1000}
                  loading={index === 0 ? "eager" : "lazy"}
                  fetchPriority={index === 0 ? "high" : "low"}
                  className="block h-auto w-full"
                />
              ))}
            </div>
          )}
          {content && (
            <div className="mt-5 flex justify-between gap-3">
              <Button
                variant="outline"
                disabled={!previous}
                onClick={() => previous && void openChapter(previous.number)}
              >
                <ChevronLeft className="mr-1 h-4 w-4" />
                Capítulo anterior
              </Button>
              <Button disabled={!next} onClick={() => next && void openChapter(next.number)}>
                Capítulo siguiente
                <ChevronRight className="ml-1 h-4 w-4" />
              </Button>
            </div>
          )}
        </section>
      )}

      <div className="mx-auto max-w-6xl px-6 md:px-12">
        <MangaPagesDownloader title={series.title} chapters={series.chapters} />
      </div>

      <section className="mx-auto mt-14 max-w-6xl px-6 md:px-12">
        <div className="mb-5 flex items-center justify-between gap-3">
          <h2 className="font-display text-4xl tracking-wide">Todos los capítulos</h2>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void queryClient.invalidateQueries({ queryKey: ["asura-series", slug] })}
          >
            <RefreshCw className="mr-2 h-4 w-4" />
            Actualizar
          </Button>
        </div>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {[...series.chapters].reverse().map((chapter) => (
            <button
              key={chapter.number}
              onClick={() => void openChapter(chapter.number)}
              className={`flex items-center justify-between gap-3 rounded-lg border bg-card p-3 text-left hover:border-primary ${selectedChapter === chapter.number ? "border-primary" : "border-border"}`}
            >
              <span className="font-semibold">{chapter.title}</span>
              <span className="shrink-0 text-xs text-muted-foreground">
                {chapter.dateLabel || "Leer"}
              </span>
            </button>
          ))}
        </div>
      </section>
    </main>
  );
}
