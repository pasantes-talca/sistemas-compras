# Invoice Desk (frontend)

React + TypeScript + Vite client for the Django REST backend in `../backend`.

## Run frontend and backend together

Terminal 1 (backend, see `../backend/README.md` for first-time setup):

    cd backend
    ./.venv/Scripts/python manage.py migrate
    DEBUG=True ./.venv/Scripts/python manage.py runserver 8000

Terminal 2 (frontend):

    cd frontend
    npm install
    npm run dev

Open http://localhost:5173. The backend allows that origin through `CORS_ALLOWED_ORIGINS` by default.

## Configuration

`VITE_API_URL` is the API base URL, read at build time. It defaults to `http://localhost:8000/api`. Set it in your shell or a Vite env file when the backend lives elsewhere, and add the frontend origin to the backend's `CORS_ALLOWED_ORIGINS`.

## Scripts

    npm run build
    npx vitest run

Tests mock `fetch`; no server is needed.

Tokens are kept in localStorage, which any XSS can read. Fine for an internal app; use httpOnly cookies before exposing it publicly.

## Identity confirmation (mandatory)

Step 2 of "Nueva factura" is always shown and the signature step stays locked until one method succeeds. The method depends on device capability, not on the user agent:

- Biometric: `PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()` is true AND the user has a registered credential. If it fails, is cancelled, or the passkey is not on this device: "Reintentar" or "Usar mi contraseña".
- Password: every other case (PCs without Windows Hello or a fingerprint reader, no WebAuthn). The user types their password; the backend returns a single-use token tied to the file. If the device supports biometrics but has no credential, a link to the signature page reads "Habilitar huella o rostro en este dispositivo".

There is no way to continue without confirming. Changing the file discards the confirmation. If it expires (client-side after about 270 s, or backend error code `confirmation_expired`) the signature re-locks and the file, recipient and message are kept. Error handling uses the `code` field of API errors (`ApiError.code`), never the message text. The sent list shows a "Biométrica" or "Contraseña" badge.

## Signer profile

"Mi perfil" (`/profile`, `src/features/profile/`) shows name and email read-only and edits DNI and job title. A DNI is required to sign: "Nueva factura" warns when it is missing and handles the `profile_incomplete` error without discarding the identity confirmation. The placement preview draws the caption lines returned by the server.

## User management

"Usuarios" (`/users`, `src/features/users/`) is visible to superusers only; anyone else who opens the URL is redirected. It lists accounts and creates, edits, activates, deactivates and resets passwords. Accounts are never deleted. The server enforces the same permission.

## One signature per user

The signature page shows the current signature; the creation panel appears only when there is none or after "Reemplazar firma". A replacement sends `replaceId`. On 409 (`signature_exists`, `signature_changed`) the page reloads the current signature and keeps the drawing or photo, so saving again replaces it. New invoice uses that signature without a choice. If preview or send answers `signature_unavailable`, it reloads, clears the placement and keeps the confirmation and fields; the user places the signature again.

Code: `src/features/documents/IdentityStep.tsx`, `src/features/biometrics/`. The signature page keeps the "Confirmación biométrica" panel where a phone registers once.

- Open the app at `http://localhost:5173` (or HTTPS). Another host needs matching `WEBAUTHN_RP_ID` and `WEBAUTHN_ORIGINS` in the backend.

Invoice emails are sent by a backend worker (`python manage.py send_deliveries`, see `backend/README.md`), so a new or resent invoice starts as pending. "Nueva factura" and "Enviadas" poll while something is pending (`src/features/documents/useDeliveryPolling.ts`). Without the worker, invoices stay pending.
