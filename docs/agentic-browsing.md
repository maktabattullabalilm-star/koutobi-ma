# Agentic browsing notes

## llms.txt

`public/llms.txt` follows the [v2.1 proposal](https://llmstxt.org/): H1 site name, a blockquote summary, a `Base URL:` line, short guidance, then H2 sections whose file lists are `[name](url): note` entries. Lighthouse's `llms-txt` audit only checks that the file is served without a server error; it is N/A when the file is absent.

Before this change `/llms.txt` answered with the SPA HTML shell (200 `text/html`), which is why the audit reported the file as not following recommendations.

## ARD manifest

`public/.well-known/ard.json` is a minimal, schema-valid [ARD v0.91](https://agenticresourcediscovery.org/spec/) manifest (`{"entries": []}`). The store does not publish MCP servers, A2A agents, or agent skills, so no entries are advertised. An empty `entries` array is allowed by the schema and satisfies Lighthouse's `ard-schema` validation.

Before this change both `/.well-known/ard.json` and `/.well-known/ai-catalog.json` answered with the SPA HTML shell (200 `text/html`), which Lighthouse treated as an invalid manifest.

Discovery hardening that lives outside this file's owner:

- Add `Agentmap: https://muslimawmuslimbooks.com/.well-known/ard.json` to the worker-generated `robots.txt` (`worker/lib/seo.js` → `renderRobots`; the `public/robots.txt` file is overridden by the Worker).
- Or add `<link rel="ard" href="/.well-known/ard.json">` to `index.html` / the Worker's HTML rewrite.
- Lighthouse also accepts an HTTP `Link: <...>; rel="ard"` header and, as a legacy fallback, `/.well-known/ai-catalog.json`. The ARD v0.91 path is `/.well-known/ard.json`.

## Accessibility tree audit

Lighthouse's `agent-accessibility-tree` audit fails on any of a fixed set of axe rules, including `aria-prohibited-attr`. The only such violations on the home page are three `<div class="flex gap-0.5 text-amber-400" aria-label="5 من 5">` star ratings in `src/pages/Home.jsx` (line ~355) — a `div` with no valid role cannot carry `aria-label`. Those elements are outside this agent's ownership and were reported to the parent.

Two axe `region` findings (the announcement strip and the floating WhatsApp link) are not in the Lighthouse agent-accessibility rule set.

## Manual accessibility checks

The "Identical links have the same purpose" item is a manual Lighthouse check. Duplicate destinations with different accessible names were harmonized in owned files:

- `/cart`: header icon link now uses `سلة التسوق`, matching the footer link.
- WhatsApp inquiry link: footer link now uses `تواصل عبر واتساب`, matching the floating bubble.

Remaining mismatches are generated outside the owned files (book/card overlay links in `src/pages/Home.jsx` and category cards whose name includes the item count) and were reported, not guessed at.

## Header hardening

`public/_headers` now sets `Cross-Origin-Opener-Policy: same-origin` (no OAuth or popup flow depends on `window.opener`; all external links already use `rel="noreferrer noopener"`), raises HSTS to two years with `includeSubDomains`, adds `'self'` to `font-src` alongside `fonts.gstatic.com`, and caches `/fonts/*` immutably. `preload` was deliberately not added to HSTS because it is irreversible and requires owner approval.

Trusted Types (`require-trusted-types-for 'script'` plus a `trusted-types` policy) was evaluated but not enabled. The owned source has no `innerHTML`, `eval`, or `dangerouslySetInnerHTML`, and the page loads no third-party JavaScript, but the bundled React 18 DOM renderer assigns to `element.innerHTML` when writing children (`react-dom.production.min.js`) and has no built-in Trusted Types policy (`createTrustedTypesPolicy` is absent). Enforcing `require-trusted-types-for 'script'` today would therefore throw during rendering. It should be trialed on staging (CSP report-only first, then a policy or a React upgrade) before enabling.
