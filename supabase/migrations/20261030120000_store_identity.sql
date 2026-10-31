-- Backlog 31 — store identity lives in storefront_content.brand.
--
-- Existing brand rows only carried the wordmark and colours. The identity now
-- also owns the SEO copy, icons and legal/business details, edited per library
-- in Admin → Settings.
--
-- This migration is intentionally non-destructive and brand-neutral:
--   * it fills in the new keys with empty/neutral defaults,
--   * it keeps every value the library already saved,
--   * it never inserts another library's name or description.
--
-- A database with no brand row stays "not configured" until its owner fills
-- the identity form, so a fresh client never inherits koutobi branding.

update public.storefront_content
set content = '{
  "site_name": "",
  "title_suffix": "",
  "logo_url": "",
  "logo_mark": "",
  "logo_name": "",
  "logo_suffix": "",
  "meta_description": "",
  "og_image_url": "",
  "favicon_url": "",
  "apple_touch_icon_url": "",
  "icon_192_url": "",
  "icon_512_url": "",
  "maskable_512_url": "",
  "contact_email": "",
  "legal_name": "",
  "ice": "",
  "tax_id": "",
  "address": "",
  "city": "",
  "opening_hours": "",
  "map_url": "",
  "socials": [],
  "primary_color": "#35724e",
  "primary_dark": "#2b5c40",
  "primary_darker": "#234b35",
  "primary_light": "#e8f2ec",
  "primary_pale": "#f4f9f5"
}'::jsonb || content
where key = 'brand';

-- Backfill the display name from the wordmark the library already had, so the
-- admin form opens with a sensible value. The description still has to be
-- written by the owner (the storefront gate requires it).
update public.storefront_content
set content = content || jsonb_build_object(
  'site_name',
  btrim(concat_ws(' ', content->>'logo_name', content->>'logo_suffix'))
)
where key = 'brand'
  and coalesce(btrim(content->>'site_name'), '') = ''
  and btrim(concat_ws(' ', content->>'logo_name', content->>'logo_suffix')) <> '';

-- The brand row is part of the public storefront, never an admin-only draft.
update public.storefront_content
set visible = true
where key = 'brand';
