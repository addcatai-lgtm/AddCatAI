# OmniRouter Firestore Security Specification

## 1. Data Invariants
1. User profile documents at `/users/{userId}` contain PII (`email`) and are strictly readable and writable only by the authenticated owner whose `uid` matches `userId` with `email_verified == true`.
2. API key records at `/apiKeys/{keyId}` store only the SHA-256 `keyHash` (64 lowercase hex characters) and masked `keyPrefix`. Once a key's `status` transitions to `revoked`, it is permanently locked from any further updates.
3. Usage logs at `/usageLogs/{logId}` are append-only by the authenticated owner (`allow update, delete: if false`) to preserve audit integrity.
4. Playground messages at `/playgroundThreads/{threadId}/messages/{messageId}` require ownership verification of the parent `/playgroundThreads/{threadId}` document via `get()`.
5. Every `create` validates `createdAt == request.time`, and every `update` validates `updatedAt == request.time` plus strict `affectedKeys().hasOnly(...)` allowlists.
6. Every `list` query evaluates `resource.data.ownerId == request.auth.uid`.

## 2. Adversarial Payloads ("Dirty Dozen")
1. **Cross-user profile read**: User B attempts `get /users/{userA}` -> `PERMISSION_DENIED`.
2. **Self-upgrade plan on create**: User A creates `/users/{userA}` with `plan: "enterprise"` -> `PERMISSION_DENIED` (only `"free"` allowed on self-create).
3. **Unverified email write**: User with `email_verified: false` attempts `create /apiKeys/{id}` -> `PERMISSION_DENIED`.
4. **Raw API key shadow field**: Create `/apiKeys/{id}` with extra field `rawSecret: "sk-..."` -> `PERMISSION_DENIED` (`hasOnly`).
5. **Invalid keyHash format**: Create `/apiKeys/{id}` with `keyHash: "short"` -> `PERMISSION_DENIED` (`matches('^[a-f0-9]{64}$')`).
6. **Spoofed ownerId**: User A creates `/apiKeys/{id}` with `ownerId: userB` -> `PERMISSION_DENIED`.
7. **Revoked key reactivation**: Update `/apiKeys/{id}` where existing `status == "revoked"` back to `"active"` -> `PERMISSION_DENIED`.
8. **Mutating immutable keyHash**: Update `/apiKeys/{id}` modifying `keyHash` -> `PERMISSION_DENIED`.
9. **Client-forged timestamp**: Create `/usageLogs/{id}` with `createdAt: "2020-01-01T00:00:00Z"` -> `PERMISSION_DENIED`.
10. **Tampering usage log**: Update or delete `/usageLogs/{id}` -> `PERMISSION_DENIED`.
11. **Oversized ID poisoning**: Create `/playgroundThreads/{150-char-id}` -> `PERMISSION_DENIED` (`isValidId`).
12. **Orphaned message injection**: User B creates `/playgroundThreads/{threadOfUserA}/messages/{msgId}` -> `PERMISSION_DENIED` (Master Gate parent `get()`).
