<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## App restoration rules
- Preserve the uploaded SamuManga screens and domain logic; this project is a compatibility restoration, not a redesign.
- Keep TanStack Start bootstrap and generated Cloud clients; never import exported environment configuration or generated route trees.
- Store works and panels in Cloud with owner-scoped grants and RLS; private catalog loaders run client-side because account sessions are browser-held.
- Use Asura Scans as the primary public catalog and in-app reader; preserve MangaDex and WEBTOON for their existing import paths and saved works, plus Edge narration and music, and report upstream failures rather than substituting services.
