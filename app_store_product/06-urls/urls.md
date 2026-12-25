# Required URLs — tasks t09, t31

App Store Connect refuses to submit without a live Privacy Policy URL, and
Guideline 1.2 wants published support contact. Both pages exist in this repo and
are generated from one source (`legal-text.json`) by `npm run legal`, which
`npm run build:web` runs on every build.

## The URLs

| Field in App Store Connect | URL | Required |
| --- | --- | --- |
| **Privacy Policy URL** | `https://betta.weinsteinben2.workers.dev/legal/privacy` | **Yes** |
| **Support URL** | `https://betta.weinsteinben2.workers.dev/legal/support` | **Yes** |
| Marketing URL | `https://betta.weinsteinben2.workers.dev` | Optional |

**No `.html`.** This table used to carry the extension and that was wrong:
Cloudflare's static-asset handling drops it, so `/legal/privacy.html` answers
**307** and redirects to `/legal/privacy`. The redirect is harmless in a browser,
but there is no reason to hand Apple a URL whose first response is a redirect
when the direct one is shorter. Measured 2026-12-25.

The terms are also published, at `/legal/terms`. Apple does not ask for a
EULA URL unless you use a custom one — the terms double as the EULA and are
bundled in the app, so there is nothing to supply.

## Verified — t09 is **done**

**Fetched from the production origin on 2026-12-25**, which is the check this
file used to leave open:

| URL | Status | Title |
| --- | --- | --- |
| `/legal/privacy` | **200** | Privacy Policy — Betta |
| `/legal/support` | **200** | Support — Betta |
| `/legal/terms` | **200** | Terms of Service — Betta |

Also confirmed on the live pages, not just the generator: **no `{{placeholder}}`
survived**, the real support address is substituted, and there is **no external
script, stylesheet or image** on any of the three. A legal page that fails to
render because an asset did not load is a legal page that is not published —
hence that last check.

Nothing is left to do here but paste them.

## The branch warning that used to be here is resolved

This section used to warn that the production Worker builds from `main` while
`main` was **25 commits behind `dev`**, so the legal pages at those URLs might
be stale or missing.

`dev` has since been merged — as of 2026-12-25 `main` contains everything `dev`
does — and the pages were fetched from the production origin above. The preview
URLs this file offered as a workaround are gone with the branch, which is
exactly why it said never to paste one into App Store Connect.

**The rule that outlives the warning:** do not submit with a Privacy Policy URL
that 404s. It is an immediate rejection and it costs a whole review cycle for
nothing. Re-open the two URLs the day you submit.
