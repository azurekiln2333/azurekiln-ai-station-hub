# Component Guidelines

> How components are built in this project.

---

## Overview

<!--
Document your project's component conventions here.

Questions to answer:
- What component patterns do you use?
- How are props defined?
- How do you handle composition?
- What accessibility standards apply?
-->

(To be filled by the team)

---

## Component Structure

<!-- Standard structure of a component file -->

(To be filled by the team)

---

## Props Conventions

<!-- How props should be defined and typed -->

No TypeScript and no prop-types. Props are destructured in the parameter list with defaults for optional values:

```js
function StationCard({ station, featured = false, isVoted = false, isCheckingLatency = false, onFavorite }) { … }
```

- Callbacks are named `onX` (`onFavorite`, `onToggleTheme`, `onRefreshLatency`).
- `App` owns state and passes handlers down; child views stay presentational (see `state-management.md`).
- Shared formatting helpers (`formatRelativeTime`, `formatClickCount`) are plain module-level functions at the bottom of `main.jsx`, not hooks.

---

## Styling Patterns

<!-- How styles are applied (CSS modules, styled-components, Tailwind, etc.) -->

The web app is a **single-file React app** (`web/src/main.jsx`) with **plain global CSS**. There is no CSS-in-JS, no Tailwind and no CSS modules.

CSS is loaded in this order (order matters, `shell.css` wins on shell rules):

```js
// web/src/main.jsx
import "./styles.css";
import "./shell.css";
```

- `styles.css` — design tokens, base/reset, and all view-level styles.
- `shell.css` — only the app shell (header, sidebar, drawer, account menu, main offsets).
- No inline `style` except computed data values that CSS cannot express (e.g. chart bar heights).

### Radius scale (mandatory)

All corner radii come from one token scale in `styles.css` `:root`. The base is `--radius: 0.5rem` (8px, New API / MD3 *medium*).

```css
--radius: 0.5rem;                        /* 8px  buttons, inputs, cards, panels */
--radius-xs: calc(var(--radius) * 0.5);  /* 4px  small tags, badges */
--radius-sm: calc(var(--radius) * 0.75); /* 6px  chips, small buttons, nav items */
--radius-md: var(--radius);              /* 8px  alias for the default */
--radius-lg: calc(var(--radius) * 1.5);  /* 12px dialogs, large containers — MAXIMUM */
--radius-full: 999px;                    /* circles only: avatars, counters, switches */
```

Rules:

- **Never write a raw `px`/`rem` radius.** Always `var(--radius-*)`.
- **Never go above `--radius-lg`.** `--radius-full` is reserved for genuinely circular elements.
- Prefer `--radius-md`/`--radius-lg` on containers and `--radius-sm`/`--radius-xs` on inner elements so nesting stays visually consistent.

### Colour tokens

Colours are **not** part of this refresh and must not be changed. Surface/text/primary values live in `:root` and `:root[data-theme="dark"]` in `styles.css`. When adding a component, reuse existing tokens (`--surface-lowest`, `--surface-low`, `--outline`, `--text`, `--text-muted`, `--primary`, `--secondary-soft`, `--radius-*`). Adding a new colour literal is a smell — check the token list first.

---

## App shell and navigation

The layout follows New API's `authenticated-layout` / `app-header` / `app-sidebar` structure. Everything lives in `App` (`main.jsx`) plus the `Header`, `AccountMenu`, `SidebarNav`, `AppSidebar` and `MobileDrawer` components, styled from `shell.css`.

```
.app-shell[data-sidebar="expanded|collapsed"][data-shell="app|public"]
├─ header.app-header        fixed, 56px  [collapsible toggle][brand] … [theme][avatar menu | login]
├─ aside.app-sidebar        below header, 220px expanded / 56px collapsed
└─ main.app-main            margin-left: var(--sidebar-width); padding-top: 56px
```

- The sidebar width is driven by a single variable, `--sidebar-width`, so `aside` and `main` always animate together (`--shell-transition: 200ms ease`). Never give them different durations — it causes a first-frame layout jump.
- Labels fade out (`opacity` + `visibility`) but the icon column keeps a fixed left offset, so icons must not move when collapsing.
- Collapse state is a **UI preference only**, persisted at `localStorage["azurekiln:sidebar"]` (`"expanded"` / `"collapsed"`).
- `@media (prefers-reduced-motion: reduce)` disables all shell transitions.
- `data-shell="public"` (login and OAuth callback) hides the sidebar and zeroes `--sidebar-width`.
- ≤800px: the sidebar is `display: none` and the header swaps its collapse button for a drawer toggle. The drawer is an overlay (backdrop + `<div role="dialog" aria-modal="true">`), **never** a bottom tab bar. It must close on `Esc`, backdrop click, or route selection, and return focus to the toggle.

### Navigation is unique

There is exactly **one** navigation surface per page: the sidebar (or the drawer on mobile).

Forbidden, because a past refactor had all of them at once:

- a top bar nav (`.desktop-nav`, `.nav-link`)
- a bottom mobile tab bar (`.mobile-nav`)
- a page-level `aside.sidebar` that repeats the global nav (it used to exist on the favourites page, with non-functional "recent / high score" buttons)
- a branded page footer (`.site-footer`) — removed; main content ends at the last section

One `<h1>` per page. Additional section headings are `<h2>`. Page headers use `.page-header` (title + one line of description on the left, actions on the right) and must not repeat the page title inside a card.

---

## Accessibility

<!-- A11y requirements and patterns -->

(To be filled by the team)

---

## Common Mistakes

<!-- Component-related mistakes your team has made -->

(To be filled by the team)
