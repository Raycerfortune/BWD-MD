# BWD-XMD Security Specification

## 1. Data Invariants
1. **Identity & Privilege Isolation**: No user may set `role` (`SUBSCRIBER` or `ADMIN`), `subscriptionStatus` (`ACTIVE`), or elevated `credits` during profile creation or self-update. Only verified admins (`bushgeorge477@gmail.com` with `email_verified == true` or `/admins/{uid}`) may promote roles or manually verify subscriptions.
2. **Payment Integrity**: Users may only create `payment_records` with `status == "PENDING"` and their own `ownerUid == request.auth.uid`. Client SDKs can never transition a payment record to `"VERIFIED"`.
3. **PII Isolation**: User documents (`/users/{userId}`) and trial records (`/tv_trials/{userId}`) contain email and account metadata and are strictly readable only by the owning user (`request.auth.uid == userId`) or an administrator.
4. **Trial One-Per-Account Guarantee**: `/tv_trials/{userId}` binds the document ID to `request.auth.uid`, requires `email_verified == true`, enforces `durationDays <= 7`, pins `startedAt == request.time`, and forbids owners from extending or reactivating an expired/revoked trial.
5. **Master Gate Subcollections**: Messages under `/ai_conversations/{convId}/messages/{msgId}` validate ownership via `get()` on the parent `/ai_conversations/{convId}` document.
6. **Immutable Audit Trail**: `/audit_logs/{logId}` entries require `actorUid == request.auth.uid`, server timestamp `request.time`, and disallow all client updates or deletes.
7. **Admin-Only Catalog & Command Control**: `/commands/{commandId}`, `/channels/{channelId}`, `/subscription_plans/{planId}`, `/whatsapp_bots/{botId}`, and `/integrations/{id}` restrict mutations exclusively to verified administrators.
8. **WhatsApp Linked-User Isolation**: `/whatsapp_linked_users/{userId}` binds linking state to the verified owner UID (`request.auth.uid == userId`), allowing only linked users or admins to invoke bot command workflows.
9. **Secret Boundary**: API keys (Gemini, M-Pesa Daraja consumer key/secret/passkey, WhatsApp Cloud API tokens) are never stored in Firestore documents; `/integrations/{id}` stores endpoint metadata only and is admin-only.

## 2. Adversarial Payloads Blocked by Rules
1. **Self-Role Escalation on Signup**: `POST /users/{uid}` with `{ role: "ADMIN", subscriptionStatus: "ACTIVE", credits: 999999 }` -> `PERMISSION_DENIED`.
2. **Self-Subscription Activation on Update**: `PATCH /users/{uid}` with `{ subscriptionStatus: "ACTIVE" }` -> `PERMISSION_DENIED`.
3. **Email Spoofing Admin Bypass**: Token with `email: "bushgeorge477@gmail.com"` and `email_verified: false` attempting admin write -> `PERMISSION_DENIED`.
4. **Cross-User PII Read**: Non-admin user reading `/users/{otherUid}` or `/tv_trials/{otherUid}` -> `PERMISSION_DENIED`.
5. **Forged Verified Payment Record**: User creating `/payment_records/{id}` with `{ status: "VERIFIED", mpesaReceipt: "FAKE123" }` -> `PERMISSION_DENIED`.
6. **Duplicate or Extended Trial Tampering**: User updating `/tv_trials/{uid}` with `{ durationDays: 30, status: "ACTIVE" }` -> `PERMISSION_DENIED`.
7. **Unauthenticated or Non-Admin Command Override**: Regular user writing `/commands/{id}` -> `PERMISSION_DENIED`.
8. **Cross-User AI Conversation Hijack**: User reading `/ai_conversations/{otherConvId}/messages/{msgId}` -> `PERMISSION_DENIED`.
9. **Resource Poisoning via Oversized ID**: Creating `/downloads/{2000_char_id}` -> `PERMISSION_DENIED`.
10. **Client Timestamp Tampering**: Creating `/support_tickets/{id}` or `/tv_trials/{uid}` with backdated `createdAt` (`!= request.time`) -> `PERMISSION_DENIED`.
11. **Audit Log Tampering**: Updating or deleting `/audit_logs/{id}` -> `PERMISSION_DENIED`.
12. **Secret Integration Scraping**: Regular user listing `/integrations` -> `PERMISSION_DENIED`.
