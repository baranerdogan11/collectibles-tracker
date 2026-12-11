# Deploying the database and the API

Two free services, set up once by hand. Passwords and connection strings never go in the repo or in chat:
only in GitHub secrets and Vercel environment variables.

## 1. Supabase (the database)

1. supabase.com → New project → name `collectibles-tracker`, region **US East**, a strong database password
   (keep it in your password manager).
2. Project → **Connect** shows the connection strings. You need two of them:
   - **Session pooler** (port 5432), for the nightly publish. GitHub's runners only speak IPv4, and Supabase's
     direct address is IPv6, so the pooler is the way in.
   - **Transaction pooler** (port 6543), for the API. Vercel starts many short-lived copies of the API, and this
     pooler lets them share a few real connections.
3. GitHub → repo → Settings → Secrets and variables → Actions → New secret `SUPABASE_DB_URL` = the **session
   pooler** string, with your password filled in.

The next nightly update creates the tables (`migrations/`) and publishes. To publish straight away, run the
**update** workflow by hand from the Actions tab. Its summary shows the row counts and the database size.

## 2. Vercel (the API)

1. vercel.com → Add New → Project → import `collectibles-tracker`. Vercel recognises FastAPI and reads
   `pyproject.toml` (`entrypoint = "api.app:app"`) and `requirements.txt` (the API's two packages only).
2. Before the first deploy: Environment Variables → `SUPABASE_DB_URL` = the **transaction pooler** string.
3. Deploy. Then check it end to end:

   ```
   python scripts/smoke.py https://<your-project>.vercel.app
   ```

4. GitHub → Settings → Secrets and variables → Actions → **Variables** → `API_URL` = the Vercel address. After
   each nightly publish, the update run then checks the live API and shows the result in its summary. The
   **smoke** workflow runs the same check by hand.

Every push to `main` redeploys, and every PR gets its own preview address.

**Plan note:** Vercel's free Hobby plan is for non-commercial use. That's fine while nobody pays. Before
Feature 8 (paid plans) the API moves to Vercel Pro or another host.

## Why the requirements are split

`requirements.txt` holds only what the API needs (FastAPI, psycopg: about 23 MB), because Vercel installs
whatever it lists. The pipeline's heavy packages (pandas, DuckDB, LightGBM) are in `requirements-pipeline.txt`,
which GitHub Actions installs. `vercel.json` also leaves `ct/`, `tests/`, `docs/` and the data out of the
deploy, and a test checks that the API never imports pipeline code.
