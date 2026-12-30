# STS backend

Django 5 + DRF + SimpleJWT. Users sign an invoice (PDF, JPG, PNG, DOC, DOCX, max 10 MB) with their saved signature (one per user, drawn or taken from a photo) and the signed PDF is emailed to one fixed mailbox, with a copy to the signer, by a background worker.

## Setup (Windows, Git Bash)

```bash
cd backend
python -m venv .venv
./.venv/Scripts/python -m pip install -r requirements.txt
echo "DEBUG=True" > .env    # first setup only: this overwrites an existing .env
./.venv/Scripts/python manage.py migrate
./.venv/Scripts/python manage.py createsuperuser    # admin at /admin/; asks email, first name, last name
./.venv/Scripts/python manage.py runserver          # http://localhost:8000
./.venv/Scripts/python manage.py send_deliveries    # second terminal: sends the queued emails
./.venv/Scripts/python -m pytest                    # tests
```

There is no public sign-up. Superusers create users in the app's "Usuarios" section or in `/admin/` (or with `createsuperuser`). New users need both a first and a last name. `createsuperuser --noinput` reads `DJANGO_SUPERUSER_EMAIL`, `DJANGO_SUPERUSER_FIRST_NAME`, `DJANGO_SUPERUSER_LAST_NAME` and `DJANGO_SUPERUSER_PASSWORD`.

## Email worker

The web server never talks to the mail server. It saves the signed invoice with a `pending` row in `envio`, and `send_deliveries` emails the pending rows, oldest first. **It must run alongside the web server**, in development and in production; without it invoices stay `pending`.

Run the worker only on the machine that stores the signed files (`private_media/`) and has the real SMTP settings. A worker elsewhere on the same database takes rows it cannot send: they end up `failed`, or `sent` without a real email when `EMAIL_BACKEND` is the console default.

```bash
./.venv/Scripts/python manage.py send_deliveries                # loop until Ctrl+C
./.venv/Scripts/python manage.py send_deliveries --once         # send what is pending, then exit
./.venv/Scripts/python manage.py send_deliveries --interval 5   # idle poll in seconds (default 2)
```

- **Before the first run on an existing database, check for old `pending` rows**: the worker emails every one of them, however old. `SELECT id, factura_id, destinatario, fecha FROM envio WHERE estado = 'pending' ORDER BY fecha;`
- Delivery is **at least once**. If the worker dies, or the database is lost, after the mail server accepted a message but before the result is committed, the row stays `pending` and the email is sent again.
- Failed rows are not retried. The sender resends from the app.
- On PostgreSQL several workers can run: each row is locked (`FOR UPDATE SKIP LOCKED`) while it is sent. SQLite has no row locks, so run only one worker there.
- A transaction stays open while an email is sent. An `idle_in_transaction_session_timeout` shorter than the send time would end it and cause a duplicate.
- The worker does not reload on code or `.env` changes: restart it after a deploy. Keep it running with a service manager (Windows service or Task Scheduler, systemd).

## Configuration

Settings come from environment variables or a `.env` file in `backend/` (python-decouple). All are optional in dev once `DEBUG=True` is set.

| Variable | Default | Notes |
|---|---|---|
| `SECRET_KEY` | none | Long random value. Required unless `DEBUG=True`: without it the app does not start |
| `DEBUG` | `False` | Set `True` in dev (otherwise HTTPS redirect is on) |
| `ALLOWED_HOSTS` | `localhost,127.0.0.1` | comma separated |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | |
| `DATABASE_URL` | `sqlite:///db.sqlite3` | PostgreSQL: `postgres://user:pass@host:5432/db` |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` | (unset) | PostgreSQL alternative to `DATABASE_URL`, used when `DB_HOST` is set and `DATABASE_URL` is not. Port defaults to 5432 |
| `EMAIL_BACKEND` | console backend | SMTP: `django.core.mail.backends.smtp.EmailBackend` |
| `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD`, `EMAIL_USE_TLS` | localhost / 25 | |
| `DEFAULT_FROM_EMAIL` | `no-reply@example.com` | Invoices go out From the signing user when their address is in this same domain, otherwise From this address. The SMTP server must allow it: use the Google Workspace relay (`smtp-relay.gmail.com`), since `smtp.gmail.com` replaces the From with the logged-in account |
| `EMAIL_TIMEOUT` | 30 | Seconds per SMTP socket operation, not a total limit. Sending a message body counts as one operation, so the worker adds about 14 s per MB of attachment |
| `INVOICE_MAILBOX` | empty | **Required to send.** The one mailbox every signed invoice is emailed to (PDF attached), with a copy to the signer. Empty or invalid: sending returns 503 `mailbox_not_configured` |
| `INVOICE_ATTACHMENT_MAX_BYTES` | 20 MB | Larger signed PDFs are not emailed (`attachment_too_large`); Gmail caps messages at 25 MB |
| `SOFFICE_PATH` | auto-detect | full path to LibreOffice `soffice` for DOC/DOCX; when found, it is used instead of Microsoft Word |
| `USE_X_FORWARDED_FOR` | `False` | only behind a trusted proxy; controls audit IP |
| `WEBAUTHN_RP_ID` | `localhost` | Must equal the frontend host name (no scheme or port) |
| `WEBAUTHN_RP_NAME` | `Invoice Desk` | Shown in the OS passkey prompt |
| `WEBAUTHN_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | Exact frontend origins accepted in assertions |
| `DOCUMENT_MAX_BYTES`, `SIGNATURE_MAX_BYTES` | 10 MB, 500 KB | |

(A `.env.example` was not generated; copy this table.)

## Database schema

Python identifiers are in English; tables and columns are in Spanish (`Meta.db_table` / `db_column`).

| Table | Model | Columns |
|---|---|---|
| `usuario` | `accounts.User` | `id, nombre, apellido, email, contrasena` (Django password hash)`, activo, fecha_alta, is_staff, is_superuser, last_login` |
| `firma` | `signatures.Signature` | `id, usuario_id, nombre, imagen` (file path)`, origen, fecha_alta, fecha_baja` |
| `factura` | `documents.Document` | `id, usuario_id, firma_id, proveedor, compra, archivo_original, archivo_firmado, sha256, nombre_archivo, tipo_contenido, tamano, mensaje, ubicacion_modo, ubicacion_pagina, ubicacion_x, ubicacion_y, ubicacion_ancho, identidad_metodo, identidad_fecha, credencial_webauthn_id, ip, fecha` |
| `envio` | `documents.Delivery` | `id, factura_id, usuario_id` (who triggered it)`, remitente, destinatario, estado` (`pending`/`sent`/`failed`)`, error, fecha, fecha_envio` |

`identity_*`, `webauthn_auth_*` and Django's own tables keep their names; the user's group and permission tables are `usuario_groups` and `usuario_user_permissions`. `User.name` is a read-only property (first and last name) used by the stamp, emails and the API.

`envio` holds one row per email attempt and is the only record of delivery: a resend adds a row. The row is also the queue: it is committed as `pending` in the same transaction as the document, and the worker changes it to `sent` or `failed` (see "Email worker"). `remitente` is the From address used (the sender's own, or `DEFAULT_FROM_EMAIL` if it is in another domain); it is blank on attempts that predate the table.

### Upgrading an existing database

Back up first. `migrate` splits each name on its first space (single-word names get a blank `apellido`), copies delivery data into `envio`, then **permanently drops** the legacy recipient, read status and in-app notifications. Documents that only reached a registered user in the app get no `envio` row. Reversing restores the names and the latest delivery of each document, not the dropped data; reverse one app per `migrate` command. Deploy backend and frontend together.

## Word documents

DOC/DOCX are converted with LibreOffice headless when it is installed (or `SOFFICE_PATH` is set), otherwise with the Microsoft Word installed on the Windows machine that runs the backend, one file at a time. With neither, the API answers `422` with a clear message. Microsoft does not support unattended Word automation: open Word once, activated, with the Windows account that runs the backend, and prefer LibreOffice if the backend runs as a Windows service.

## Files and audit trail

Files live under `private_media/` and are never routed through `MEDIA_URL`. Download goes through `GET /api/documents/<id>/download/` (sender only). Each document stores sender, timestamp, sender IP and the SHA-256 of the final signed PDF. The signature is a simple electronic signature (drawn image), not a qualified/digital certificate signature.

## Endpoints

All under `/api/`, JWT `Authorization: Bearer <access>` except login/refresh. Errors return `{"detail": "..."}`.

| Method | Path | Purpose |
|---|---|---|
| POST | `auth/token/` | `{email, password}` → `{access, refresh, user}` |
| POST | `auth/token/refresh/` | `{refresh}` → `{access}` |
| GET | `users/me/` | current user `{id, name, email, dni, jobTitle, isSuperuser}` |
| PATCH | `users/me/` | `{dni?, jobTitle?}`, the only writable fields; other keys are ignored (see "Signer profile") |
| GET | `users/` | active users except self (`?role=recipient` accepted) |
| GET | `admin/users/` | superuser only: every account `{id, email, firstName, lastName, dni, jobTitle, isActive, isSuperuser, dateJoined, lastLogin}` |
| POST | `admin/users/` | superuser only: `{email, firstName, lastName, password, dni?, jobTitle?, isActive?}` → 201 account |
| PATCH | `admin/users/<id>/` | superuser only: any of `email, firstName, lastName, dni, jobTitle, isActive`; you cannot deactivate your own account. No DELETE |
| POST | `admin/users/<id>/password/` | superuser only: `{password}` → 204; tokens already issued stay valid until they expire |
| GET | `sign-marks/` | own signature as a list of zero or one `{id, name, dataUrl, source, createdAt}`; `dataUrl` is `null` if the image file is missing |
| POST | `sign-marks/` | `{name, dataUrl, replaceId?}` PNG data URL, max 500 KB; 409 if `replaceId` does not match (see "One signature per user") |
| DELETE | `sign-marks/<id>/` | soft delete own (row and image kept for sent documents; hidden from list) |
| POST | `documents/` | multipart `file, signatureId, purchase, supplier, message?, placementMode, placementX, placementY, placementWidth, placementPage?, webauthnAssertion?, identityConfirmation?` → 201 document, `deliveryStatus: "pending"` |
| GET | `documents/` | sent by me |
| GET | `documents/<id>/` | own document detail |
| GET | `documents/<id>/download/` | own signed PDF |
| POST | `documents/<id>/resend/` | queue the stored signed PDF again → 202 document. While an attempt is `pending`, no other one is queued |
| GET | `documents/destination/` | `{configured, mailbox}` |
| POST | `webauthn/register/options/` | creation options for a platform passkey (stores a challenge) |
| POST | `webauthn/register/verify/` | `{credential, label}` → device `{id, label, createdAt, lastUsedAt}` |
| GET | `webauthn/credentials/` | own registered devices |
| PATCH / DELETE | `webauthn/credentials/<id>/` | rename `{label}` / remove; own devices only (404 otherwise) |
| POST | `webauthn/authenticate/options/` | `{fileSha256}` → request options; single-use challenge (5 min) tied to user and file hash |

In-app notifications were removed; the empty `notifications` app remains only to carry the migration that drops its table.

> The signatures route is `sign-marks/`, not `signatures/`: ad-block filter lists (Brave Shields, AdBlock) block URLs containing "signatures".

Document JSON: `id, fileName, fileType, fileSize, recipientEmail, deliveryStatus, deliveryError, deliveredAt, senderId, senderName, signatureName, message, purchase, supplier, sentAt, sha256, identityMethod ("webauthn"|"password"|null), placement`. The four `recipient`/`delivery` fields come from the latest attempt; with no attempt they are `""`, `"pending"`, `""` and `null`.

## Signer profile

Users have `dni` (column `dni`) and `job_title` (column `puesto`), both blank by default (migration `accounts.0005`). Each user edits their own under "Mi perfil"; administrators can also edit them in the admin. The DNI is accepted with or without dots and spaces, stored as 7 or 8 digits and printed with dots. The job title is optional, one line, at most 80 characters.

A DNI is required to sign: `POST documents/` answers 400 `{"detail", "code": "profile_incomplete"}` without consuming the identity confirmation.

## Identity confirmation (mandatory before sending)

Every `POST documents/` must carry exactly one proof of identity, bound to the SHA-256 of the uploaded original:

- `webauthnAssertion`: passkey (fingerprint, face) on a device with a platform authenticator. App `webauthn_auth/` holds `WebAuthnCredential` and `WebAuthnChallenge`.
- `identityConfirmation`: token from `POST identity/confirm-password/` after the user re-enters their password. App `identity/` holds `IdentityConfirmation` (only the SHA-256 of the token is stored; single use; 300 s via `IDENTITY_CONFIRMATION_TTL_SECONDS`). `identity/` exists because the check spans both methods and `documents` should depend on one service (`identity.services.verify_identity`), not on each method.

`Document` stores `identity_method` (`webauthn`|`password`, null for rows created before this existed), `identity_verified_at` and `webauthn_credential` (null if the device is removed). Migrations `documents.0003` and `0004` add these fields, backfill `biometric_verified=True` rows as `webauthn` and drop the old fields. None of this is printed on the PDF. The caption under the signature is, in order: "Firmado por <sender name>", "DNI 12.345.678", the job title (omitted when blank) and the date and time (DD/MM/YYYY HH:MM:SS, America/Argentina/Buenos_Aires).

Error JSON is `{"detail": "...", "code": "..."}`. The frontend branches on `code`:

| code | meaning |
|---|---|
| `identity_required` | no confirmation sent |
| `confirmation_invalid` | unknown, reused, other user's, malformed, failed verification, or both methods sent |
| `confirmation_expired` | token or challenge older than its TTL |
| `file_mismatch` | confirmation was made for a different file |
| `incorrect_password` | wrong password on `identity/confirm-password/` |
| `throttled` | 429 on `identity/confirm-password/` |
| `invalid_request`, `no_credential`, `registration_failed` | bad payload / no passkey registered / passkey registration failed |

WebAuthn flow: the client hashes the file and requests `webauthn/authenticate/options/`, runs `navigator.credentials.get`, then sends the assertion as `webauthnAssertion`. The server verifies it with `py_webauthn` (user verification required), updates the sign count and consumes the challenge. Any failure returns 400 and no document is created.

Limitation: the confirmation is consumed as soon as it is looked up. If the file then fails conversion (422), the user must confirm again.

- WebAuthn needs a secure context: HTTPS in production (`http://localhost` is allowed in dev).
- `WEBAUTHN_RP_ID` must match the frontend domain (for example `invoices.example.com`) and `WEBAUTHN_ORIGINS` must list its exact origins. Changing the RP ID invalidates every registered passkey.
- This proves the device user was present and verified. It is not a certificate-based identity proof.

## Signature placement

The sender always chooses where the signature goes; there is no automatic placement. `POST documents/` requires `placementMode=manual` plus `placementX`, `placementY`, `placementWidth` and optional `placementPage` (1-based, default last page). Geometry is normalized to the page (0..1, top-left origin). The stamp height is `width * pageWidth / pngAspect` plus a caption strip (`captionHeight` below) whose height grows with the number of caption lines. Page rendering uses `pypdfium2`.

`POST documents/placement-preview/` (multipart `file`, `signatureId`, auth required, stateless) returns `pageCount, page, pageWidth, pageHeight, captionHeight, caption, signatureAspect, defaultWidth` (`caption` holds the text lines, their widths at font size 1 and the layout metrics, so a client can draw what the PDF will show) and `previewDataUrl` (PNG of the last page).

The chosen placement is stored on `Document` (`placement_mode/page/x/y/width`, migration `0005_document_placement`) and returned as `placement` in the document JSON (null on older rows). Rows created by the former automatic placement keep `mode: "auto"`.

Placement errors are 400 `{"detail", "code"}` with codes `invalid_placement_mode` (mode missing, blank or anything other than `manual`), `placement_missing_fields`, `placement_invalid_number`, `placement_out_of_range`, `placement_width_too_small` (width must be > 0.05), `placement_out_of_bounds`, `invalid_page`. Range checks run before the identity check; checks that need the page size (bottom edge, page count) run after conversion, so they consume the single-use confirmation like a 422 does.

## One signature per user

Each user has at most one active signature (`deleted_at IS NULL`), enforced by the partial unique constraint `signature_one_active_per_user`. `signatures.services.save_signature` is the only way to create one.

- Both create endpoints accept an optional `replaceId`: the id the client believes is current. An empty value counts as absent.
- Replacing soft-deletes the old row and inserts the new one in one transaction. The old row and image are kept, so signed documents do not change.
- A payload error (400) is reported before a conflict. A conflict is 409 `{"detail", "code"}`: `signature_exists` (there is an active signature and no `replaceId`) or `signature_changed` (`replaceId` is not the active signature, or there is none).
- `DELETE` still works and leaves the user with no signature.
- `POST documents/` and `documents/placement-preview/` answer 400 with `code: "signature_unavailable"` and `errors.signatureId` when the posted signature is no longer active. This happens before the identity confirmation is consumed.

Migrations: `signatures.0004_keep_one_active_signature` soft-deletes all but the newest active signature of each user, and `0005_signature_one_active_per_user` adds the constraint. Back up the database before migrating: reversing them does not restore the soft-deleted signatures (clear `deleted_at` by hand). Deploy the backend and the frontend together, and migrate before the new code serves requests.

## Signature from a photo

`POST sign-marks/from-photo/preview/` (multipart `photo`, optional `sensitivity` 0-100, default 50, auth required, stateless) returns `{dataUrl, width, height}`: a transparent RGBA PNG with only the ink, cropped to the strokes. `POST sign-marks/from-photo/` (multipart `name`, `photo`, `sensitivity`, optional `replaceId`) reprocesses the photo on the server and creates the sign-mark with `source = "photo"` (201, same JSON as `sign-marks/` plus `source`). Sign-marks created by drawing have `source = "drawn"`; `source` is read-only (migration `signatures.0003_signature_source`).

Processing (`signatures/photo.py`, Pillow only): EXIF orientation, long side capped at 2000 px, paper illumination estimated with a max filter + blur and divided out, soft alpha ramp from relative darkness, speck removal, original ink colour (see `ink_color_layer` / `INK_DARKEN`), autocrop with padding.

Errors are 400 `{"detail", "code"}`: `photo_required`, `photo_too_large` (`SIGNATURE_PHOTO_MAX_BYTES`, default 10 MB), `invalid_image`, `unsupported_format` (only JPG/PNG/WEBP), `heic_not_supported`, `image_dimensions_too_large` (`SIGNATURE_PHOTO_MAX_PIXELS`, default 50M), `invalid_sensitivity`, `invalid_name`, `no_ink_detected`.
