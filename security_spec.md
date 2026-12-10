# Hollowflame Firestore Security Specification

## 1. Data Invariants
1. **Strict Owner Isolation**: `/users/{userId}` can ONLY be read, created, or updated by an authenticated, email-verified user whose `request.auth.uid == userId`. No user can list `/users` or read another player's progress.
2. **No PII Exposure**: Only game progression fields (`displayName`, `coins`, `bestScore`, `totalKills`, `pvpWins`, `dailyStreak`, `lastDailyClaim`, `equippedWeapon`, `equippedOutfit`, `ownedWeapons`, `ownedOutfits`, `createdAt`, `updatedAt`) are stored—no email, phone, or address fields.
3. **Immutable Identity & Creation Timestamp**: `uid` and `createdAt` can never change after creation.
4. **Server-Authoritative Timestamps**: `createdAt` on create and `updatedAt` on create/update must equal `request.time`.
5. **Bounded Arrays & Safe Numbers**: `ownedWeapons` and `ownedOutfits` are bounded (`size() >= 1 && size() <= 16`) with string element checks; numeric counters are non-negative and bounded within safe integers (`<= 100000000`).

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated Read**: `get /users/alice` with `auth == null`.
2. **Cross-User Read**: `get /users/bob` while signed in as `alice`.
3. **Collection Scrape**: `list /users` while signed in as `alice`.
4. **Unverified Email Write**: `create /users/alice` with `email_verified: false`.
5. **Identity Spoofing**: `create /users/alice` with payload `{ uid: "bob", ... }`.
6. **Shadow / Ghost Field Injection**: `update /users/alice` adding `{ isAdmin: true }`.
7. **Immutable Field Tampering**: `update /users/alice` changing `createdAt` or `uid`.
8. **Client-Forged Timestamp**: `create /users/alice` with client timestamp != `request.time`.
9. **Path ID Poisoning**: `create /users/../../etc/passwd` or 200-char ID.
10. **Oversized String DoW Attack**: `update /users/alice` with 10KB `displayName`.
11. **Unbounded Array Flood**: `update /users/alice` with 50 entries in `ownedWeapons`.
12. **Negative / Invalid Type Poisoning**: `update /users/alice` with `coins: -500` or `coins: "999999"`.
