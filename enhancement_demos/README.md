# Enhancement Demos (standalone, decoupled from Discourse/Ember)

> **Scope note.** Discourse's real frontend is **Ember**, and its admin
> Reports UI is generated automatically from the backend report registry — so
> the `deleted_posts` report added in this branch already appears in the admin
> dashboard with **no JS changes** (see `../ENHANCEMENT_NOTES.md`).
>
> The projects in this folder are **standalone demonstrations** requested
> separately: a React admin dashboard, an Angular admin dashboard, and a
> forgot/reset-password flow. They are intentionally **decoupled** from the
> Discourse app (they do not import Ember or touch `app/assets`), and they
> consume the same JSON shape the real `Report.find("deleted_posts")` API
> returns. They are not wired into the Discourse build.

## Layout

| Folder | What it is | Test runner |
| --- | --- | --- |
| `react-dashboard/` | React + Vite admin dashboard for the Deleted Posts report | Vitest + Testing Library |
| `angular-dashboard/` | Angular (standalone-component) admin dashboard | Vitest (jsdom) |
| `auth/` | Forgot-password / reset-password flow (framework-agnostic core + DOM UI) | Vitest |

Each folder has its own `package.json`. The shared sample API payload lives in
`shared/deleted-posts-report.js`.

## Quick start

```bash
# React
cd react-dashboard && npm install && npm test && npm run dev   # opens http://localhost:5173

# Angular
cd angular-dashboard && npm install && npm test && npm run dev  # opens http://localhost:4200

# Auth
cd auth && npm install && npm test && npm run dev               # opens http://localhost:5180
```

`npm run open` in each folder builds and opens the result in your default
browser.

## Verified test results (this machine)

| Project | Runner | Result |
| --- | --- | --- |
| `react-dashboard` | Vitest + Testing Library (jsdom) | **10/10 passing** |
| `auth` | Vitest (jsdom) | **17/17 passing** |
| `angular-dashboard` | Karma + Jasmine, ChromeHeadless | **6/6 passing** |

All three apps also build (`vite build` / `ng build`) and were served and opened
locally at http://localhost:5173 (React), http://localhost:5180 (Auth), and
http://localhost:4200 (Angular).

### Note on the Angular test runner

The Angular dashboard initially used Vitest via `@analogjs/vite-plugin-angular`,
but that plugin's Vitest transform did not collect tests reliably in this
Vite/Vitest/Windows combination, and Angular's TestBed hooks require a
zone.js `ProxyZone` that Vitest's globals don't establish. It was therefore
switched to Angular's **canonical Karma + Jasmine** runner (headless Chrome),
which passes cleanly.
