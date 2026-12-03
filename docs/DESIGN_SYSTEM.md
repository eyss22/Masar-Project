# MASAR | مسار — Unified Design System (`docs/DESIGN_SYSTEM.md`)

## 1. Visual Identity & Anti-Template Philosophy
MASAR follows an **Editorial Academic Folio** design language crafted specifically for bilingual university workspaces: calm warm-paper surfaces, crisp `1px` architectural hairlines, authoritative Oxford Navy primary actions, tabular numeral discipline, and zero cartoon mascots or decorative AI clichés.

## 2. Color Tokens (60-30-10 Discipline)
| Token | Hex | Role |
|---|---|---|
| `--masar-bg` | `#FAF9F6` | Dominant warm academic paper canvas (60%) |
| `--masar-surface` | `#FFFFFF` | Primary crisp sheet containers (30%) |
| `--masar-surface-subtle` | `#F3F1EC` | Segmented tracks & recessed table headers |
| `--masar-border` | `#E5E2DC` | Structural `1px` hairline dividers & sheet borders |
| `--masar-ink` | `#18181B` | Primary charcoal ink |
| `--masar-muted` | `#52525B` | Secondary labels & body metadata |
| `--masar-primary` | `#1E3A5F` | Deep Oxford Navy primary actions & focus rings (10% accent) |
| `--masar-secondary` | `#1B5E4B` | Scholarly Forest positive completion & academic guidance |
| `--masar-accent` | `#B45309` | Warm Amber streak & warning notices |
| `--masar-danger` | `#991B1B` | Crimson errors & priority alerts |

## 3. Typography & Directionality
- **Display & Headings**: `Readex Pro` (`500`, `600`, `700`) with `text-wrap: balance`.
- **Arabic Body (RTL default)**: `IBM Plex Sans Arabic` (`400`–`700`, `line-height: 1.65`).
- **English Body (LTR)**: `Manrope` (`400`–`700`, `line-height: 1.58`).
- **Codes & IDs**: `IBM Plex Mono` (`.font-code`), strictly reserved for course codes, TOTP tokens, and tabular numeric blocks.
- **Tabular Figures**: `.font-tabular` (`font-variant-numeric: tabular-nums`) keeps numeric alignment crisp without distorting Arabic word shapes.

## 4. Shared Primitives & Navigation Contract
- **React Primitives** (`src/components/ui/DesignSystem.tsx`): `MasarBrandMark`, `PageHeader`, `Surface`, `SegmentedControl`, `SubtleBanner`, `LoadingSkeleton`, `ErrorState`, `EmptyState`.
- **Navigation Shell** (`src/components/LayoutShell.tsx` and `php-xampp/app/Views/layouts/app.php`): Single unified collapsible **Hamburger Sidebar Drawer** across desktop and mobile — strictly **no** bottom mobile navigation bar.
- **XAMPP CSS Tokens**: Mirrored in `php-xampp/public/assets/css/masar-ds.css`.
