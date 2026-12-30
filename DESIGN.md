# Invoice Desk: Design System

All styling lives in `frontend/src/styles.css` (plain CSS, no Tailwind). Tokens are CSS custom properties in `:root` (light, line 6) and `html.dark` (line 105). Line numbers below refer to that file unless stated otherwise.

## 1. Overview

- **Purpose:** internal tool where company staff upload an invoice, confirm their identity (WebAuthn or password), place their signature, and send. Each user has one signature, and a DNI (required to sign) and job title (optional) edited under "Mi perfil". The backend stamps the PDF and emails it to a fixed mailbox.
- **Users:** company staff who sign and send invoices.
- **Visual tone:** built from the Talca logo palette: logo red `#e2211c`, white and near-black, on a neutral light-gray canvas. Soft red glows in the background, rounded cards with a long soft shadow, Montserrat headings. Layout follows the company's HR portal. Light and dark themes.
- **Stack:** React + Vite + TypeScript, plain CSS, `lucide-react` icons, `@fontsource/montserrat` (600/700/800).

## 2. Design tokens

### Color

| Token | Light | Dark | Use |
|---|---|---|---|
| `--primary` | `#e2211c` (logo red) | same | Brand red: radio/range accent, stamp border, focus ring tint |
| `--primary-hover` | `#b81a16` | same | Hover and active for links and primary actions |
| `--primary-gradient` | `110deg #c41c17 → #e2211c` | same | Primary button, active nav item, brand mark, login bar |
| `--primary-gradient-hover` | `110deg #9e1612 → #b81a16` | same | Primary button hover |
| `--on-primary` | `#ffffff` | same | Text on red |
| `--accent-text` | `#c41c17` | `#ff6b66` | Red text: eyebrow, links, avatar, pressed toggle |
| `--canvas` | `#f5f5f5` | `#121212` | Page background, table header |
| `--surface` | `#ffffff` | `#1c1c1c` | Cards, sidebar, popovers |
| `--input-bg` | `#ffffff` | `#121212` | Inputs |
| `--paper-white` | `#ffffff` | same | Signature pad, signature thumbnails, PDF preview (always white so dark ink stays visible) |
| `--text` | `#1a1a1a` | `#f5f5f5` | Body text |
| `--text-muted` | `#666666` | `#b3b3b3` | Secondary text, placeholders, hints |
| `--border` | `#e5e5e5` | `#3a3a3a` | Card, table and divider borders (decorative) |
| `--border-input` | `#8a8a8a` | `#7a7a7a` | Input, outline button and dashed-box borders (3:1 non-text contrast) |
| `--success-bg` / `--success-text` | `#eaf8f1` / `#127a53` | `#183529` / `#83ddb8` | Sent, viewed, confirmed |
| `--warning-bg` / `--warning-text` | `#fff5df` / `#8a5a00` | `#493514` / `#f0c56c` | Pending |
| `--error-bg` / `--error-text` | `#fff0ef` / `#bd2929` | `#431d20` / `#ff979a` | Failed, validation errors |
| `--info-bg` / `--info-text` | `#eaf5fd` / `#1f6f9f` | `#17344a` / `#8dd2ff` | New, notices, photo badge |
| `--danger-solid` / `--danger-solid-hover` | `#bd2929` / `#9a1f1f` | same | Destructive button (white text) |
| `--disabled-bg` / `--disabled-text` | `#ececec` / `#8c8c8c` | `#2e2e2e` / `#808080` | Disabled controls |
| `--focus-border` | `#ec7a76` | same | Input border on focus |
| `--focus-ring` | `rgba(226,33,28,.12)` | same | 4px input ring |
| `--focus-outline` | `#b81a16` | `#ff6b66` | 2px outline on every `:focus-visible` |
| `--hover-tint` | `rgba(226,33,28,.05)` | `rgba(255,107,102,.07)` | Hover background for rows, nav, ghost buttons |
| `--topbar-bg` | `rgba(255,255,255,.8)` | `rgba(28,28,28,.8)` | Translucent topbar |
| `--glow-red` / `--glow-red-soft` | `.08` / `.04` alpha of logo red | `.14` / `.06` alpha | Radial circles on the body background (the logo has no secondary hue) |
| `--login-bg` | `135deg #e2211c → #e2211c 34% → #ffffff` | `135deg #7a110e → #2a0f0e → #121212` | Login background |

Contrast (WCAG 2.x, computed): white on `#e2211c` 4.70:1, on `#c41c17` 5.96:1; `--accent-text` on `--canvas` 5.46:1; `--text-muted` on `--surface` 5.74:1; `--border-input` on white 3.45:1 (dark 4.36:1); dark `--accent-text` on `--surface` 6.12:1. Semantic pairs are unchanged and pass (section 9).

### Typography

| Token | Value | Use |
|---|---|---|
| `--font-sans` | `Inter, 'Segoe UI', system-ui, -apple-system, Roboto, sans-serif` | Body (Inter first) |
| `--font-display` | `Montserrat, Inter, 'Segoe UI', system-ui, sans-serif` | h1-h3, buttons, eyebrow, step legends, brand |
| `--fs-body` | 14px / 1.5 | Body, inputs, buttons |
| `--fs-h1` / `--fs-h1-mobile` | 26px / 24px (≤576px), weight 800, tracking -0.035em | Page h1 (line 164) |
| `--fs-login-h1` | 30px, weight 800 | Login h1 |
| `--fs-card-title` | 16px | h2 in cards and popovers |
| `--fs-label` | 12px, weight 700 | Field labels, badges, field errors |
| `--fs-table` | 13px | Tables, hints |
| `--fs-eyebrow` | 10px, weight 800, uppercase, 0.08em | Eyebrow, table headers |

Inter is not bundled: it renders only if installed on the device, otherwise `Segoe UI` or the system font is used. Only Montserrat is loaded (`src/main.tsx`).

### Spacing

`--space-1..8` = 4, 8, 12, 16, 20, 24, 32px (`--space-7` is not defined). Cards use `--space-5`, grid gaps `--space-4` to `--space-6`, content padding `--space-6` (`--space-4` horizontal on mobile). Control height `--control-height` 44px; `.btn--sm` 36px; `.icon-btn` 40px.

### Radius

| Token | Value | Use |
|---|---|---|
| `--radius-card` | 18px | Cards, panels, tables, empty state |
| `--radius-btn` | 12px | Buttons, nav items, icon buttons |
| `--radius-input` | 10px | Inputs, list items, brand mark |
| `--radius-badge` | 7px | Status badges, count badges |
| `--radius-login` | 24px | Login card |
| `--radius-pill` | 999px | Avatar |

### Shadow

| Token | Value |
|---|---|
| `--shadow-card` | `0 2px 4px rgba(0,0,0,.04), 0 14px 34px rgba(0,0,0,.06)` (dark: black 0.3/0.35) |
| `--shadow-popover` | `0 8px 28px rgba(0,0,0,.16)` (dark: black 0.55); off-canvas sidebar |

### Z-index

`--z-topbar` 20, `--z-overlay` 40, `--z-sidebar` 50, `--z-skip` 100.

### Breakpoints

CSS variables cannot be used in media queries, so these are literals: `max-width: 991px` (line 501: off-canvas sidebar, single-column grids), `max-width: 576px` (line 516: compact type, stacked table cards), `prefers-reduced-motion: reduce` (line 530).

## 3. Layout

- **Shell** (`src/app/Layout.tsx`): flex row of `.sidebar` + `.shell__body` (topbar + `main.content`).
- **Sidebar:** sticky, 252px (`--sidebar-width`), brand mark + name "Invoice Desk", nav items 44px tall with lucide icons. Active item: red gradient, white text. Uses `NavLink end`, so "Enviadas" is not active on `/documents/new`.
- **Topbar:** 74px, sticky, `backdrop-filter: blur(14px)`. Right side: theme toggle, user chip (initial + name, name hidden ≤576px), Sign out.
- **Content:** `max-width: 72rem`, padding 24px, sections stacked with 24px gap (`.content`, line 247).
- **Mobile ≤991px:** sidebar is fixed off-canvas, `width: min(86vw, 320px)`, hidden with `visibility` so it is not focusable when closed; hamburger in the topbar (`aria-expanded`, `aria-controls="sidebar"`), overlay click, Escape key and nav click close it. Content padding becomes 24px 16px.
- **Background:** `--canvas` plus two radial red gradients (stronger top-left, softer top-right), fixed.
- **Page grids:** `.split` 3fr/2fr (My signature; the creation panel is shown only when there is no signature or while replacing it), `.compose` 1fr/1fr (New invoice, preview is sticky below the topbar); both collapse to one column ≤991px.
- **Login** (`LoginPage.tsx`): full-screen diagonal logo-red→white gradient with two translucent bubbles (`.login::before/::after`), centered 440px white card, 24px radius, 5px red bar on top.

## 4. Components

| Component | File | Notes |
|---|---|---|
| Button | classes `.btn` (line 263) | Variants `--primary` (gradient), `--outline`, `--ghost`, `--danger`; sizes default 44px and `--sm` 36px; `--block` |
| Icon button | `.icon-btn` (line 240) | 40px bordered; theme toggle, hamburger, close |
| Link button | `.link-btn` | Inline red underlined action ("Reintentar") |
| PasswordInput | `src/components/PasswordInput.tsx` | Input + eye toggle, `aria-label` "Mostrar contraseña"/"Ocultar contraseña", `aria-pressed`; used in LoginPage and IdentityStep |
| EmptyState | `src/components/EmptyState.tsx` | Icon + text, min-height 200px, dashed border |
| Inputs | `input`, `select`, `textarea` (line 308) | 44px, 10px radius; label above (12px) |
| Notice | `.notice--error/--ok/--info` | Inline message box |
| Status badge | `.status--success/--warning/--error/--verified` | See below |
| Card / panel | `.panel`, `.preview`, `.table-wrap` | 18px radius, card shadow |
| Table | `.table` in `SentDocumentsPage.tsx` | 13px; header 10px uppercase on canvas; row hover; ≤576px rows become labelled stacked cards via `data-label` |
| Page heading | `<header class="page-head">` | Eyebrow + h1 + description |
| Identity badge | `src/features/documents/IdentityBadge.tsx` | "Biométrica"/"Contraseña" verified badge |
| Identity step | `src/features/documents/IdentityStep.tsx` | Biometric or password confirmation |
| Placement picker | `src/features/documents/PlacementPicker.tsx` | No box until the user clicks the page or presses "Ubicar firma"; then draggable and keyboard-movable. The box shows the caption lines sent by the server, black on white in both themes |
| Profile page | `src/features/profile/ProfilePage.tsx` | Single card, max 40rem; name and email are read-only inputs on `--canvas` |
| Photo signature form | `src/features/signatures/PhotoSignatureForm.tsx` | Photo → transparent signature |
| Drawing pad | `src/features/signatures/DrawingPad.tsx` | 220px canvas on `--paper-white`. Baseline always visible; "x" and the "Firme aquí" cue only while empty. Cue and baseline are DOM overlays, never exported. The unsaved drawing survives resizes: strokes are kept as vectors (`preservedInk.ts`), scaled uniformly and repainted at the device pixel ratio |
| Signature guides | `src/features/signatures/SignatureGuides.tsx` | Short tips above the pad and above the photo input; "Bien"/"Mal" example photos as inline SVG |
| Biometric panel | `src/features/biometrics/BiometricPanel.tsx` | Device list, enable/remove |

### Button states

| State | Behavior |
|---|---|
| Default | Primary gradient `#c41c17→#e2211c`, white text, Montserrat 14px/700, 12px radius |
| Hover | Primary: darker gradient; outline: tint + text-colored border; ghost: tint; danger: `#9a1f1f` |
| Focus | 2px `--focus-outline` outline, 2px offset |
| Disabled | `--disabled-bg` / `--disabled-text`, `cursor: not-allowed` |
| Loading | `aria-busy="true"` adds a 14px spinner; primary and danger keep their color at 78% opacity while disabled. Set on the submit/confirm/retry buttons that have a busy label |

### Input states

Default 1px `--border-input`; hover border `--text`; focus border `--focus-border` + 4px `--focus-ring` + 2px outline; invalid (`aria-invalid="true"`) border `--error-text` with a `.field-error` message below; disabled `--disabled-bg`.

### Status badges

| Where | Value | Class |
|---|---|---|
| Sent invoices (`SentDocumentsPage.tsx`, `DELIVERY_TONE`) | pending / sent / failed (pending with no address reads "Sin envío por correo") | `status--warning` / `status--success` / `status--error` |
| Identity method | Biométrica / Contraseña | `status--verified` (solid red gradient) |
| Confirmation messages | "Identidad confirmada" | `status--success` |
| Signature source (`.badge--photo`) | Foto | info colors; "Dibujada" uses the neutral `.badge` |

## 5. Patterns

- **Forms and validation:** `noValidate` forms; validation runs on submit (`NewDocumentPage.tsx` `onSubmit`, `validation.ts` files). Errors render as `<p class="field-error" role="alert">` under the field with `aria-describedby` and `aria-invalid`; form-level failures use `.notice--error` with `role="alert"`. Errors clear when the field changes. Server rejection codes (`purchase_required`, `confirmation_expired`, ...) map to field errors or reset the identity step.
- **Inline guidance:** sits above the control it explains, always visible, linked with `aria-describedby`, no modal or tooltip. Good/bad examples carry a text label, never color alone. No motion.
- **Lists:** tables for sent invoices; stacked list (`.sig-list`) for devices. The single signature is a card (`.sig-card` on its page, `.sig-current` in New invoice). No pagination, sorting or filtering.
- **Background email:** after signing, the result (`DeliveryResult.tsx`) and the sent list follow the delivery while it is pending (`useDeliveryPolling.ts`): spinner text first, an info notice after 30 s, and after 5 min polling stops and "Actualizar estado" appears. Status changes go to a `role="status"` region.
- **Empty:** `EmptyState` (icon + one sentence, often with a link to the next action). Used in sent, the signature page and step, devices, and the preview pane.
- **Loading:** a spinner plus text (`<p class="loading" role="status">Cargando ...</p>`), buttons switch to a busy label and `aria-busy`. No skeletons.
- **Errors:** `.notice--error` boxes with a "Reintentar" link button where a retry makes sense.
- **Destructive confirmation:** inline two-step, not `window.confirm`. "Eliminar" / "Quitar" swap to "Sí, eliminar" / "Sí, quitar" (danger button) + "Conservar" (`SignaturesPage.tsx`, `BiometricPanel.tsx`).
- **Theme:** `html.dark`, key `theme` in `localStorage` (`light` or `dark`), default follows `prefers-color-scheme`. An inline script in `frontend/index.html` applies the class before first paint; `src/app/theme.ts` keeps it in sync.

## 6. Accessibility

- Skip link ("Saltar al contenido") to `main#main`.
- Global `:focus-visible` outline 2px `--focus-outline` (6.57:1 on surface, light; 6.12:1, dark); inputs add the `--focus-border` `#ec7a76` border and 4px ring on top. Custom widgets (drop zone, stamp) have their own outlines.
- Touch targets: controls are 44px (icon buttons 40px, small buttons 36px, password toggle 36px).
- Landmarks: `nav aria-label="Principal"`, `main`, sections with `aria-labelledby`. Live regions (`role="status"`/`"alert"`, `aria-live`) for loading, results and errors.
- Icon-only buttons have `aria-label`; decorative icons are `aria-hidden`.
- Toggle buttons use `aria-pressed` (password eye, draw/photo switch).
- Table captions are screen-reader only; header cells use `scope="col"`.
- `prefers-reduced-motion` removes transitions and slows spinners.
- Input borders use `--border-input` (≥3:1) rather than the decorative `--border`.

## 7. Content guidelines

- **Language:** Spanish UI copy (neutral, usted or impersonal, no voseo; infinitive on buttons and actions). No i18n library and no language switch. Consistent terms: factura, firma, buzón de facturas, ubicar (placing the signature), mouse. Tips quote button labels exactly, so change both together. Sentence case for headings and buttons ("Nueva factura", "Firmar y enviar factura"). Code, API fields, error codes and docs stay in English.
- **Dates:** `formatDateTime()` for timestamps (sent) and `formatDate()` for dates (saved, added, last used), from `src/locale.ts`: fixed `es-AR` locale and `America/Argentina/Buenos_Aires` time zone. Stored values stay UTC.
- **File sizes:** `formatBytes` (`B`, `KB`, `MB`).
- **Errors:** short, plain sentences that say what happened and what to do: "El archivo está vacío.", "Elija el archivo de la factura que desea enviar.", "La confirmación venció. Confirme de nuevo." (`documents/validation.ts`, `signatures/validation.ts`, `NewDocumentPage.tsx`). API errors show the backend `detail` text or `La solicitud falló (<status>). Inténtelo de nuevo.` (`services/api.ts`, `toError`). Fallbacks start with "No se pudo ...". The stored `deliveryError` is raw mail-library text, so the sent list shows "No se pudo enviar el correo." instead.
- **Busy labels:** gerund with an ASCII ellipsis: "Enviando...", "Guardando...".
- **Brand:** "Invoice Desk".

## 8. Do / Don't

| Do | Don't |
|---|---|
| Use tokens (`var(--surface)`, `var(--space-4)`) | Hard-code hex values in components (a few constants remain, see section 9) |
| Use `.btn--outline` for secondary actions and `.btn--ghost` for low emphasis | Use the removed `btn--ghost` meaning "bordered" |
| Use `--accent-text` for red text; raw `--primary` on `--canvas` is 4.31:1 and fails AA | Use `--primary` for body-size text |
| Stick to the logo palette: red, white, neutrals | Add a second brand hue (amber, warm cream) |
| Use `status--*` semantic classes for state | Invent per-feature badge colors |
| Add `aria-busy` with a busy label on async buttons | Disable a button without telling the user why |
| Keep signature images on `--paper-white` | Put dark-ink signatures on the dark surface |
| Use `EmptyState` for empty lists | Use bare `<p class="empty">` |

## 9. Inconsistencies and recommendations

| # | Issue | Where | Canonical value |
|---|---|---|---|
| 1 | Palette switched from the HR portal (`#e51b23` on warm cream) to the Talca logo (`#e2211c`, white, black, neutral grays). The portal and this app now use slightly different reds | `--primary`, line ~10 | Logo red `#e2211c` |
| 2 | Portal success text `#16875d` on `#eaf8f1` is 4.12:1. Changed to `#127a53` (4.88:1) | `--success-text`, line ~34 | `#127a53` |
| 3 | Logo red `#e2211c` on `--canvas` is 4.31:1, fails AA for text. Red text uses `--accent-text` `#c41c17` (5.46:1) | `--accent-text`, line ~15 | `#c41c17` |
| 4 | Decorative `--border` `#e5e5e5` is too faint for inputs; inputs use `--border-input` (`#8a8a8a`, 3.45:1 on white) | `--border-input` | `#8a8a8a` / `#7a7a7a` |
| 5 | Inter is first in the stack but not bundled; devices without it fall back to Segoe UI / system | `--font-sans` | Add `@fontsource/inter` if exact rendering matters |
| 6 | Disabled text `#8c8c8c` on `#ececec` is 2.85:1 (WCAG exempts disabled controls) | `--disabled-text` | Acceptable; raise if legibility complaints appear |
| 7 | Hard-coded colors outside tokens: pad line `#b3b3b3`, "x" and cue `#666666`, the example photos (ink `#14213d`, rule `#6f8fb8`, shadow `#000000`, table `#5a4030`), which are fixed because they depict paper and do not follow the theme (never use `--text-muted` on paper: its dark value is about 2.1:1 on white), photo checkerboard `#e5e5e5`, placement stamp background and caption stripes, dark link hover `#ff9a96`, `.btn--danger` text `#fff` | lines ~370, ~376, ~494 | Move to tokens if themed variants are needed |
| 8 | `.page-status` style: used only by `ProtectedRoute.tsx` | `styles.css` | None: the unused `.preview__frame` was deleted |
| 9 | Pages add an eyebrow label ("Invoices", "Account") that the previous UI did not have | page headings | Keep for consistency with the portal pattern |
| 10 | Page headings are repeated `<header class="page-head">` markup, not a shared `SectionHeading` component | 3 pages | Extract a component |
| 12 | Three source files had a Windows-1252 em dash (byte `0x97`) that broke `vite build`. They were re-saved as UTF-8 (`—`) | `services/api.ts`, `PurchaseLists.test.tsx`, `NewDocumentPage.purchase.test.tsx` | UTF-8 |

**Not present:** modal/dialog, toast/snackbar (feedback is inline notices), tabs, tooltips beyond the native `title` on the identity badge, skeleton loaders, pagination, `window.confirm` (replaced by inline confirmation), button size scale beyond default/`sm`, user dropdown menu (name and Sign out are shown directly in the topbar).
