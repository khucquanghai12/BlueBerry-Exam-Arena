# Security Specification — Blueberry Exam Arena (Firestore)

## 1. Data Invariants
1. **Strict Ownership Isolation**: Every document in `/users/{userId}`, `/users/{userId}/exams/{examId}`, and `/users/{userId}/history/{historyId}` belongs exclusively to `userId` (`request.auth.uid`). No other user can `get`, `list`, `create`, `update`, or `delete` them.
2. **Verified Identity**: All reads/writes require `request.auth != null && request.auth.token.email_verified == true`.
3. **Immutable Ownership & Timestamps**: `uid`, `ownerId`, and `createdAt` cannot be modified after creation. `createdAt` on create and `updatedAt` on create/update must equal `request.time`.
4. **No Shadow Fields**: Every `create` verifies `keys().hasAll(...)` and `keys().hasOnly(...)`; every `update` verifies `diff(existing()).affectedKeys().hasOnly(...)`.
5. **Bounded Payloads**: Every string enforces `.size()` limits, `durationMinutes` is bounded `1..300`, `questions` and `wrongQuestions` are bounded `<= 150` items with first-element type check when non-empty.
6. **Path ID Hardening**: Every single-document target (`get`, `create`, `update`, `delete`) validates `isValidId(id)` matching `^[a-zA-Z0-9_\-]+$` and `<= 128` chars.
7. **PII Isolation**: User email lives solely in `/users/{userId}` which is readable only by `isOwner(userId)`.
8. **Secure List Queries**: `allow list` on `/users/{userId}/exams` and `/users/{userId}/history` requires `isOwner(userId)` AND `resource.data.ownerId == request.auth.uid`.

## 2. The "Dirty Dozen" Attack Payloads (All Must Fail with `PERMISSION_DENIED`)
1. Unauthenticated read of `/users/alice/exams/e1`.
2. Authenticated user `bob` attempting `get` on `/users/alice` (PII leak).
3. Authenticated user `bob` attempting `list` on `/users/alice/exams`.
4. Unverified email token (`email_verified: false`) attempting `create` on `/users/alice/exams/e1`.
5. Identity spoof: `alice` creating `/users/alice/exams/e1` with `ownerId: "bob"`.
6. Ghost/Shadow field injection: `alice` creating `/users/alice` with `isAdmin: true`.
7. Ghost/Shadow field update: `alice` updating `/users/alice` with `{ nickname: "A", role: "superadmin" }`.
8. Immutable field tampering: `alice` updating `/users/alice/exams/e1` to change `ownerId` or `createdAt`.
9. Client timestamp forgery: `alice` creating `/users/alice/exams/e1` with `createdAt: 123456789` instead of `request.time`.
10. ID poisoning: `alice` creating `/users/alice/exams/<1500-char-invalid-id>`.
11. Unbounded array/string DoS: `alice` creating an exam with `title` length 5000 or `questions` length 500.
12. Invalid enum injection: `alice` creating `/users/alice/history/h1` with `mode: "hacked_mode"` or `/users/alice` with `avatarId: "unknown"`.
