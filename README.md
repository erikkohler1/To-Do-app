# Tasks — a personal task tracker

A phone-first task tracker you can install on your iPhone's Home Screen.

- **Today** — every unfinished task, grouped by Personal / Work/School and your folders (as deep as you like), sorted High → Medium → Low, with time totals per folder.
- **Calendar** — Week / Month / Year views in the style of Google Calendar. Tasks without a date show on today and move along each day until you complete them; then they stay, crossed out, on the day you finished.
- **Focus** — a countdown or Pomodoro timer with calm landscape backgrounds; it tracks how long you actually spent on each task.
- **Settings** — manage folders, switch light/dark mode, sign out.
- **Forced-high rule** — anything not done and due today, tomorrow, or earlier always shows as High. If you mark the date as a "do" date (the day you plan to do it) instead of a "due" date, it only becomes High on the day itself (your own pick comes back if you move the date later). Overdue tasks get a red "Overdue" tag.
- **Repeating tasks** — a task with a do date can repeat every so many days or weeks. It is High on that day until you check it off, then goes back to the priority you picked until the next time.

Built with React + TypeScript + Vite + Tailwind CSS. Supabase handles sign-in, the database and file storage. Vercel hosts it.

---

## Contents

1. [Install and run it on your Mac](#1-install-and-run-it-on-your-mac)
2. [Create the Supabase project](#2-create-the-supabase-project)
3. [Run the database SQL](#3-run-the-database-sql)
4. [Turn on email sign-in](#4-turn-on-email-sign-in)
5. [Fill in `.env.local`](#5-fill-in-envlocal)
6. [Push the code to GitHub](#6-push-the-code-to-github)
7. [Deploy on Vercel](#7-deploy-on-vercel)
8. [Tell Supabase about your Vercel address](#8-tell-supabase-about-your-vercel-address)
9. [Install it on your iPhone](#9-install-it-on-your-iphone)
10. [Good to know (free-plan limits, iPhone notes)](#10-good-to-know)
11. [Everyday commands](#11-everyday-commands)
12. [Troubleshooting](#12-troubleshooting)

---

## 1. Install and run it on your Mac

**You need Node.js 22 or newer.** Check by opening the **Terminal** app and typing:

```bash
node -v
```

If it says `command not found` or a version lower than `v22`, download the "LTS" installer from <https://nodejs.org>, run it, then close and reopen Terminal.

Then go to the project folder. The folder name has a space in it, so keep the quotes:

```bash
cd ~/Documents/"TO DO-app"
```

Install the project's building blocks (only needed once, and again if `package.json` changes):

```bash
npm install
```

Start the app:

```bash
npm run dev
```

Open <http://localhost:5173> in your browser. Until you finish steps 2–5 you'll see an **"Almost there"** page — that's expected. To stop the app, click in Terminal and press **Control + C**.

---

## 2. Create the Supabase project

1. Go to <https://supabase.com> and click **Start your project**. Sign up (signing in with GitHub is easiest).
2. Click **New project**.
3. Choose your organization, then fill in:
   - **Project name:** `tasks` (anything you like)
   - **Database password:** click **Generate a password** and save it in your password manager. (The app never needs it, but you may want it later.)
   - **Region:** the one closest to you.
4. Click **Create new project** and wait a minute or two until the dashboard says it's ready.

---

## 3. Run the database SQL

This creates all the tables, the security rules (so each person only sees their own data), and the private file storage.

1. In your Supabase project, click **SQL Editor** in the left sidebar.
2. Click **+ New query** (or the **+** tab).
3. On your Mac, open the file `supabase/migrations/20261208000000_initial_schema.sql` (in VS Code or TextEdit), select everything (**Command + A**), and copy it (**Command + C**).
4. Paste it into the Supabase SQL Editor (**Command + V**).
5. Click **Run** (bottom right). You should see **"Success. No rows returned"**.
   - If Supabase shows a warning about "destructive operations", that's because the file removes and recreates its own security rules so it's safe to run again. Click **Run this query**.
6. Do the same with `supabase/migrations/20261213000000_do_dates.sql`, and then with `supabase/migrations/20261218000000_repeating_tasks.sql` (new query → paste → Run).
7. Check it worked:
   - **Table Editor** should list `focus_entries`, `folders`, `task_files` and `tasks`.
   - **Storage** should show a bucket called `task-files` marked **Private**.

---

## 4. Turn on email sign-in

1. In Supabase, click **Authentication** in the left sidebar.
2. Go to **Sign In / Providers** (on older dashboards: **Providers**). Make sure **Email** is turned **on**.
3. **Confirm email** (inside the Email settings):
   - **On** (the default, recommended): after signing up you get an email with a link to click before you can sign in.
   - **Off**: you're signed in straight away after signing up. Handy for a personal app.
   - Click **Save** if you changed anything.
4. Go to **Authentication → URL Configuration**:
   - **Site URL:** `http://localhost:5173` for now (you'll change it in step 8).
   - Under **Redirect URLs**, click **Add URL** and add `http://localhost:5173/**`, then save.

> Supabase's built-in email service only sends a few emails per hour. That's fine for one person. If emails stop arriving, wait an hour, check your spam folder, or set up your own email provider under **Authentication → Emails → SMTP Settings**.

---

## 5. Fill in `.env.local`

This file holds the two values that connect the app to your Supabase project. It stays on your Mac — it is listed in `.gitignore`, so it never gets uploaded to GitHub.

1. In Terminal (in the project folder), make your own copy of the example file:

   ```bash
   cp .env.example .env.local
   ```

2. Open `.env.local` in a text editor:

   ```bash
   open -e .env.local
   ```

3. In Supabase, click the **Connect** button at the top of your project (or go to **Project Settings → Data API**) and copy the **Project URL**. It looks like `https://abcdefghijkl.supabase.co`. Paste it after `VITE_SUPABASE_URL=`.
4. Go to **Project Settings → API Keys** and copy the **Publishable key** (starts with `sb_publishable_`) — or, on the "Legacy API keys" tab, the **anon public** key (a long text starting with `eyJ`). Either one works. Paste it after `VITE_SUPABASE_ANON_KEY=`.

   ⚠️ **Never** use the **secret** key or the **service_role** key. Those bypass all security rules and must never be in a web app.

5. Save the file. It should look like this (with your values):

   ```
   VITE_SUPABASE_URL=https://abcdefghijkl.supabase.co
   VITE_SUPABASE_ANON_KEY=sb_publishable_xxxxxxxxxxxxxxxxxxxx
   ```

6. Restart the app: in Terminal press **Control + C**, then run `npm run dev` again.
7. Open <http://localhost:5173>, click **Create an account**, and sign up. If "Confirm email" is on, click the link in the email, come back, and sign in.

---

## 6. Push the code to GitHub

1. Go to <https://github.com> and sign in (or create a free account).
2. Click the **+** in the top right → **New repository**.
3. **Repository name:** `tasks` (anything). Choose **Private**. **Don't** tick "Add a README", ".gitignore" or "license" — the project already has them.
4. Click **Create repository**. GitHub shows a page with a web address like `https://github.com/YOUR-NAME/tasks.git`. Copy it.
5. In Terminal (in the project folder), run these one at a time, using your own address in the first one:

   ```bash
   git remote add origin https://github.com/YOUR-NAME/tasks.git
   ```

   ```bash
   git push -u origin main
   ```

6. The first time, your Mac may ask you to sign in to GitHub. If it asks for a **password**, GitHub no longer accepts your account password there: the easiest fix is to install GitHub's helper with `brew install gh` (needs [Homebrew](https://brew.sh)) and run `gh auth login`, or use the free [GitHub Desktop](https://desktop.github.com) app and choose **File → Add Local Repository**, then **Publish repository**.

Later, after you change something: `git add -A`, then `git commit -m "Describe the change"`, then `git push`. Vercel redeploys automatically.

---

## 7. Deploy on Vercel

1. Go to <https://vercel.com> and click **Sign Up** → **Continue with GitHub**.
2. On your dashboard click **Add New… → Project**.
3. Find your `tasks` repository and click **Import**. (If you don't see it, click **Adjust GitHub App Permissions** and give Vercel access to that repository.)
4. Vercel detects **Vite** automatically. Leave the build settings as they are.
5. Open **Environment Variables** and add both, exactly as in your `.env.local`:
   - Name `VITE_SUPABASE_URL` → Value: your Project URL
   - Name `VITE_SUPABASE_ANON_KEY` → Value: your publishable/anon key
6. Click **Deploy** and wait about a minute.
7. Click the preview picture or **Continue to Dashboard** → copy your address under **Domains**, e.g. `https://tasks-yourname.vercel.app`.

The included `vercel.json` makes refreshing on any page (like `/calendar`) work.

> Changed an environment variable later? Go to the project's **Deployments** tab → the **⋯** next to the latest one → **Redeploy**. Environment variables only take effect on a new deploy.

---

## 8. Tell Supabase about your Vercel address

Without this, sign-up confirmation and password-reset emails would link to `localhost`.

1. In Supabase: **Authentication → URL Configuration**.
2. **Site URL:** your Vercel address, e.g. `https://tasks-yourname.vercel.app`. Click **Save**.
3. **Redirect URLs → Add URL:** `https://tasks-yourname.vercel.app/**` (with `/**` at the end). Save. Keep the `http://localhost:5173/**` one too, so it still works on your Mac.

---

## 9. Install it on your iPhone

1. On your iPhone open **Safari** (it must be Safari) and go to your Vercel address.
2. Tap the **Share** button (the square with an arrow pointing up — at the bottom of the screen, or behind the **⋯** button on newer iOS).
3. Scroll down and tap **Add to Home Screen**. Make sure **Open as Web App** is on if you see it. Tap **Add**.
4. Open **Tasks** from your Home Screen and sign in.

Notes:

- The Home Screen app keeps its own sign-in, separate from Safari, so you sign in once more inside it.
- Email links (confirm email, reset password) open in Safari. After using one, go back to the Home Screen app and sign in there.
- The app updates itself: after a new deploy, close it fully (swipe it away in the app switcher) and open it again.

---

## 10. Good to know

- **File storage on the Supabase free plan:** 1 GB in total, and at most **50 MB per file**. The app checks file sizes before uploading and tells you if a file is too big.
- **Free Supabase projects pause** after about **a week with no activity**. If the app suddenly can't load, open your Supabase dashboard and click **Restore project**; your data is kept.
- **Keeping the screen awake** during a focus session uses the browser's Screen Wake Lock feature. In the iPhone Home Screen app it needs **iOS 18.4 or later**. On older versions the timer still works correctly; the screen may just turn off.
- **The focus timer is based on real clock times**, so it stays correct if you switch apps, lock the phone or refresh. Focus history that can't be saved (for example offline) is kept on the device and sent automatically later, without duplicates.
- **There is no sound or vibration** in the focus timer, on purpose.
- **Your data is private:** every table and the file bucket use Row Level Security, so each account can only ever see and change its own tasks, folders, files and focus history. Files are opened with links that expire after an hour.

---

## 11. Everyday commands

Run these in Terminal from the project folder.

| Command | What it does |
| --- | --- |
| `npm run dev` | Run the app on your Mac at <http://localhost:5173> |
| `npm test` | Run the automated tests |
| `npm run typecheck` | Check the TypeScript for mistakes |
| `npm run lint` | Check the code for common problems |
| `npm run build` | Make the production version (in `dist/`) |
| `npm run check` | All four checks above, in order |
| `npm run icons` | Re-create the app icons from `scripts/generate-icons.mjs` |

---

## 12. Troubleshooting

| What you see | What to do |
| --- | --- |
| "Almost there — the app isn't connected to Supabase yet" | `.env.local` is missing or wrong (step 5). Restart `npm run dev` after editing it. On Vercel: add the variables and redeploy (step 7). |
| "relation … does not exist" or "Could not find the table" | The SQL hasn't been run in this Supabase project (step 3). |
| No confirmation / reset email | Check spam; wait an hour (Supabase's free email limit); or turn **Confirm email** off (step 4). |
| The email link opens `localhost` | Update **Site URL** and **Redirect URLs** in Supabase (step 8). |
| "Can't reach the server" | Check your internet; if it persists, your free Supabase project may be paused — restore it in the dashboard. |
| A file won't upload | Files must be 50 MB or less; your 1 GB free storage may be full. |

---

## Project layout

```
supabase/migrations/   The database setup SQL (paste into the SQL Editor)
src/lib/               App logic: priorities, grouping, folders, calendar, focus timer, saving
src/lib/focus/         Focus timer engine, prefill math, save queue, stats
src/context/           Shared state: sign-in, data, focus session, theme
src/screens/           Today, Calendar, Focus, Settings, task screens, sign-in screens
src/components/        Reusable pieces: bottom bar, task rows, dialogs, timer, backgrounds
public/                Icons and the install manifest
scripts/               Icon generator and the service-worker template
```

Tests live next to the code they test (`*.test.ts` / `*.test.tsx`).
