# Security Specification — EXAMIFY

## 1. Data Invariants
1. Every document under `/users/{userId}` and its subcollections (`settings`, `subjects`, `pdfs`, `questions`, `tests`, `attempts`, `activities`) belongs strictly to the verified authenticated owner (`request.auth.uid == userId && request.auth.token.email_verified == true`).
2. Every subcollection write requires the parent `/users/{userId}` profile document to exist (`exists(...)`), preventing orphaned records.
3. No `list` query uses `get()` or `exists()`; `allow list` validates `isOwner(userId)` and `resource.data.uid == request.auth.uid`.
4. All string fields enforce explicit `.size()` bounds; all array fields (`options`, `questionIds`) enforce strict size limits and element type checks.
5. `createdAt` and `uid` fields are immutable after creation; timestamps (`createdAt`, `updatedAt`, `completedAt`) must equal `request.time`.
6. Once a `TestSession` reaches terminal `status == 'completed'`, it cannot be mutated back to `ready` or `in_progress`.

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. Cross-user profile read/write: User B attempts `get`/`update` on `/users/userA`.
2. Unverified email write: Authenticated user with `email_verified: false` creates `/users/{uid}/subjects/sub1`.
3. Identity spoofing on create: User A creates `/users/userA/subjects/sub1` with `uid: "userB"`.
4. Shadow/ghost field injection: Create `Subject` with extra key `isAdmin: true`.
5. ID poisoning: Create `/users/userA/questions/../../../bad` or 500-char ID.
6. Client timestamp forgery: Create `TestAttempt` with `completedAt` in the past instead of `request.time`.
7. Immutable field mutation: Update `Subject` changing `createdAt` or `uid`.
8. Terminal state unlock: Update `TestSession` from `status: "completed"` back to `"in_progress"`.
9. Unbounded array exhaustion: Create `TestSession` with 500 `questionIds` or `Question` with 12 options.
10. Invalid option type: Create `Question` where `options[0]` is a number instead of a string.
11. Out-of-bounds string: Create `Question` with `prompt` exceeding 1200 characters.
12. Unscoped collection read/list: User B attempts `list` on `/users/userA/attempts`.
