## Development

When starting the React dev server, use background mode:

```
pnpm dev -- --background
```

Manage the Vite+ background server with the corresponding `vp` process controls.

## Nautilus Ceramica Direction

This is an artistic portfolio and studio website for Nautilus Ceramica. Taste, restraint, and visual craft are core requirements, not optional polish.

- Treat every UI decision as part of the studio's artistic identity; avoid generic templates, noisy decoration, and interchangeable AI-generated layouts.
- Prioritize typography, spacing, composition, materiality, and intentional interaction details. Preserve and strengthen the established visual language when extending the site.
- UI polishing is mandatory: inspect states, hover/focus behavior, transitions, hierarchy, alignment, and responsive edge cases before considering a feature complete.
- Media must display beautifully and reliably on all devices and viewport sizes. Use responsive sizing, appropriate cropping, intrinsic dimensions, accessible alternatives, and layouts that handle varied artwork aspect ratios without distortion or overflow.
- Treat performance as an SEO requirement. Optimize image delivery and loading, avoid unnecessary client-side JavaScript, protect Core Web Vitals, and keep critical content discoverable to search engines.
- Maintain semantic HTML, accessible controls, descriptive metadata, and meaningful image alt text so the work can be found and understood by artists, collectors, and search engines.
- Validate changes on narrow mobile, tablet, and wide desktop layouts, including slow-loading media and keyboard navigation where relevant.

## React & Effect Discipline

- **Zero `useEffect` by default**: do **not** use `useEffect` anywhere in `src/`.
- Use the standard React 19 / React Router / Web API alternatives instead:
  - **DOM lifecycles & imperative APIs** (`<dialog>.showModal()`, `ResizeObserver`, `focus()`, `window.scrollTo()`, third-party DOM widgets, DOM-bound timers, DOM overlays): use React 19 `ref` callbacks with cleanup functions.
  - **External / browser subscriptions** (`matchMedia`, `MutationObserver`, `localStorage`, `window.postMessage`, router history): use `useSyncExternalStore`.
  - **Admin server state & async queries/mutations**: use `@tanstack/react-query`.
  - **Declarative route redirects**: use React Router `<Navigate replace />`.
  - **Derived state or prop/route resets**: compute during render or reset via `key`.
  - **User-triggered actions**: run directly inside event handlers or React 19 `useActionState`.
- If a `useEffect` were ever genuinely unavoidable, it **must** include an inline comment with a link to the authoritative reference (React / library documentation) recommending `useEffect` for that exact case and explaining why no alternative applies.

## File & Folder Naming

- All directories and source/script/test files across `src/`, `tools/`, `tests/`, and `workers/` must use lowercase `kebab-case` (`foo-bar.tsx`, `use-foo.ts`, `my-feature/`). Exported React components and hook symbols remain `PascalCase` / `camelCase`.

## Documentation

Consult the React, Vite+ and React Router documentation before changing routing,
prerendering, styling or deployment behavior.
