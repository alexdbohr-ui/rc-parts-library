# RC parts library

Free 3D-printable parts for RC crawlers and bashers, checked against your truck, plus a Workshop that designs parts from measurements.

- The site is plain static files at the repo root. No build step. Vercel serves them as they are.
- `catalog.json` holds the trucks, parts and design ideas. Browsing works with no backend.
- Accounts, garages, photos, submissions and print requests live in Supabase (project `rc-parts-library`).
- `gen.js` holds the part templates, `meshio.js` reads and writes STL and 3MF, `workshop.js` is the Workshop tab.
- `supabase/migrations` is the database setup. `supabase/functions` holds the two server functions.
- `api/ping.js` runs once a day on Vercel so the free Supabase project stays awake.
- `.vercelignore` keeps `supabase/`, `tools/` and this file off the public site.
