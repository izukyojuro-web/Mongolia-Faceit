# MONGOL FACEIT — Firestore Security Spec (Phase 0)

## Collections & Access Matrix
1. `/players_public/{playerId}`
   - `get`: Any authenticated user with verified email (`isVerifiedUser()`).
   - `list`: Any authenticated verified user with bounded query (`request.query.limit != null && request.query.limit <= 50`).
   - `create`: Only `playerId == request.auth.uid` (verified user) or Owner Admin; `playerId` inside doc must equal path `{playerId}`; strictly validates zero PII (no `email`), bounded strings/integers, `createdAt == request.time`, `updatedAt == request.time`. Non-admins cannot set `isVerified: true`, `isPremium: true`, or `standoffVerified: true` on creation.
   - `update`: Owner (`isOwner(playerId)`) can update display/competitive snapshot fields within bounded ranges while keeping `playerId`, `createdAt`, `isVerified`, `isPremium`, `standoffVerified` unchanged; Owner Admin (`isAdmin()`) may update verification/premium flags.
   - `delete`: Owner Admin only.

2. `/users_private/{userId}`
   - `get`: Owner (`isOwner(userId)`) or Owner Admin (`isAdmin()`).
   - `list`: Owner Admin only (`isAdmin()`).
   - `create`: Owner (`isOwner(userId)`) with `uid == userId`, `email == request.auth.token.email`, `role == 'player'` (unless `isAdmin()`), `createdAt == request.time`, `updatedAt == request.time`.
   - `update`: Owner can update `selectedFrameId`, `equippedBadgeIds`, `showcasedTrophyIds`, `updatedAt == request.time` (`uid`, `email`, `role`, `createdAt` immutable for non-admins); Owner Admin can update `role`.
   - `delete`: Owner Admin only.

3. `/standoff_accounts/{userId}`
   - `get`: Owner (`isOwner(userId)`) or Owner Admin (`isAdmin()`).
   - `list`: Owner Admin only (`isAdmin()`).
   - `create`: Owner (`isOwner(userId)`) with `userId == request.auth.uid`, valid numeric `gameUid` (`^[0-9]{6,15}$`), `sourceType == 'manual'`, `verifiedStatus == 'unverified'` (unless `isAdmin()`), `createdAt == request.time`, `updatedAt == request.time`.
   - `update`: Owner can update `gameUid`, `nickname`, `avatarUrl`, `updatedAt == request.time` while resetting/keeping `verifiedStatus == 'unverified'` and `sourceType == 'manual'` unless `isAdmin()`; `userId` and `createdAt` immutable.
   - `delete`: Owner (`isOwner(userId)`) or Owner Admin (`isAdmin()`).

4. `/test/connection`
   - `get`: `isAuthenticated()` (used solely for client connectivity check).
   - `list`, `write`: `false`.

5. Default Catch-all `/{document=**}`
   - `read, write`: `false`.

## Dirty Dozen Attack Checks
- Unauthenticated read/write -> Denied (`isVerifiedUser()` / `isAuthenticated()`).
- Unverified email JWT (`email_verified == false`) attempting admin or owner write -> Denied (`isVerifiedUser()`).
- Non-owner reading `/users_private/{otherUid}` or `/standoff_accounts/{otherUid}` -> Denied.
- Non-admin attempting `list` on `/users_private` or `/standoff_accounts` -> Denied.
- Privilege escalation (`role: 'admin'`, `isPremium: true`, `isVerified: true`, `verifiedStatus: 'verified'`) via client write -> Denied.
- Oversized string/array injection (`nickname` > 32 chars, `equippedBadgeIds` > 6 items) -> Denied.
- Backdated/spoofed `createdAt` or `updatedAt` -> Denied (`== request.time`).
- Extra unexpected keys (`__proto__`, `admin`, `email` inside `players_public`) -> Denied (`hasOnly`).
