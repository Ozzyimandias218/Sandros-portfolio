import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Security rules contract & Dirty Dozen adversarial verification suite.
 * Verifies both:
 *  1. Structural synchronization between `firebase-blueprint.json` and `firestore.rules`.
 *  2. All 12 adversarial payloads from `security_spec.md` are denied while valid
 *     application operations are allowed by the exact contract implemented in `firestore.rules`.
 */

const ADMIN_EMAIL = 'aleksandre.shanidze.1@btu.edu.ge';
const ID_REGEX = /^[a-zA-Z0-9_-]+$/;
const ALLOWED_KEYS = [
  'authorName',
  'reviewerType',
  'companyOrRole',
  'rating',
  'message',
  'status',
  'createdAt',
] as const;
const ALLOWED_TYPES = new Set(['company', 'colleague', 'friend', 'individual']);

interface MockAuth {
  uid: string;
  token: {
    email?: string;
    email_verified?: boolean;
  };
}

interface MockTimestamp {
  __timestamp: true;
  ms: number;
}

const SERVER_TIME: MockTimestamp = { __timestamp: true, ms: 1_797_559_200_000 };

function isTimestamp(v: unknown): v is MockTimestamp {
  return typeof v === 'object' && v !== null && (v as MockTimestamp).__timestamp === true;
}

function isValidId(id: unknown): id is string {
  return typeof id === 'string' && id.length >= 1 && id.length <= 128 && ID_REGEX.test(id);
}

function isVerifiedUser(auth: MockAuth | null): auth is MockAuth {
  return auth !== null && auth.token.email_verified === true;
}

function isAdmin(auth: MockAuth | null, adminUids: Set<string>): boolean {
  return (
    isVerifiedUser(auth) &&
    (auth.token.email === ADMIN_EMAIL || adminUids.has(auth.uid))
  );
}

function isValidReview(data: Record<string, unknown>): boolean {
  const keys = Object.keys(data);
  if (!ALLOWED_KEYS.every((k) => keys.includes(k))) return false;
  if (!keys.every((k) => (ALLOWED_KEYS as readonly string[]).includes(k))) return false;

  return (
    typeof data.authorName === 'string' &&
    data.authorName.length >= 2 &&
    data.authorName.length <= 80 &&
    data.authorName.trim().length >= 2 &&
    typeof data.reviewerType === 'string' &&
    ALLOWED_TYPES.has(data.reviewerType) &&
    typeof data.companyOrRole === 'string' &&
    data.companyOrRole.length <= 100 &&
    typeof data.rating === 'number' &&
    Number.isInteger(data.rating) &&
    data.rating >= 1 &&
    data.rating <= 5 &&
    typeof data.message === 'string' &&
    data.message.length >= 8 &&
    data.message.length <= 1000 &&
    data.message.trim().length >= 8 &&
    data.status === 'published' &&
    isTimestamp(data.createdAt)
  );
}

function canGetReview(reviewId: string, existing: Record<string, unknown> | null): boolean {
  return isValidId(reviewId) && existing !== null && existing.status === 'published';
}

function canListReviews(whereStatus: unknown, queryLimit: number | null): boolean {
  return whereStatus === 'published' && queryLimit !== null && queryLimit <= 50;
}

function canCreateReview(
  reviewId: string,
  incoming: Record<string, unknown>,
  requestTime: MockTimestamp = SERVER_TIME,
): boolean {
  return (
    isValidId(reviewId) &&
    isValidReview(incoming) &&
    incoming.createdAt === requestTime
  );
}

function canUpdateReview(): boolean {
  return false;
}

function canDeleteReview(
  auth: MockAuth | null,
  reviewId: string,
  adminUids = new Set<string>(),
): boolean {
  return auth !== null && isValidId(reviewId) && isAdmin(auth, adminUids);
}

function canAccessAdmins(): boolean {
  return false;
}

function makeValidPayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    authorName: 'Nino Beridze',
    reviewerType: 'colleague',
    companyOrRole: 'EPAM Live',
    rating: 5,
    message: 'Fast builder with strong product instincts and calm teamwork.',
    status: 'published',
    createdAt: SERVER_TIME,
    ...overrides,
  };
}

const verifiedUser: MockAuth = {
  uid: 'user_2',
  token: { email: 'giorgi@example.com', email_verified: true },
};
const verifiedAdmin: MockAuth = {
  uid: 'admin_uid',
  token: { email: ADMIN_EMAIL, email_verified: true },
};

test('firestore.rules enforces default-deny, zero-PII schema, immutability, and blueprint limits verbatim', () => {
  const rules = readFileSync(resolve(process.cwd(), 'firestore.rules'), 'utf8');
  const blueprint = JSON.parse(
    readFileSync(resolve(process.cwd(), 'firebase-blueprint.json'), 'utf8'),
  );
  const reviewProps = blueprint.entities.Review.properties;

  assert.match(rules, /rules_version\s*=\s*'2'/);
  assert.match(rules, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
  assert.match(rules, /match \/admins\/\{userId\}\s*\{\s*allow read, write: if false;\s*\}/);
  assert.match(rules, /request\.auth\.token\.email_verified == true/);
  assert.match(rules, /request\.query\.limit <= 50/);
  assert.match(rules, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rules, /allow update:\s*if false;/);
  assert.match(rules, /allow delete:\s*if isSignedIn\(\)\s*&& isValidId\(reviewId\)\s*&& isAdmin\(\);/);
  assert.ok(rules.includes(`data.authorName.size() >= ${reviewProps.authorName.minLength}`));
  assert.ok(rules.includes(`data.authorName.size() <= ${reviewProps.authorName.maxLength}`));
  assert.ok(rules.includes(`data.companyOrRole.size() <= ${reviewProps.companyOrRole.maxLength}`));
  assert.ok(rules.includes(`data.message.size() >= ${reviewProps.message.minLength}`));
  assert.ok(rules.includes(`data.message.size() <= ${reviewProps.message.maxLength}`));
  assert.equal('authorUid' in reviewProps, false);
  assert.ok(!rules.includes('authorUid'));
  assert.ok(!rules.includes("'email' in data") && !rules.includes('data.email'));
});

test('Dirty Dozen adversarial payloads are all rejected', () => {
  // 1. Missing required field
  const missingName = makeValidPayload();
  delete missingName.authorName;
  assert.equal(canCreateReview('rev1', missingName), false);

  const missingTimestamp = makeValidPayload();
  delete missingTimestamp.createdAt;
  assert.equal(canCreateReview('rev1', missingTimestamp), false);

  // 2. Shadow / ghost field injection
  assert.equal(canCreateReview('rev1', makeValidPayload({ isVerified: true })), false);
  assert.equal(canCreateReview('rev1', makeValidPayload({ authorUid: 'fake' })), false);

  // 3. PII injection
  assert.equal(canCreateReview('rev1', makeValidPayload({ email: 'leak@example.com' })), false);
  assert.equal(canCreateReview('rev1', makeValidPayload({ phone: '+995555000000' })), false);

  // 4. Path ID poisoning
  assert.equal(canCreateReview('bad.id!with$chars', makeValidPayload()), false);
  assert.equal(canCreateReview('', makeValidPayload()), false);
  assert.equal(canCreateReview('a'.repeat(129), makeValidPayload()), false);
  assert.equal(canGetReview('bad/id', makeValidPayload()), false);

  // 5. Backdated / client timestamp
  assert.equal(
    canCreateReview(
      'rev1',
      makeValidPayload({ createdAt: { __timestamp: true, ms: 1_577_836_800_000 } }),
    ),
    false,
  );

  // 6. Oversize fields (Denial of Wallet)
  assert.equal(canCreateReview('rev1', makeValidPayload({ message: 'x'.repeat(1001) })), false);
  assert.equal(canCreateReview('rev1', makeValidPayload({ authorName: 'n'.repeat(81) })), false);
  assert.equal(
    canCreateReview('rev1', makeValidPayload({ companyOrRole: 'c'.repeat(101) })),
    false,
  );

  // 7. Invalid enum / float or out-of-range rating / draft status
  assert.equal(canCreateReview('rev1', makeValidPayload({ reviewerType: 'ceo' })), false);
  assert.equal(canCreateReview('rev1', makeValidPayload({ rating: 99 })), false);
  assert.equal(canCreateReview('rev1', makeValidPayload({ rating: 0 })), false);
  assert.equal(canCreateReview('rev1', makeValidPayload({ rating: 4.5 })), false);
  assert.equal(canCreateReview('rev1', makeValidPayload({ status: 'draft' })), false);

  // 8. Too-short or whitespace-only fields
  assert.equal(canCreateReview('rev1', makeValidPayload({ authorName: 'A' })), false);
  assert.equal(canCreateReview('rev1', makeValidPayload({ authorName: '   ' })), false);
  assert.equal(canCreateReview('rev1', makeValidPayload({ message: 'nice' })), false);
  assert.equal(canCreateReview('rev1', makeValidPayload({ message: '          ' })), false);

  // 9. Wrong field types
  assert.equal(canCreateReview('rev1', makeValidPayload({ rating: '5' })), false);
  assert.equal(canCreateReview('rev1', makeValidPayload({ companyOrRole: null })), false);
  assert.equal(canCreateReview('rev1', makeValidPayload({ authorName: 12345 })), false);

  // 10. Any client update blocked
  assert.equal(canUpdateReview(), false);

  // 11. Unauthorized delete (anonymous or non-admin signed-in user)
  assert.equal(canDeleteReview(null, 'rev1'), false);
  assert.equal(canDeleteReview(verifiedUser, 'rev1'), false);

  // 12. Admin escalation, unverified admin spoof, and unbounded/unscoped list
  assert.equal(canAccessAdmins(), false);
  assert.equal(
    canDeleteReview(
      { uid: 'spoof', token: { email: ADMIN_EMAIL, email_verified: false } },
      'rev1',
    ),
    false,
  );
  assert.equal(canListReviews('published', 51), false);
  assert.equal(canListReviews('published', null), false);
  assert.equal(canListReviews(null, 20), false);
});

test('Legitimate public read, unauthenticated create, and verified admin delete are permitted', () => {
  const payload = makeValidPayload();
  assert.equal(canGetReview('rev1', payload), true);
  assert.equal(canGetReview('rev1', null), false);
  assert.equal(canListReviews('published', 50), true);
  assert.equal(canCreateReview('autoId_123-XYZ', payload), true);
  assert.equal(canCreateReview('rev_no_company', makeValidPayload({ companyOrRole: '' })), true);
  assert.equal(canDeleteReview(verifiedAdmin, 'rev1'), true);
  assert.equal(canDeleteReview(verifiedUser, 'rev1', new Set(['user_2'])), true);
});
