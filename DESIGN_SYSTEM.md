# SDK design system

## Approved visual reference
Use the user's second attached website image as the visual target. Extend existing components, Tailwind tokens and layouts. Do not adopt a new design system. Carry the same surfaces, typography, borders and navigation treatment across public pages, member portal and staff dashboard.

## Brand tokens
- Saltire blue: `#0065BD`; white: `#FFFFFF`; black: `#0A0A0A`.
- Navy: `#0B1628`; light grey: `#F1F5F9`.
- Deep navy backgrounds, blue gradient panel headings, fine bright blue outlines, restrained glow, angular racing details.
- Existing Eurostile/extended display stack for bold motorsport headings; use system fallbacks until licensed font files are provided. Body copy uses the existing Segoe UI/system stack.

## Official assets
Retain original files in `apps/website/public/brand`. Use the official primary outline logo for public header/footer, secondary logo for dashboard identity, and social thumbnail for favicon. Do not redraw, distort or replace logos. Keep their aspect ratios.

Use the animated Scottish Saltire hero with readable dark shading behind text. No kart photography as hero backgrounds. Respect reduced motion and provide a static Saltire fallback when WebGL is unavailable.

Pride of Scotland tartan is an accent, not a full-page background. The official texture is currently missing. Place the authorised file at `apps/website/public/brand/pride-of-scotland-tartan.jpg`. Enable it by setting `--sdk-tartan-image: url("/brand/pride-of-scotland-tartan.jpg")` in the existing theme. Until then retain the explicitly documented blue/black/white stripe fallback; do not present invented tartan as official.

## Layout and accessibility
Wide desktop navigation with mobile menu; compact hero with prominent Join SDK and Discord sign-in actions; four benefit items; paired events and announcement panels. Keep demo labels visible. Reflow panels and actions on narrow screens with no page-level horizontal scrolling. Dashboards keep existing navigation, permission-based visibility, forms, tables and statuses. Status meaning must include text, not colour alone. Maintain visible keyboard focus, readable contrast and visual communication.

## Footer
Use a dynamic year: `© {year} Scotland Deaf Karting (SDK). All rights reserved.`
Use: `Designed & Developed by REV Creative Developer.` Link the developer name to `https://revcreativedeveloper.com`. Preserve legal and social navigation; official social destinations still need confirmation.
