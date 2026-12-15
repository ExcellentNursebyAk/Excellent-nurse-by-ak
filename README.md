# Excellent Nurse by AK

A public nursing study-resource library built with React, Vite and Supabase. Students can browse and download materials. Only users assigned the `admin` role can upload or delete materials.

## Supabase setup
1. Create a Supabase project.
2. Open SQL Editor, create a new query, paste all of `supabase/schema.sql`, and run it.
3. In Authentication settings, enable Email sign-in.
4. In Authentication > Users, create your administrator account.
5. Copy that user's UUID, then run this SQL (replace the placeholder):

```sql
insert into public.profiles (id, role)
values ('YOUR_ADMIN_USER_UUID', 'admin')
on conflict (id) do update set role = 'admin';
```

6. Copy your Supabase Project URL and anon/publishable key from Project Settings / API settings. Never use the service-role or secret key in this website.

## Run locally
Create `.env` in the project root using `.env.example` as a guide, then set the two values:

```env
VITE_SUPABASE_URL=your_project_url
VITE_SUPABASE_ANON_KEY=your_anon_or_publishable_key
```

Then run:

```bash
npm install
npm run dev
```

## Publish free with Netlify
1. Push this project to a GitHub repository.
2. In Netlify, add a new site by importing the GitHub repository.
3. Build command: `npm run build`; publish directory: `dist`.
4. In Netlify site environment variables, add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` with your values.
5. Deploy the site. If you change environment variables later, trigger a new deploy.

The Supabase public read policies let visitors browse and download. Admin-only policies protect uploads and deletions. Keep your administrator password private.
