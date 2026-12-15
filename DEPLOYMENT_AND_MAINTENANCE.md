# BWD-XMD Official Site — Installation, Integration & Maintenance Guide

## 1. Architecture Overview
- **Frontend**: React 19 + TypeScript + Tailwind CSS v4 + Vite PWA (`vite-plugin-pwa`).
- **Backend**: Express (`server.ts`) running via `tsx server.ts` on port `3000`, verifying Firebase ID tokens (`firebase-admin`), proxying `@google/genai` AI requests, handling Safaricom M-Pesa Daraja STK Push & callbacks, WhatsApp bridge communication, and SSRF-guarded media downloads.
- **Database & Auth**: Firebase Authentication (Google Sign-In) + Cloud Firestore with hardened rules (`firestore.rules` & `firebase-blueprint.json`).

## 2. Server Environment Secrets
Configure these variables in the AI Studio **Settings > Secrets** panel (or hosting environment) — never expose them in frontend code:

| Variable | Purpose |
| :--- | :--- |
| `GEMINI_API_KEY` | Required for BWD-XMD AI & the 12+ AI Agents |
| `APP_URL` | Public HTTPS origin of the deployed app |
| `MPESA_ENV` | `sandbox` or `production` |
| `MPESA_CONSUMER_KEY` | Safaricom Daraja Consumer Key |
| `MPESA_CONSUMER_SECRET` | Safaricom Daraja Consumer Secret |
| `MPESA_SHORTCODE` | Paybill or Till Shortcode |
| `MPESA_PASSKEY` | Lipa Na M-Pesa Online Passkey |
| `MPESA_CALLBACK_URL` | Public HTTPS URL (`<APP_URL>/api/mpesa/callback`) |
| `WHATSAPP_BRIDGE_URL` | Authorized WhatsApp session bridge base URL (`/pairing-code`, `/qr`, `/disconnect`) |
| `WHATSAPP_CLOUD_API_TOKEN` | Meta WhatsApp Business Cloud API Bearer Token |
| `WHATSAPP_PHONE_NUMBER_ID` | Meta WhatsApp Business Phone Number ID |
| `OPENAI_API_KEY` | Optional OpenAI provider key |
| `ANTHROPIC_API_KEY` | Optional Anthropic provider key |

## 3. Administrator Access & Custom Domain (`bwdxmd.co.ke`)
- Primary administrator email: `bushgeorge477@gmail.com` (enforced via verified token in `firestore.rules` and `src/server/firebaseAdmin.ts`).
- Additional administrators can be added in the Admin Control Panel under **User Management**.
- **Domain Setup**: Point `bwdxmd.co.ke` A/CNAME DNS records to your Cloud Run / hosting deployment target and configure `APP_URL=https://bwdxmd.co.ke` once DNS and SSL provisioning complete.

## 4. Maintenance & Backups
- Use **Admin Control Panel > Export JSON Backup** to download ecosystem configuration and summaries.
- To update Firestore security rules, validate with `npx eslint firestore.rules` and deploy via Firebase rules deployment.
