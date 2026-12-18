/**
 * Pure review validation, schema bounds, and sorting helpers.
 * All min/max lengths and allowed enum values mirror `firebase-blueprint.json`
 * and `firestore.rules` verbatim.
 */

export const REVIEWER_TYPES = [
  'company',
  'colleague',
  'friend',
  'individual',
] as const;

export type ReviewerType = (typeof REVIEWER_TYPES)[number];

export const REVIEWER_TYPE_LABELS: Record<ReviewerType, string> = {
  company: 'Company',
  colleague: 'Colleague',
  friend: 'Friend',
  individual: 'Individual',
};

export const REVIEW_LIMITS = {
  authorNameMin: 2,
  authorNameMax: 80,
  companyOrRoleMax: 100,
  ratingMin: 1,
  ratingMax: 5,
  messageMin: 8,
  messageMax: 1000,
  listLimit: 50,
} as const;

export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;

export const ADMIN_EMAIL = 'aleksandre.shanidze.1@btu.edu.ge';

export interface ReviewDraft {
  authorName: string;
  reviewerType: ReviewerType;
  companyOrRole: string;
  rating: number;
  message: string;
}

export interface ReviewRecord {
  id: string;
  /** Optional for legacy reviews created before sign-in was removed. */
  authorUid?: string;
  authorName: string;
  reviewerType: ReviewerType;
  companyOrRole: string;
  rating: number;
  message: string;
  status: 'published';
  createdAtMs: number;
}

export interface ReviewValidationResult {
  valid: boolean;
  error: string | null;
  sanitized: ReviewDraft;
}

export function isReviewerType(value: unknown): value is ReviewerType {
  return typeof value === 'string' && (REVIEWER_TYPES as readonly string[]).includes(value);
}

/** Validates and trims a user's review draft before writing to Firestore. */
export function validateReviewDraft(draft: ReviewDraft): ReviewValidationResult {
  const authorName = draft.authorName.trim();
  const companyOrRole = draft.companyOrRole.trim();
  const message = draft.message.trim();
  const rating = Number(draft.rating);
  const reviewerType = draft.reviewerType;

  const sanitized: ReviewDraft = {
    authorName: authorName.slice(0, REVIEW_LIMITS.authorNameMax),
    reviewerType,
    companyOrRole: companyOrRole.slice(0, REVIEW_LIMITS.companyOrRoleMax),
    rating,
    message: message.slice(0, REVIEW_LIMITS.messageMax),
  };

  if (authorName.length < REVIEW_LIMITS.authorNameMin) {
    return {
      valid: false,
      error: `Please enter your name (at least ${REVIEW_LIMITS.authorNameMin} characters).`,
      sanitized,
    };
  }
  if (authorName.length > REVIEW_LIMITS.authorNameMax) {
    return {
      valid: false,
      error: `Name must be ${REVIEW_LIMITS.authorNameMax} characters or fewer.`,
      sanitized,
    };
  }
  if (!isReviewerType(reviewerType)) {
    return { valid: false, error: 'Please select how you know Aleksandre.', sanitized };
  }
  if (companyOrRole.length > REVIEW_LIMITS.companyOrRoleMax) {
    return {
      valid: false,
      error: `Company or role must be ${REVIEW_LIMITS.companyOrRoleMax} characters or fewer.`,
      sanitized,
    };
  }
  if (!Number.isInteger(rating) || rating < REVIEW_LIMITS.ratingMin || rating > REVIEW_LIMITS.ratingMax) {
    return { valid: false, error: 'Please choose a rating between 1 and 5.', sanitized };
  }
  if (message.length < REVIEW_LIMITS.messageMin) {
    return {
      valid: false,
      error: `Please write at least ${REVIEW_LIMITS.messageMin} characters.`,
      sanitized,
    };
  }
  if (message.length > REVIEW_LIMITS.messageMax) {
    return {
      valid: false,
      error: `Review must be ${REVIEW_LIMITS.messageMax} characters or fewer.`,
      sanitized,
    };
  }

  return { valid: true, error: null, sanitized };
}

/** Sorts published reviews newest-first with deterministic ID tie-breaker. */
export function sortReviewsNewestFirst(reviews: readonly ReviewRecord[]): ReviewRecord[] {
  return [...reviews].sort((a, b) => {
    if (b.createdAtMs !== a.createdAtMs) return b.createdAtMs - a.createdAtMs;
    return b.id.localeCompare(a.id);
  });
}

/** Computes rounded average rating across reviews, or null when empty. */
export function computeAverageRating(reviews: readonly ReviewRecord[]): number | null {
  if (reviews.length === 0) return null;
  const sum = reviews.reduce((acc, r) => acc + r.rating, 0);
  return Math.round((sum / reviews.length) * 10) / 10;
}

/** Formats a timestamp cleanly as e.g. "Dec 17, 2026". */
export function formatReviewDate(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return 'Just now';
  try {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(new Date(ms));
  } catch {
    return '';
  }
}
