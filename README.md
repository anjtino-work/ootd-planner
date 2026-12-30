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

## OpenAI integration
- Authenticated server route for AI wardrobe image recognition and automatic category/color/name suggestions.
- Authenticated virtual try-on route using reference images, the character profile, and OpenAI image generation.
- Generated previews are saved to the user's private Supabase wardrobe storage.
- Add `OPENAI_API_KEY` to Vercel as a server-only environment variable; do not use a `NEXT_PUBLIC_` prefix.
- AI features require an active OpenAI API account with billing enabled. Image generation may also require organization verification.

## Deployment
Import this repository into Vercel, add the two environment variables from `.env.example`, and deploy. Keep all provider secrets server-side; never commit `.env.local`.
