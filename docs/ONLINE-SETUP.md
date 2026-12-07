# PurpleOS Online — setup (once, about 10 minutes)

PurpleOS profiles, moderated avatars/banners, linked accounts and chess with friends run on a free
[Supabase](https://supabase.com) project. You create the project; PurpleOS only ever uses its public
**anon** key, and the database rules in `supabase/setup.sql` decide what each user may do.

## 1. Create the project
1. Open https://supabase.com → **Start your project** → sign in (GitHub works).
2. **New project**: name `PurpleOS`, set a database password (keep it), region close to you (e.g. *Central EU (Frankfurt)*), Free plan.
3. Wait until the project is ready (~1–2 min).

## 2. Create the tables and rules
1. Left menu → **SQL Editor** → **New query**.
2. Paste the whole content of `supabase/setup.sql` → **Run**. It should end with “Success. No rows returned”.
3. Already ran an older `setup.sql`? Run `supabase/update-social.sql` and then `supabase/update-followers.sql` the same way (friends, messages, posts, flags, TikTok, followers, moderated descriptions).

## 3. Login settings
In **Authentication**:
1. **Sign In / Providers → Email**: enabled (default). For testing you may switch **Confirm email** off; with it on, new users click a link in their email first.
2. **Sign In / Providers**: turn on **Allow manual linking** (needed to link Discord to an account).
3. **URL Configuration → Redirect URLs** → **Add URL**: `http://127.0.0.1:53682/**`

## 4. Discord (verified link with a ✓)
1. Open https://discord.com/developers/applications → **New Application** → name `PurpleOS`.
2. **OAuth2** → copy the **Client ID**; **Reset Secret** → copy the **Client Secret**.
3. **OAuth2 → Redirects → Add Redirect**: `https://<your-project>.supabase.co/auth/v1/callback` → **Save Changes**.
4. Back in Supabase: **Authentication → Sign In / Providers → Discord** → enable, paste Client ID and Client Secret → **Save**.

## 5. Connect PurpleOS
1. Supabase → **Project Settings → API** (or **Data API / API Keys**): copy the **Project URL** and the **anon public** key.
   Never use the `service_role` key in PurpleOS.
2. PurpleOS → **Profile** → paste both → **Connect**.
   To ship them inside the exe for everyone, put them into `src/main/cloud-config.json` and rebuild (`npm run dist`).

## 6. Become the owner
1. PurpleOS → **Profile → Create account** with the nickname **PurpleDev**.
2. Supabase → **SQL Editor** → run:
   ```sql
   update public.profiles set role = 'owner' where lower(nickname) = 'purpledev';
   ```
3. Restart PurpleOS (or sign out and in): your profile shows **Owner/Developer** and the **Moderation** page appears in the left menu.
   As the owner you can make other players moderators from the Moderation page.

## How moderation works
- A new avatar or banner is uploaded to a private folder only the user and moderators can see.
- Moderators approve or reject it on the **Moderation** page (with a reason the user sees).
- Only approved pictures are published and shown on profiles. Users can’t approve their own pictures
  (moderators included): approval goes through a database function that only moderators may call.
