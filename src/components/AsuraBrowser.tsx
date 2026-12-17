import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { BookOpen, ChevronLeft, ChevronRight, Heart, Loader2, RefreshCw, Search, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { img, type Work } from "@/lib/catalog";
import { asuraSlugFromUrl, type AsuraComic } from "@/lib/asura";
import { importAsuraComic, listAsuraComics } from "@/lib/asura.functions";
import { beatsFromSynopsis, recommend } from "@/lib/recommend";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const LIKES_KEY = "samumanga:asura-likes";

export function AsuraBrowser({ works, query, onSearch }: { works: Work[]; query: string; onSearch: (query: string) => void }) {
  const list = useServerFn(listAsuraComics);
  const [draft, setDraft] = useState(query);
  const [likes, setLikes] = useState<string[]>([]);
  const [count, setCount] = useState(3);
  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ["asura-comics", query],
    queryFn: () => list({ data: { ...(query ? { query } : {}) } }),
    staleTime: 1000 * 60 * 10,
  });

  useEffect(() => setDraft(query), [query]);
  useEffect(() => {
    try {
      const stored: unknown = JSON.parse(localStorage.getItem(LIKES_KEY) ?? "[]");
      if (Array.isArray(stored)) setLikes(stored.filter((item): item is string => typeof item === "string"));
    } catch {}
  }, []);

  const toggleLike = (id: string) => setLikes((current) => {
    const next = current.includes(id) ? current.filter((item) => item !== id) : [...current, id];
    try { localStorage.setItem(LIKES_KEY, JSON.stringify(next)); } catch {}
    return next;
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSearch(draft.trim());
  };

  const items = data?.items ?? [];
  const recommendationItems = items.map((item) => ({ ...item, titleNo: item.slug, subgenre: item.type }));
  const recommendations = recommend(recommendationItems, likes);
  const liked = items.filter((item) => likes.includes(item.slug));
  const rowProps = { works, likes, toggleLike, count };

  return (
    <section aria-label="Catálogo de Asura Scans" className="space-y-8">
      <div className="px-6 md:px-12">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-3xl tracking-wide">Asura Scans</h2>
            <p className="text-sm text-muted-foreground">Busca una obra, léela aquí o crea videos con sus viñetas.</p>
          </div>
          <Button variant="outline" size="sm" onClick={() => void refetch()} disabled={isFetching}>
            <RefreshCw className={`mr-2 h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
            Recargar
          </Button>
        </div>
        <form onSubmit={submit} className="flex max-w-2xl gap-2">
          <Input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="Nombre del manga, por ejemplo Nano Machine"
            aria-label="Buscar en Asura Scans"
          />
          <Button type="submit"><Search className="mr-2 h-4 w-4" />Buscar</Button>
          {query && <Button type="button" variant="ghost" onClick={() => { setDraft(""); onSearch(""); }}>Limpiar</Button>}
        </form>
      </div>

      {isLoading ? (
        <p className="flex items-center gap-2 px-6 text-muted-foreground md:px-12"><Loader2 className="h-4 w-4 animate-spin" /> Cargando todo el catálogo de Asura…</p>
      ) : items.length === 0 ? (
        <div className="px-6 md:px-12">
          <p className="text-muted-foreground">{data?.error || (query ? `No encontramos «${query}» en Asura Scans.` : "No hay obras disponibles ahora.")}</p>
        </div>
      ) : (
        <div className="space-y-10">
          <div className="flex flex-wrap items-center gap-2 px-6 md:px-12">
            <span className="text-sm text-muted-foreground">Shorts por obra:</span>
            {[1, 3, 5].map((number) => (
              <button key={number} onClick={() => setCount(number)} className={`rounded px-3 py-1 text-sm font-semibold ${count === number ? "bg-primary text-primary-foreground" : "bg-secondary text-secondary-foreground"}`}>
                {number}
              </button>
            ))}
            <span className="ml-auto text-sm text-muted-foreground">{items.length} {query ? "resultados" : "obras"}</span>
          </div>
          {!query && recommendations.length > 0 && <ComicRow title="Porque te gustó…" items={recommendations} {...rowProps} />}
          {!query && liked.length > 0 && <ComicRow title="Tus favoritas" items={liked} {...rowProps} />}
          <ComicRow title={query ? `Resultados para «${query}»` : "Todo el catálogo de Asura"} items={items} {...rowProps} />
        </div>
      )}
    </section>
  );
}

function ComicRow({ title, items, works, likes, toggleLike, count }: {
  title: string;
  items: AsuraComic[];
  works: Work[];
  likes: string[];
  toggleLike: (id: string) => void;
  count: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const scroll = (direction: number) => ref.current?.scrollBy({ left: direction * ref.current.clientWidth * 0.8, behavior: "smooth" });
  return (
    <section className="group/row relative">
      <h2 className="mb-3 px-6 text-xl font-semibold md:px-12">{title}</h2>
      <button onClick={() => scroll(-1)} aria-label="Anterior" className="absolute left-0 top-10 z-10 hidden h-[calc(100%-2.5rem)] w-10 items-center justify-center bg-background/60 group-hover/row:flex"><ChevronLeft /></button>
      <div ref={ref} className="no-scrollbar flex gap-3 overflow-x-auto scroll-smooth px-6 md:px-12">
        {items.map((comic) => (
          <ComicCard
            key={comic.slug}
            comic={comic}
            existing={works.find((work) => asuraSlugFromUrl(work.source_url) === comic.slug)}
            liked={likes.includes(comic.slug)}
            onLike={() => toggleLike(comic.slug)}
            count={count}
          />
        ))}
      </div>
      <button onClick={() => scroll(1)} aria-label="Siguiente" className="absolute right-0 top-10 z-10 hidden h-[calc(100%-2.5rem)] w-10 items-center justify-center bg-background/60 group-hover/row:flex"><ChevronRight /></button>
    </section>
  );
}

function ComicCard({ comic, existing, liked, onLike, count }: {
  comic: AsuraComic;
  existing: Work | undefined;
  liked: boolean;
  onLike: () => void;
  count: number;
}) {
  const importComic = useServerFn(importAsuraComic);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const create = useMutation({
    mutationFn: async () => {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) throw new Error("Inicia sesión para guardar obras y crear videos.");
      if (existing) return { id: existing.id, imported: false };
      const result = await importComic({ data: { url: comic.url } });
      if (!result.ok) throw new Error(result.error);
      const synopsis = result.synopsis || comic.title;
      const { data, error } = await supabase.from("works").insert({
        owner_id: auth.user.id,
        title: comic.title,
        category: "Acción",
        synopsis,
        protagonist: "nuestro protagonista",
        ...beatsFromSynopsis(synopsis),
        cover_path: result.cover || comic.cover || null,
        source_url: result.sourceUrl || comic.url,
      }).select("id").single();
      if (error || !data) throw new Error("No se pudo guardar la obra.");
      const { error: panelError } = await supabase.from("panels").insert(result.images.map((path, position) => ({ work_id: data.id, path, position })));
      if (panelError) throw new Error("La obra se guardó, pero no se pudieron guardar sus viñetas.");
      return { id: data.id, imported: true };
    },
    onSuccess: async ({ id, imported }) => {
      if (imported) await queryClient.invalidateQueries({ queryKey: ["works"] });
      toast.success(imported ? "Obra y capítulo 1 guardados." : "Esta obra ya está en tu catálogo.");
      await navigate({ to: "/obra/$id", params: { id }, search: { shorts: count } });
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "No se pudo leer la obra en Asura Scans."),
  });

  return (
    <article className="group relative w-40 shrink-0 md:w-48">
      <div className="relative aspect-[2/3] overflow-hidden rounded-md bg-card">
        <Link to="/asura/$slug" params={{ slug: comic.slug }} aria-label={`Leer ${comic.title}`}>
          <img src={img(comic.cover, comic.url)} alt={comic.title} loading="lazy" width={400} height={600} className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105" />
        </Link>
        <button onClick={onLike} aria-label={liked ? `Quitar ${comic.title} de favoritas` : `Añadir ${comic.title} a favoritas`} className="absolute right-2 top-2 rounded-full bg-background/70 p-1.5">
          <Heart className={`h-4 w-4 ${liked ? "fill-primary text-primary" : ""}`} />
        </button>
        {comic.rating && <span className="absolute left-2 top-2 rounded bg-background/80 px-2 py-0.5 text-xs font-bold">★ {comic.rating}</span>}
      </div>
      <p className="mt-2 truncate text-sm font-semibold" title={comic.title}>{comic.title}</p>
      <p className="truncate text-xs text-muted-foreground">{comic.chapters} capítulos{comic.status ? ` · ${comic.status}` : ""}</p>
      <div className="mt-2 grid grid-cols-2 gap-1">
        <Button asChild size="sm" variant="secondary" className="px-2">
          <Link to="/asura/$slug" params={{ slug: comic.slug }}><BookOpen className="mr-1 h-3.5 w-3.5" />Leer</Link>
        </Button>
        <Button size="sm" className="px-2" disabled={create.isPending} onClick={() => create.mutate()}>
          {create.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
          <span className="sr-only">Hacer {count} shorts de {comic.title}</span>
          <span aria-hidden="true" className="ml-1">{count} shorts</span>
        </Button>
      </div>
    </article>
  );
}
