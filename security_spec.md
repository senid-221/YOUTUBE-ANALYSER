# CreatorPilot AI Security Specification (Firestore Rules)

## Data Invariants
1. **Strict Tenant Isolation**: Every document in `youtube_channels`, `channel_audits`, `originality_reports`, `copyright_cases`, `seo_generations`, `competitor_channels`, `content_calendar`, `ai_conversations`, and `notifications` MUST carry `ownerId == request.auth.uid` on creation and preserve `ownerId` immutably on update.
2. **PII Isolation**: `/users/{userId}` documents contain user email and preferences and are strictly readable/writable only by `userId == request.auth.uid` with `email_verified == true`. Blanket `list` queries on `/users` are denied.
3. **Subcollection Master Gate**: Messages under `/ai_conversations/{convId}/messages/{messageId}` must verify via `get()` that the parent conversation belongs to `request.auth.uid`.
4. **Temporal & Schema Integrity**: Every document enforces exact `keys().hasAll(...)` and `keys().hasOnly(...)`, string length boundaries, enum allowlists, bounded arrays, valid ID regex (`^[a-zA-Z0-9_\-]+$`), and server timestamp equality (`request.time`).
5. **Terminal State Locking**: Resolved `copyright_cases` (`status == 'resolved'`) cannot be mutated back to open states without creating a new case.
6. **Billing Plan Integrity**: New user profiles initialize with `plan == 'free'`, and client updates cannot mutate `plan`; paid tiers (`pro`, `studio`) are verified strictly server-side through Stripe.

## Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. Unauthenticated read/write on `/users/u1` -> Denied (`request.auth == null`).
2. Unverified email user writing to `/content_calendar/c1` (`email_verified: false`) -> Denied.
3. Cross-tenant `get` on `/youtube_channels/ch1` owned by `userB` from `userA` -> Denied.
4. Cross-tenant `list` on `/copyright_cases` without `where('ownerId', '==', uid)` -> Denied by `resource.data.ownerId == request.auth.uid`.
5. Identity spoofing on create: `ownerId: "victimUid"` by `attackerUid` -> Denied.
6. Shadow field injection on create/update: adding `isAdmin: true` or `planOverride: "studio"` -> Denied by `hasOnly(...)`.
7. Document ID poisoning: `/content_calendar/` with 500-char or `/` ID -> Denied by `isValidId()`.
8. Oversized payload DoS: 50KB `notes` or `reportMarkdown` exceeding maxLength -> Denied.
9. Array flooding: `tags` array with > 30 items or non-string first element -> Denied.
10. Client-forged timestamp: `createdAt: "2020-01-01"` instead of `request.time` -> Denied.
11. Immutable field mutation: changing `ownerId` or `createdAt` during `update` -> Denied.
12. Orphaned/hijacked subcollection write: writing `/ai_conversations/{convOwnedByB}/messages/m1` by `userA` -> Denied by Master Gate `get()`.
