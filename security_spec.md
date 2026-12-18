# Firestore Security Specification (`reviews`)

## 1. Data Invariants

1. **Default Deny**: Every path not explicitly matched under `/databases/{database}/documents` is denied for all reads and writes.
2. **PII Isolation**: Public `/reviews/{reviewId}` documents never store `email`, `phone`, `address`, `photoURL`, or any account identifier. Any ghost/shadow field is rejected by `keys().hasOnly(...)`.
3. **Public Read of Published Reviews Only**: `get` and `list` on `/reviews/{reviewId}` allow reading documents only when `resource.data.status == 'published'` (and `request.query.limit <= 50` on `list`). `get` also enforces `isValidId(reviewId)` and `resource != null`.
4. **Open Name-Only Submission (No Sign-In)**: By explicit product requirement, visitors may submit a review (`create`) without authenticating by providing a public display name and message. Because writes are unauthenticated, every `create` is strictly guarded by `isValidId(reviewId)`, exact allowlisted keys (`hasAll` + `hasOnly`), type and length bounds, server timestamp equality, and zero database reads inside `allow create`.
5. **Temporal Integrity**: On `create`, `createdAt` must strictly equal `request.time` (server timestamp). Client-supplied or backdated timestamps are rejected.
6. **Strict Schema & Bounds** (synchronized verbatim with `firebase-blueprint.json` and `src/utils/reviewValidation.ts`):
   - `authorName`: `string`, `2..80`, `trim().size() >= 2`
   - `reviewerType`: `'company' | 'colleague' | 'friend' | 'individual'`
   - `companyOrRole`: `string`, `0..100`
   - `rating`: `int`, `1..5`
   - `message`: `string`, `8..1000`, `trim().size() >= 8`
   - `status`: `'published'`
   - `createdAt`: `timestamp` equal to `request.time`
7. **Immutability After Publication**: `allow update: if false;` — once published, reviews cannot be altered or vandalized by unauthenticated or non-admin clients.
8. **Admin-Only Deletion & Locked Allowlist**:
   - Only a verified administrator (`request.auth != null`, `request.auth.token.email_verified == true`, and either `email == 'aleksandre.shanidze.1@btu.edu.ge'` or a UID document in `/admins/{uid}`) may delete a review.
   - `/admins/{userId}` is completely closed (`allow read, write: if false;`) to client reads and writes.

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Return `PERMISSION_DENIED`)

1. **Missing Required Field**: `CREATE /reviews/rev1` omitting `authorName`, `message`, or `createdAt`.
2. **Shadow / Ghost Field Injection**: Valid payload plus `"isVerified": true` or `"authorUid": "fake"`.
3. **PII Injection**: Valid payload plus `"email": "victim@example.com"` or `"phone": "12345"`.
4. **Path ID Poisoning**: Creating or reading `/reviews/bad.id!with$chars`, empty ID, or an ID exceeding 128 characters.
5. **Backdated / Client Timestamp**: Creating a review with `createdAt: "2020-01-01T00:00:00Z"` (or a client `Timestamp`) instead of `request.time`.
6. **Message / Field Oversize (Denial of Wallet)**: `message` > 1,000 chars, `authorName` > 80 chars, or `companyOrRole` > 100 chars.
7. **Invalid Enum / Value Poisoning**: `reviewerType: "ceo"`, `rating: 99`, `rating: 0`, `rating: 4.5` (float), or `status: "draft"`.
8. **Too-Short or Whitespace-Only Fields**: `authorName: "A"`, `authorName: "   "`, `message: "nice"`, or `message: "          "`.
9. **Wrong Field Types**: `rating: "5"` (string), `companyOrRole: null`, or `authorName: 12345`.
10. **Any Client Update (Vandalism / Tampering)**: Anonymous user, signed-in user, or even admin attempting `UPDATE /reviews/rev1` to alter `message`, `rating`, `status`, or `createdAt`.
11. **Unauthorized Delete**: Unauthenticated user (`auth = null`) or regular verified user (`user_2`) attempting `DELETE /reviews/rev1`.
12. **Admin Escalation, Unverified Admin Spoof & Unbounded List**: Client reading/writing `/admins/u1`, unverified user with `email: "aleksandre.shanidze.1@btu.edu.ge", email_verified: false` deleting a review, or `LIST /reviews` with `limit > 50`, missing `limit`, or missing `status == 'published'` filter.
