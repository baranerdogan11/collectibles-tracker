# Deploying the database, the API and the app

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

## 3. Vercel (the app)

The app in `web/` is a second Vercel project made from the **same** GitHub repo. The API project (section 2)
keeps building from the repo's top folder; this one builds only from `web/`. Both are free on the Hobby plan.

Do this once, on a computer (the dashboard is easier on a big screen). It takes about 5 minutes.

1. Open **vercel.com** and log in with GitHub as before. You land on your **Overview** page, where you can
   already see the API project (`collectibles-tracker`).
2. Top right, click the black **Add New…** button, then **Project** in the small menu.
3. The page **"Let's build something new"** opens. On the left, under **Import Git Repository**, find
   `collectibles-tracker` and click its **Import** button. (If it isn't listed, click **Adjust GitHub App
   Permissions** and tick the repo.) Importing the same repo a second time is fine.
4. The **"New Project"** form opens. Fill it in from top to bottom:
   - **Project Name**: type `collectibles-tracker-app`. This becomes the address, e.g.
     `collectibles-tracker-app.vercel.app`. If Vercel says the name is taken, add something like `-baran`.
   - **Framework Preset**: leave it on whatever it shows for now; it switches to **Next.js** after the next step.
   - **Root Directory**: it shows `./`. Click **Edit** next to it. A small window lists the repo's folders:
     click **web** (the radio dot next to it), then **Continue**. The field now shows `web`, and
     **Framework Preset** should now say **Next.js**. If it doesn't, pick **Next.js** from that list.
   - **Build and Output Settings**: don't open it. The defaults (`npm run build`, Node from `package.json`) are right.
   - **Environment Variables**: click it to open. In **Key** type `NEXT_PUBLIC_API_URL`. In **Value** paste
     `https://collectibles-tracker-alpha.vercel.app` (no slash at the end). Click **Add**. It appears in a list
     under the boxes.
5. Click the big **Deploy** button at the bottom. A build log scrolls past; it takes 1 to 3 minutes.
6. When you see **"Congratulations!"**, click **Continue to Dashboard**. On the project's **Overview** page,
   look for **Domains**: it shows the short address, `collectibles-tracker-app.vercel.app` (your project
   name + `.vercel.app`). Click it to open the app, and copy that short address. Don't use an address with a
   random code in it (like `collectibles-tracker-app-a1b2c3-baran.vercel.app`): that one belongs to a single
   deploy and asks for a Vercel login, so the live check would fail on it.
7. Tell GitHub the address, so the live check knows where to look: github.com → the repo → **Settings** (tab
   at the top) → in the left menu **Secrets and variables** → **Actions** → the **Variables** tab → **New
   repository variable** → Name `APP_URL`, Value the address you copied (e.g.
   `https://collectibles-tracker-app.vercel.app`) → **Add variable**.
8. Run the live check: the repo → **Actions** tab → in the left list **Web smoke** → **Run workflow** (grey
   button on the right) → **Run workflow** (green). After about 3 minutes a green tick means the whole reader's
   journey works on the live app. A red cross: open it and send the run's link in the project thread.
   One known red: until the nightly **Update data** run has filled the exchange rates, prices stay in dollars,
   so the "back shows £" step fails. Run it again the morning after; that's not an app bug.
9. On your phone, open the address. Android (Chrome): menu ⋮ → **Install app**. iPhone (Safari): Share →
   **Add to Home Screen**. The app opens full screen from its icon.

From now on every push to `main` updates both projects, and each PR gets a preview address for each.

### If the app shows error cards but the API works

The app's server asks the API for data (both run on Vercel). Vercel's default firewall lets that through, and
GitHub's runners reach the API the same way every night, so no change should be needed. If Home and Movers
show "Something went wrong" while `https://collectibles-tracker-alpha.vercel.app/health` opens fine in your
browser, the API project is challenging the app's requests:

1. vercel.com → the **API** project (`collectibles-tracker`) → **Firewall** tab.
2. If the top shows **Attack Challenge Mode: On** (or "Under attack" mode), turn it **Off**.
3. Under **Bot Protection** / **Bot Management**, set it to **Off** or **Log** rather than **Challenge**.
   The API is read-only public data, so challenging bots protects nothing here.
4. Run **Web smoke** again.

## Why the requirements are split

`requirements.txt` holds only what the API needs (FastAPI, psycopg: about 23 MB), because Vercel installs
whatever it lists. The pipeline's heavy packages (pandas, DuckDB, LightGBM) are in `requirements-pipeline.txt`,
which GitHub Actions installs. `vercel.json` also leaves `ct/`, `tests/`, `docs/` and the data out of the
deploy, and a test checks that the API never imports pipeline code.
