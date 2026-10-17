# Quality Guidelines

> Code quality standards for frontend development.

---

## Overview

<!--
Document your project's quality standards here.

Questions to answer:
- What patterns are forbidden?
- What linting rules do you enforce?
- What are your testing requirements?
- What code review standards apply?
-->

(To be filled by the team)

---

## Forbidden Patterns

<!-- Patterns that should never be used and why -->

| Forbidden | Why / what to do instead |
| --- | --- |
| Raw `border-radius: 8px` (or any literal) | Always `var(--radius-*)`. Radii above `--radius-lg` (12px) are never allowed; `--radius-full` only for circles. |
| Adding/changing colour values in `:root` / `[data-theme="dark"]` | Colours are out of scope for UI refactors. Reuse existing tokens. |
| A second navigation surface (top bar nav, bottom mobile tab bar, in-page nav sidebar) | The sidebar/drawer is the only navigation. See `component-guidelines.md`. |
| Brand page footer under the main content | Deleted in the shell refresh; main content ends at the last section. |
| Decorative separators around cards (`border-top`/`border-bottom` on the card itself, `::before`/`::after` rules, `<hr>`) | Cards keep only their own border; list rows keep row dividers (`:last-child { border-bottom: 0 }`). |
| Two progress bars / two widgets for the same metric | Render a metric once. |
| More than one `<h1>` per page, or repeating the page title inside a card | One `<h1>` per page; `.page-header` holds title + description + actions. |
| Editing `server/`, `web/src/api.js` paths, request bodies, permission checks, or hash routes as part of a UI change | UI work must not change the backend contract or routing (`#/`, `#/favorites`, `#/login`, `#/admin`, `#/tool/<id>`, `#/board/<slug>`). |
| Adding npm dependencies for styling/layout/screenshots | The project intentionally has no test framework or UI lib. Use plain CSS and the existing toolchain. |

---

## Required Patterns

<!-- Patterns that must always be used -->

- Import order in `main.jsx`: `styles.css` first, then `shell.css`.
- Shell rules go in `shell.css`; view rules go in `styles.css`. Do not duplicate a selector across both.
- Shell transitions use the shared `--shell-transition` duration for both the sidebar and the main content offset.
- Persisted browser state uses the `azurekiln:` prefix (`azurekiln:token`, `azurekiln:user`, `azurekiln:theme`, `azurekiln:recent`, `azurekiln:sidebar`, `azurekiln:oauth:*`).
- Interactive icon-only buttons carry `aria-label` + `title`; the sidebar collapse button also carries `aria-expanded`.
- Overlays close on `Esc` and on backdrop click, and return focus to the element that opened them. Mind `display: none` siblings: a desktop-only toggle cannot receive focus on mobile, so each breakpoint's toggle needs its own ref.

---

## Testing Requirements

<!-- What level of testing is expected -->

The project has **no test framework**. Verification is manual plus the build:

1. `npm run build` must pass — this is the only automated gate.
2. `npm run dev:web` (port 5173) and check the affected views by hand.
3. Screenshots at desktop 1440 and mobile 390, light and dark, with no horizontal overflow (`document.documentElement.scrollWidth === clientWidth`).
4. Headless Chrome lives at `C:\Program Files\Google\Chrome\Application\chrome.exe`. Drive it over the DevTools Protocol (`--remote-debugging-port`) for DOM/geometry assertions; prefer that over adding dependencies. Headless **Edge** can hang on a locked user profile in this environment.
5. The API base is `import.meta.env.VITE_API_BASE` (default `http://localhost:13569`). When MySQL is unavailable locally, read-only UI checks may point `VITE_API_BASE` at the deployed API; never exercise write endpoints against it.

---

## Code Review Checklist

<!-- What reviewers should check -->

- [ ] `git diff` touches only the intended files; no whole-file rewrites, no formatter runs.
- [ ] `border-radius` values are all `var(--radius-*)`; nothing above 12px except circles.
- [ ] No colour token changes (`git diff` shows no modified `:root` colour lines).
- [ ] No diff under `server/` or `web/src/api.js`.
- [ ] Exactly one `<h1>` per view; one navigation surface; no footer, no mobile tab bar, no in-page nav sidebar.
- [ ] Shell: sidebar and `main` animate with the same duration; collapsed icons do not shift; `prefers-reduced-motion` removes animation.
- [ ] Overlays (drawer, account menu, dialogs) close on `Esc`/backdrop and restore focus to a **visible** trigger.
- [ ] `npm run build` passes and the result is reported.
