# GEOFRED Security Specification & Threat Model (Phase 0)

## 1. Data Invariants
1. **Identity Integrity**: Every public profile (`usersPublic/{userId}`), private profile (`usersPrivate/{userId}`), post (`posts/{postId}`), comment, like, report, live status update, help request, chat message, and trust event MUST match `request.auth.uid` on creation and verify `request.auth.token.email_verified == true`.
2. **PII Isolation**: Emails, phone numbers, and private Saved Place items live ONLY under `usersPrivate/{userId}` and are strictly owner-only (`request.auth.uid == userId`). Zero PII is stored in `usersPublic`.
3. **Trust Score Integrity**: A user creating a profile starts strictly with `trustScore == 100`, `peopleHelped == 0`, `liveUpdates == 0`, `moneyEarned == 0`. Users cannot arbitrarily set their own `trustScore` on update; Trust Score changes happen via bounded increments (`+5` or `+10`) or verified report penalties (`-20`) with a matching `trustEvents` ledger record or owner-restricted action.
4. **Master Gate on Subcollections**:
   - `posts/{postId}/comments|likes|reports` verify `exists(/databases/$(database)/documents/posts/$(postId))`.
   - `chats/{chatId}/messages` verify via `get(/databases/$(database)/documents/chats/$(chatId))` that `request.auth.uid in parent.data.participants`.
5. **Terminal State Locking**: Once a `helpRequests/{requestId}` document reaches `status == 'completed'`, it can never be mutated again.
6. **Temporal & ID Integrity**: All `createdAt`/`updatedAt` timestamps equal `request.time`. All document IDs match `^[a-zA-Z0-9_-]+$` with max length 128.

## 2. Dirty Dozen Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Identity Spoofing on Post**: `POST /posts/p1` with `authorUid: "other_uid"` when signed in as `"attacker_uid"`.
2. **Self-Assigned Trust Score Inflation on Registration**: `PUT /usersPublic/attacker_uid` with `trustScore: 999`.
3. **Shadow Ghost Field Injection**: `PUT /usersPublic/attacker_uid` with extra undeclared field `isVerifiedAdmin: true`.
4. **PII Snooping**: `GET /usersPrivate/victim_uid` signed in as `"attacker_uid"`.
5. **Unverified Email Write**: `POST /posts/p2` with `request.auth.token.email_verified == false`.
6. **ID Poisoning**: `POST /posts/` + 200-char/invalid-char ID containing `/../` or `$`.
7. **Client Timestamp Forgery**: `POST /posts/p3` with `createdAt: "1999-01-01T00:00:00Z"` instead of server `request.time`.
8. **Chat Eavesdropping / Injection**: `GET /chats/chat_ab/messages/m1` or `POST` when `"attacker_uid"` is not in `participants`.
9. **Terminal State Re-opening**: `UPDATE /helpRequests/h1` changing `status` back from `'completed'` to `'open'`.
10. **Post Author Impersonation on Delete**: `DELETE /posts/victim_post` by `"attacker_uid"`.
11. **Oversized String DoS**: `POST /posts/p4` with `content` length `> 2000` characters.
12. **Unbounded Array Injection**: `POST /chats/c1` with `participants` array of 20 UIDs instead of strictly 2 participants.
