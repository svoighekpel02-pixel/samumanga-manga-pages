# Kissa Manga Pages

Kissa is een SamuManga-reader met een **Manga Pages**-downloadflow. Open een manga via Asura Scans, kies een hoofdstukbereik en download alle pagina’s als één ZIP-bestand.

## Manga Pages gebruiken

1. Open een manga en ga naar de hoofdstukpagina.
2. Scroll naar **Manga Pages**.
3. Kies **Van hoofdstuk** en **Tot hoofdstuk**.
4. Klik op **Download hoofdstukken**.

De app haalt de hoofdstukken één voor één op, gebruikt de bestaande same-origin image proxy en maakt daarna lokaal in de browser een ZIP met mappen per hoofdstuk.

## Lokaal ontwikkelen

Node.js 22+ is voldoende:

```sh
npm install
npm run dev
```

Checks:

```sh
npx tsc --noEmit
npm run build
npm run test
```

De app gebruikt de bestaande Supabase-omgeving. Zet lokale waarden in `.env` of `.env.local`; secrets worden niet naar GitHub gecommit.
