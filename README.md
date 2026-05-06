# Falgout 2026 — Deploy Guide

Real-time fishing trip app for May 13-16, 2026 out of Falgout Marina. Live catch logging with photos, leaderboard, group chat, polls, and full trip info — all syncing instantly across the crew.

This guide takes you from zero to a live URL your buddies can use. **~30 minutes.**

---

## What's in the app

- **Trip / Plan / Spots / Gear** — everything about the trip
- **Catch Log + Leaderboard** — log fish with photos, see who's winning by angler, by day, by biggest fish
- **Polls** — anyone can create polls (Pelto or Mechant?, dinner choice, etc.) — votes update live
- **Crew Chat** — group chat that syncs in real time, unread badges show on the tab
- **Skunk alerts** — playful nudges if no one's caught anything in a while

---

## What you need

- GitHub account (free) — [github.com/signup](https://github.com/signup)
- Supabase account (free) — [supabase.com](https://supabase.com)
- Vercel account (free) — [vercel.com](https://vercel.com)

All on free tiers — your trip will easily fit.

---

## Step 1 — Create your Supabase project (10 min)

1. Sign up at [supabase.com](https://supabase.com) (use GitHub for fastest signup)
2. Click **"New project"**
3. Name: `falgout-2026` · Region: **South Carolina (us-east-1)** · Generate password and **save it somewhere**
4. Click **"Create new project"** — wait ~2 min

### 1a. Set up the database

1. Left sidebar → **SQL Editor** (`</>` icon)
2. **"New Query"**
3. Open `supabase-setup.sql` from this project, paste the **entire contents**
4. Click **"Run"**
5. You'll see "Success. No rows returned." — you're good

This creates four tables: `catches`, `polls`, `poll_votes`, `messages` — all with real-time replication enabled.

### 1b. Grab your API keys

1. Left sidebar → **Settings** (gear icon, bottom)
2. Click **"API"**
3. Copy two values:
   - **Project URL** (looks like `https://abcdefgh.supabase.co`)
   - **anon public** key (long string starting with `eyJ...`)

You'll paste these into Vercel in step 3.

---

## Step 2 — Push code to GitHub (10 min)

### Easiest path: GitHub web uploader

1. Go to [github.com/new](https://github.com/new)
2. Repository name: `falgout-2026` · keep it **Public** · don't add any of the auto-generated files
3. Click **"Create repository"**
4. On the next page click **"uploading an existing file"**
5. Drag in everything from the `falgout-app` folder **except** `node_modules` and `dist` (those should already be excluded by `.gitignore`, but skip them anyway). Make sure you include hidden files: `.gitignore`, `.env.example`
6. Commit message: "Initial commit" → **Commit changes**

### Or with git command line

```bash
cd falgout-app
git init
git add .
git commit -m "Initial commit"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/falgout-2026.git
git push -u origin main
```

---

## Step 3 — Deploy to Vercel (10 min)

1. Sign up at [vercel.com](https://vercel.com) **with GitHub** (smoothest)
2. Dashboard → **"Add New..."** → **"Project"**
3. Find your `falgout-2026` repo → **"Import"**
4. Configure:
   - **Framework Preset:** Vite (should auto-detect)
   - **Root Directory:** leave default
   - **Build settings:** leave default
5. **Environment Variables** — most important step:
   - `VITE_SUPABASE_URL` → your Supabase Project URL
   - `VITE_SUPABASE_ANON_KEY` → your Supabase anon public key
6. Click **"Deploy"** → wait ~2 min

You'll get a URL like `falgout-2026.vercel.app`. **That's the app.**

---

## Step 4 — Test it

1. Open URL on your phone
2. Enter your name
3. **Log tab → LOG A CATCH** → submit a test fish — should appear instantly on Home & Leaderboard
4. **Polls tab → CREATE POLL** → make a test poll → vote on it → results update immediately
5. **Chat tab** → send a test message
6. Open the URL in a second browser/incognito under a different name → log a catch / vote / send a message → both windows update **instantly with no refresh**

If both windows update without refreshing, real-time sync is working.

---

## Step 5 — Share with the crew

Just send them the Vercel URL. Each person:
1. Opens it on their phone
2. Enters their name (saves so they don't re-enter)
3. **Adds to home screen:**
   - **iOS Safari:** Share → Add to Home Screen
   - **Android Chrome:** ⋮ menu → Add to Home Screen

Now it's an icon on their phone with the 🎣 logo.

### Important note about notifications

This is a web app, not a native app, so **push notifications when the app is closed don't work reliably** (especially on iOS). The crew will see chat messages, new polls, and new catches **only when they have the app open**. Unread badges appear on the Chat and Polls tabs once they reopen the app.

For a fishing trip where everyone has it on their phone all weekend, this is fine. If you want true push notifications, that's a bigger project.

---

## Custom domain (optional, $10-15/year)

For `falgout2026.com` instead of `falgout-2026.vercel.app`:

1. Buy domain at [namecheap.com](https://namecheap.com) or [cloudflare.com](https://cloudflare.com)
2. Vercel: Project → Settings → Domains → Add → enter your domain → follow DNS instructions

---

## Troubleshooting

**"Catches/messages/polls not syncing across devices"**
- Browser console (F12 desktop) → look for errors
- Most common: env vars wrong. Vercel → Settings → Environment Variables → verify both → **redeploy** (Deployments → ⋯ → Redeploy)

**"App says CONNECTING but never goes LIVE"**
- Real-time replication didn't enable on a table. Re-run `supabase-setup.sql` in the SQL Editor — it's safe to run multiple times.
- Or manually: Supabase → Database → Replication → make sure all 4 tables (`catches`, `polls`, `poll_votes`, `messages`) are toggled ON for `supabase_realtime`

**"Photo upload fails"**
- Photos auto-compress, but a really huge image could exceed row limits
- Workaround: log catch without photo

**"How much will this cost?"**
- $0 for a fishing trip with 5 people. Supabase free tier (500 MB DB, unlimited API, 2 GB bandwidth) and Vercel free tier (100 GB bandwidth/mo) easily cover this.

**"Forgot Supabase keys"**
- Supabase dashboard → Settings → API → they're always there

---

## After the trip

The catch log, polls, and messages persist forever. To export:

```sql
-- In Supabase SQL Editor
SELECT * FROM catches ORDER BY timestamp;
SELECT * FROM messages ORDER BY created_at;
SELECT polls.*, poll_votes.voter, poll_votes.option_index FROM polls LEFT JOIN poll_votes ON polls.id = poll_votes.poll_id;
```

Click **"Export"** → CSV.

Tight lines.
