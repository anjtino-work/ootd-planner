# THE LOOKBOOK

A mobile-first personal wardrobe and outfit planner built with Next.js, TypeScript, Tailwind CSS and Supabase.

## Supabase project
- URL: https://vfemeambyfhuimdvmbuh.supabase.co
- Migration: `lookbook_wardrobe_foundation`
- Private Storage bucket: `wardrobe`

## Run locally
1. Install Node.js 20.9+.
2. Copy `.env.example` to `.env.local`.
3. Add the Supabase publishable key from Project Settings → API Keys.
4. Run `npm install`, then `npm run dev`.
5. Open http://localhost:3000.

## Implemented foundation
- Email/password Supabase authentication.
- User-isolated wardrobe records with RLS.
- Private image uploads (multi-file, 10 MB each) and signed image URLs.
- Seven wardrobe categories and independent item selection.
- Saved looks and outfit reopening.
- Date-based outfit planning.
- Favorites, search and deletion.

## Not yet enabled
AI garment cutout/ghost-mannequin processing and consistent character outfit rendering require a selected image-generation provider and server-side credentials. The UI explicitly labels this as in development rather than pretending the feature works.

## Deployment
Import this repository into Vercel, add the two environment variables from `.env.example`, and deploy. Keep all provider secrets server-side; never commit `.env.local`.
