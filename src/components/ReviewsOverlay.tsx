import {
  Component,
  useEffect,
  useMemo,
  useState,
  type ErrorInfo,
  type FormEvent,
  type ReactNode,
} from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, Check, PenLine, Star } from 'lucide-react';
import {
  addDoc,
  collection,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  where,
  type Timestamp,
} from 'firebase/firestore';
import {
  FIRESTORE_PRICING_URL,
  FIRESTORE_UPGRADE_URL,
  OperationType,
  db,
  handleFirestoreError,
  isFreeDailyMetricError,
  isQuotaExceededError,
} from '../firebase';
import { PORTFOLIO_CONFIG } from '../config/portfolio';
import {
  REVIEWER_TYPES,
  REVIEWER_TYPE_LABELS,
  REVIEW_LIMITS,
  computeAverageRating,
  formatReviewDate,
  isReviewerType,
  sortReviewsNewestFirst,
  validateReviewDraft,
  type ReviewRecord,
  type ReviewerType,
} from '../utils/reviewValidation';

const REVIEWS_COLLECTION = 'reviews';

type FilterCategory = 'all' | ReviewerType;

interface ReviewsOverlayProps {
  visible: boolean;
  canReturnToRoom: boolean;
  onBack: () => void;
}

interface QuotaBanner {
  isFreeDaily: boolean;
}

interface BoundaryProps {
  onBack: () => void;
  canReturnToRoom: boolean;
  onRetry: () => void;
  children: ReactNode;
}

interface BoundaryState {
  hasError: boolean;
  detail: string | null;
}

/** Isolates Firestore / rendering errors inside the notepad so the 3D scene stays intact. */
class ReviewsErrorBoundary extends Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { hasError: false, detail: null };

  static getDerivedStateFromError(error: Error): BoundaryState {
    let detail: string | null = null;
    try {
      const parsed = JSON.parse(error.message) as { error?: string };
      if (parsed?.error) detail = parsed.error;
    } catch {
      detail = error.message || null;
    }
    return { hasError: true, detail };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Error is already logged with structured FirestoreErrorInfo by handleFirestoreError.
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    const isPermission = this.state.detail?.toLowerCase().includes('permission');
    return (
      <div className="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center">
        <h2 className="font-display text-xl font-semibold text-[#1d1f24]">
          Unable to load reviews right now
        </h2>
        <p className="mt-2 max-w-md text-sm leading-relaxed text-[#52504a]">
          {isPermission
            ? 'This action was blocked by the database security rules. Please check your entry and try again shortly.'
            : 'Something interrupted the connection to the reviews database. Your desk is still right behind this page.'}
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => {
              this.setState({ hasError: false, detail: null });
              this.props.onRetry();
            }}
            className="min-h-[42px] rounded-[8px] bg-[#1d1f24] px-5 text-sm font-medium text-white transition-colors hover:bg-[#32353d]"
          >
            Try again
          </button>
          <button
            type="button"
            onClick={this.props.onBack}
            className="min-h-[42px] rounded-[8px] border border-[#1d1f24]/15 bg-white px-5 text-sm font-medium text-[#1d1f24] transition-colors hover:bg-[#f0eee8]"
          >
            {this.props.canReturnToRoom ? 'Back to desk' : 'Back to portfolio'}
          </button>
        </div>
      </div>
    );
  }
}

function toMillis(value: unknown): number {
  if (!value) return Date.now();
  if (typeof (value as Timestamp).toMillis === 'function') {
    return (value as Timestamp).toMillis();
  }
  return Date.now();
}

function mapDocToReview(id: string, raw: Record<string, unknown>): ReviewRecord | null {
  if (
    typeof raw.authorName !== 'string' ||
    !isReviewerType(raw.reviewerType) ||
    typeof raw.companyOrRole !== 'string' ||
    typeof raw.rating !== 'number' ||
    typeof raw.message !== 'string' ||
    raw.status !== 'published'
  ) {
    return null;
  }
  return {
    id,
    ...(typeof raw.authorUid === 'string' ? { authorUid: raw.authorUid } : {}),
    authorName: raw.authorName,
    reviewerType: raw.reviewerType,
    companyOrRole: raw.companyOrRole,
    rating: raw.rating,
    message: raw.message,
    status: 'published',
    createdAtMs: toMillis(raw.createdAt),
  };
}

interface NotepadBodyProps {
  visible: boolean;
  retryNonce: number;
  onRequestRetry: () => void;
}

function ReviewsNotepadBody({ visible, retryNonce, onRequestRetry }: NotepadBodyProps) {
  const [reviews, setReviews] = useState<ReviewRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [quotaBanner, setQuotaBanner] = useState<QuotaBanner | null>(null);
  const [fatalError, setFatalError] = useState<Error | null>(null);
  const [filter, setFilter] = useState<FilterCategory>('all');

  // Form state
  const [authorName, setAuthorName] = useState('');
  const [reviewerType, setReviewerType] = useState<ReviewerType>('company');
  const [companyOrRole, setCompanyOrRole] = useState('');
  const [rating, setRating] = useState(5);
  const [hoverRating, setHoverRating] = useState<number | null>(null);
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  if (fatalError) {
    throw fatalError;
  }

  // Subscribe to published public reviews only while the notepad is open
  useEffect(() => {
    if (!visible) return;
    setLoading(true);
    setQuotaBanner(null);

    const reviewsQuery = query(
      collection(db, REVIEWS_COLLECTION),
      where('status', '==', 'published'),
      limit(REVIEW_LIMITS.listLimit),
    );

    const unsubscribe = onSnapshot(
      reviewsQuery,
      (snapshot) => {
        const next: ReviewRecord[] = [];
        snapshot.forEach((snap) => {
          const mapped = mapDocToReview(snap.id, snap.data() as Record<string, unknown>);
          if (mapped) next.push(mapped);
        });
        setReviews(sortReviewsNewestFirst(next));
        setLoading(false);
        setQuotaBanner(null);
      },
      (error) => {
        setLoading(false);
        if (isQuotaExceededError(error)) {
          setQuotaBanner({ isFreeDaily: isFreeDailyMetricError(error) });
          return;
        }
        try {
          handleFirestoreError(error, OperationType.LIST, REVIEWS_COLLECTION);
        } catch (wrapped) {
          setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      },
    );

    return unsubscribe;
  }, [visible, retryNonce]);

  const counts = useMemo(() => {
    const map: Record<FilterCategory, number> = {
      all: reviews.length,
      company: 0,
      colleague: 0,
      friend: 0,
      individual: 0,
    };
    for (const r of reviews) {
      map[r.reviewerType] += 1;
    }
    return map;
  }, [reviews]);

  const filteredReviews = useMemo(
    () => (filter === 'all' ? reviews : reviews.filter((r) => r.reviewerType === filter)),
    [reviews, filter],
  );

  const avgRating = useMemo(() => computeAverageRating(reviews), [reviews]);

  const resetForm = () => {
    setAuthorName('');
    setReviewerType('company');
    setCompanyOrRole('');
    setRating(5);
    setHoverRating(null);
    setMessage('');
    setFormError(null);
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submitting) return;

    setFormError(null);
    setFormSuccess(null);

    const validation = validateReviewDraft({
      authorName,
      reviewerType,
      companyOrRole,
      rating,
      message,
    });

    if (!validation.valid) {
      setFormError(validation.error);
      return;
    }

    const { sanitized } = validation;
    setSubmitting(true);

    try {
      await addDoc(collection(db, REVIEWS_COLLECTION), {
        authorName: sanitized.authorName,
        reviewerType: sanitized.reviewerType,
        companyOrRole: sanitized.companyOrRole,
        rating: sanitized.rating,
        message: sanitized.message,
        status: 'published',
        createdAt: serverTimestamp(),
      });
      resetForm();
      setFormSuccess('Thank you — your review is now live for everyone to read.');
    } catch (error) {
      if (isQuotaExceededError(error)) {
        setQuotaBanner({ isFreeDaily: isFreeDailyMetricError(error) });
        setFormError('Daily database quota was reached. Please try again tomorrow.');
      } else {
        try {
          handleFirestoreError(error, OperationType.CREATE, REVIEWS_COLLECTION);
        } catch (wrapped) {
          setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  const displayedRating = hoverRating ?? rating;
  const filterTabs: { id: FilterCategory; label: string }[] = [
    { id: 'all', label: 'All' },
    ...REVIEWER_TYPES.map((t) => ({ id: t, label: REVIEWER_TYPE_LABELS[t] })),
  ];

  return (
    <div className="portfolio-scroll min-w-0 flex-1 overflow-y-auto bg-[#faf9f5]">
      <div className="mx-auto w-full max-w-5xl px-5 py-7 sm:px-9 md:px-12 md:py-10">
        {/* Notepad masthead */}
        <div className="flex flex-col justify-between gap-4 border-b border-[#1d1f24]/15 pb-6 sm:flex-row sm:items-end">
          <div className="min-w-0">
            <p className="inline-flex items-center gap-1.5 text-[11px] font-medium tracking-[0.14em] text-[#706d66] uppercase">
              <PenLine className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {PORTFOLIO_CONFIG.reviews.eyebrow}
            </p>
            <h1
              id="reviews-heading"
              className="mt-2 font-display text-3xl font-semibold tracking-tight text-[#1d1f24] sm:text-4xl"
            >
              {PORTFOLIO_CONFIG.reviews.heading}
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#52504a] sm:text-[15px]">
              {PORTFOLIO_CONFIG.reviews.subheading}
            </p>
          </div>

          {!loading && reviews.length > 0 && avgRating !== null && (
            <div className="flex items-baseline gap-2.5 shrink-0">
              <span className="inline-flex items-center gap-1 text-2xl font-semibold tracking-tight text-[#1d1f24] tabular-nums">
                <Star className="h-5 w-5 fill-[#b7832f] text-[#b7832f]" aria-hidden="true" />
                {avgRating.toFixed(1)}
              </span>
              <span className="text-xs text-[#6a6760] tabular-nums">
                {reviews.length} {reviews.length === 1 ? 'review' : 'reviews'}
              </span>
            </div>
          )}
        </div>

        {/* Two-column paper sheet layout */}
        <div className="mt-7 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_348px] lg:gap-10">
          {/* Left: Public reviews feed */}
          <section aria-label="Public reviews" className="min-w-0">
            <nav
              aria-label="Filter reviews by relationship"
              className="-mx-1 flex items-center gap-5 overflow-x-auto border-b border-[#1d1f24]/12 px-1"
            >
              {filterTabs.map((tab) => {
                const isActive = filter === tab.id;
                const count = counts[tab.id];
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilter(tab.id)}
                    aria-pressed={isActive}
                    className={`min-h-[40px] border-b-2 pb-2 text-xs transition-colors whitespace-nowrap shrink-0 sm:text-sm ${
                      isActive
                        ? 'border-[#1d1f24] font-semibold text-[#1d1f24]'
                        : 'border-transparent font-medium text-[#6a6760] hover:text-[#1d1f24]'
                    }`}
                  >
                    {tab.label}
                    {!loading && reviews.length > 0 && count > 0 && (
                      <span className="ml-1.5 text-[11px] font-normal text-[#7a7770] tabular-nums">
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            {quotaBanner && (
              <div
                role="alert"
                className="mt-6 rounded-[10px] border border-[#9a3412]/25 bg-[#fff7ed] p-4 text-sm text-[#7c2d12]"
              >
                <p className="font-medium">Daily database quota exceeded.</p>
                <p className="mt-1 leading-relaxed text-[#9a3412]">
                  The free daily allowance resets at midnight Pacific time. You can inspect limits
                  under the Spark plan column in the Enterprise edition section of{' '}
                  <a
                    href={FIRESTORE_PRICING_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline hover:text-[#431407]"
                  >
                    Firebase pricing
                  </a>
                  {quotaBanner.isFreeDaily && (
                    <>
                      {' '}
                      or manage your database directly in the{' '}
                      <a
                        href={FIRESTORE_UPGRADE_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline hover:text-[#431407]"
                      >
                        Firebase console
                      </a>
                    </>
                  )}
                  .
                </p>
                <button
                  type="button"
                  onClick={onRequestRetry}
                  className="mt-3 text-xs font-semibold underline hover:text-[#431407]"
                >
                  Try again
                </button>
              </div>
            )}

            {loading ? (
              <div className="mt-6 space-y-6" aria-label="Loading reviews">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="border-b border-[#1d1f24]/10 pb-6">
                    <div className="h-4 w-40 animate-pulse rounded bg-[#1d1f24]/[0.08]" />
                    <div className="mt-2 h-3 w-24 animate-pulse rounded bg-[#1d1f24]/[0.06]" />
                    <div className="mt-4 h-4 w-full animate-pulse rounded bg-[#1d1f24]/[0.06]" />
                    <div className="mt-2 h-4 w-4/5 animate-pulse rounded bg-[#1d1f24]/[0.06]" />
                  </div>
                ))}
              </div>
            ) : !quotaBanner && reviews.length === 0 ? (
              <div
                data-testid="reviews-empty-state"
                className="mt-8 rounded-[10px] border border-dashed border-[#1d1f24]/18 px-6 py-10 text-center"
              >
                <PenLine className="mx-auto h-5 w-5 text-[#706d66]" aria-hidden="true" />
                <p className="mt-3 text-sm font-semibold text-[#1d1f24]">No reviews yet</p>
                <p className="mt-1 text-sm leading-relaxed text-[#6a6760]">
                  {PORTFOLIO_CONFIG.reviews.emptyMessage}
                </p>
              </div>
            ) : !quotaBanner && filteredReviews.length === 0 ? (
              <div className="mt-8 border-b border-[#1d1f24]/10 pb-8 text-center">
                <p className="text-sm text-[#6a6760]">No reviews in this category yet.</p>
                <button
                  type="button"
                  onClick={() => setFilter('all')}
                  className="mt-2 text-xs font-semibold text-[#1d1f24] underline"
                >
                  Show all reviews
                </button>
              </div>
            ) : (
              <ul className="divide-y divide-[#1d1f24]/12">
                {filteredReviews.map((review) => (
                    <li key={review.id} className="py-5 first:pt-6">
                      <article>
                        <div className="flex items-start justify-between gap-4">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                              <h2 className="text-[15px] font-semibold text-[#1d1f24] break-words">
                                {review.authorName}
                              </h2>
                              <span className="text-xs font-medium text-[#6a6760]">
                                · {REVIEWER_TYPE_LABELS[review.reviewerType]}
                              </span>
                            </div>
                            {review.companyOrRole && (
                              <p className="mt-0.5 text-xs text-[#6a6760] break-words">
                                {review.companyOrRole}
                              </p>
                            )}
                          </div>

                          <div
                            className="flex items-center gap-0.5 shrink-0 pt-0.5"
                            aria-label={`${review.rating} out of 5 stars`}
                          >
                            {[1, 2, 3, 4, 5].map((n) => (
                              <Star
                                key={n}
                                className={`h-3.5 w-3.5 ${
                                  n <= review.rating
                                    ? 'fill-[#b7832f] text-[#b7832f]'
                                    : 'text-[#1d1f24]/18'
                                }`}
                                aria-hidden="true"
                              />
                            ))}
                          </div>
                        </div>

                        <p className="mt-3 text-[15px] leading-[1.68] text-[#2b2926] whitespace-pre-wrap break-words">
                          {review.message}
                        </p>

                        <div className="mt-3">
                          <time className="text-xs text-[#75726b] tabular-nums">
                            {formatReviewDate(review.createdAtMs)}
                          </time>
                        </div>
                      </article>
                    </li>
                ))}
              </ul>
            )}
          </section>

          {/* Right: Sticky write review form (no sign-in required) */}
          <aside className="min-w-0 lg:sticky lg:top-6 lg:self-start">
            <div className="rounded-[12px] border border-[#1d1f24]/12 bg-white p-5 shadow-[0_2px_10px_rgba(29,31,36,0.04)] sm:p-6">
              <h2 className="text-base font-semibold tracking-tight text-[#1d1f24]">
                Leave a review
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-[#6a6760]">
                {PORTFOLIO_CONFIG.reviews.formPrompt}
              </p>

              <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-4" noValidate>
                  <div>
                    <label
                      htmlFor="review-author-name"
                      className="block text-xs font-medium text-[#3b3935]"
                    >
                      Your name
                    </label>
                    <input
                      id="review-author-name"
                      type="text"
                      value={authorName}
                      onChange={(e) => {
                        setAuthorName(e.target.value);
                        if (formSuccess) setFormSuccess(null);
                      }}
                      minLength={REVIEW_LIMITS.authorNameMin}
                      maxLength={REVIEW_LIMITS.authorNameMax}
                      required
                      placeholder="Full name or company"
                      className="mt-1.5 min-h-[40px] w-full rounded-[8px] border border-[#1d1f24]/16 bg-[#faf9f5] px-3 text-sm text-[#1d1f24] placeholder:text-[#8b8880] focus:border-[#1d1f24] focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div>
                    <span className="block text-xs font-medium text-[#3b3935]">
                      How you know me
                    </span>
                    <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                      {REVIEWER_TYPES.map((type) => {
                        const active = reviewerType === type;
                        return (
                          <button
                            key={type}
                            type="button"
                            onClick={() => setReviewerType(type)}
                            aria-pressed={active}
                            className={`min-h-[38px] rounded-[8px] border px-2.5 text-xs font-medium transition-colors ${
                              active
                                ? 'border-[#1d1f24] bg-[#1d1f24] text-white'
                                : 'border-[#1d1f24]/14 bg-[#faf9f5] text-[#2b2926] hover:border-[#1d1f24]/30'
                            }`}
                          >
                            {REVIEWER_TYPE_LABELS[type]}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="review-company-role"
                      className="block text-xs font-medium text-[#3b3935]"
                    >
                      Company or role <span className="font-normal text-[#7a7770]">(optional)</span>
                    </label>
                    <input
                      id="review-company-role"
                      type="text"
                      value={companyOrRole}
                      onChange={(e) => setCompanyOrRole(e.target.value)}
                      maxLength={REVIEW_LIMITS.companyOrRoleMax}
                      placeholder="e.g. BTU classmate, Product Manager"
                      className="mt-1.5 min-h-[40px] w-full rounded-[8px] border border-[#1d1f24]/16 bg-[#faf9f5] px-3 text-sm text-[#1d1f24] placeholder:text-[#8b8880] focus:border-[#1d1f24] focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div>
                    <span className="block text-xs font-medium text-[#3b3935]">Rating</span>
                    <div
                      role="radiogroup"
                      aria-label="Rating"
                      className="mt-1 flex items-center gap-1"
                      onMouseLeave={() => setHoverRating(null)}
                    >
                      {[1, 2, 3, 4, 5].map((value) => {
                        const filled = value <= displayedRating;
                        return (
                          <button
                            key={value}
                            type="button"
                            role="radio"
                            aria-checked={rating === value}
                            aria-label={`${value} ${value === 1 ? 'star' : 'stars'}`}
                            onClick={() => setRating(value)}
                            onMouseEnter={() => setHoverRating(value)}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-[6px] transition-colors hover:bg-[#faf9f5]"
                          >
                            <Star
                              className={`h-5 w-5 ${
                                filled ? 'fill-[#b7832f] text-[#b7832f]' : 'text-[#1d1f24]/22'
                              }`}
                              aria-hidden="true"
                            />
                          </button>
                        );
                      })}
                      <span className="ml-1.5 text-xs text-[#6a6760] tabular-nums">
                        {rating} / 5
                      </span>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-baseline justify-between gap-2">
                      <label
                        htmlFor="review-message"
                        className="block text-xs font-medium text-[#3b3935]"
                      >
                        Your review
                      </label>
                      <span className="text-[11px] text-[#7a7770] tabular-nums">
                        {message.length} / {REVIEW_LIMITS.messageMax}
                      </span>
                    </div>
                    <textarea
                      id="review-message"
                      rows={4}
                      value={message}
                      onChange={(e) => {
                        setMessage(e.target.value);
                        if (formSuccess) setFormSuccess(null);
                      }}
                      minLength={REVIEW_LIMITS.messageMin}
                      maxLength={REVIEW_LIMITS.messageMax}
                      required
                      placeholder="Share what it was like working with or knowing Aleksandre…"
                      className="mt-1.5 w-full resize-y rounded-[8px] border border-[#1d1f24]/16 bg-[#faf9f5] px-3 py-2.5 text-sm leading-relaxed text-[#1d1f24] placeholder:text-[#8b8880] focus:border-[#1d1f24] focus:bg-white focus:outline-none"
                    />
                  </div>

                  {formError && (
                    <p role="alert" className="text-xs leading-relaxed text-[#9a3412]">
                      {formError}
                    </p>
                  )}

                  {formSuccess && (
                    <p
                      role="status"
                      className="inline-flex items-start gap-1.5 text-xs leading-relaxed text-[#245938]"
                    >
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{formSuccess}</span>
                    </p>
                  )}

                  <div className="pt-1">
                    <button
                      type="submit"
                      disabled={submitting}
                      className="min-h-[42px] w-full rounded-[8px] bg-[#1d1f24] px-4 text-sm font-medium text-white transition-colors hover:bg-[#32353d] disabled:opacity-60"
                    >
                      {submitting ? 'Posting…' : 'Post review'}
                    </button>
                  </div>

                  <p className="text-[11px] leading-relaxed text-[#75726b]">
                    Published publicly right away — no sign-in required. Please double-check before
                    posting, as submitted reviews cannot be edited later.
                  </p>
                </form>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}

/**
 * Tactile warm-paper "Review" notepad overlay mapped to the clickable desk
 * notepad. Anyone can read published reviews and submit a review directly
 * with their name — no sign-in required.
 */
export function ReviewsOverlay({
  visible,
  canReturnToRoom,
  onBack,
}: ReviewsOverlayProps) {
  const [retryNonce, setRetryNonce] = useState(0);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="reviews-overlay"
          initial={{ opacity: 0, scale: 0.96, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.97, y: 8 }}
          transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
          className="fixed inset-0 z-30 flex h-full w-full items-center justify-center bg-[#faf9f5] md:bg-[#1a1815]/88 md:p-5 lg:p-8"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reviews-heading"
          data-testid="reviews-overlay"
        >
          <div className="flex h-full w-full max-w-5xl min-w-0 flex-col overflow-hidden bg-[#faf9f5] md:rounded-[12px] md:border md:border-black/20 md:shadow-[0_24px_64px_rgba(0,0,0,0.44)]">
            {/* Dark charcoal linen binding bar matching the 3D desk notepad */}
            <header className="flex shrink-0 items-center justify-between gap-3 bg-[#1d1f24] px-4 py-3 text-[#faf9f5] sm:px-6">
              <button
                type="button"
                onClick={onBack}
                aria-label={canReturnToRoom ? 'Back to desk' : 'Back to portfolio'}
                className="inline-flex min-h-[38px] items-center gap-2 rounded-[8px] border border-white/15 bg-white/[0.06] px-3 text-xs font-medium text-[#faf9f5] transition-colors hover:bg-white/[0.14] whitespace-nowrap shrink-0 sm:text-sm"
              >
                <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{canReturnToRoom ? 'Back to desk' : 'Back to portfolio'}</span>
                <span className="hidden text-xs font-normal text-white/55 sm:inline">Esc</span>
              </button>
            </header>

            <ReviewsErrorBoundary
              key={retryNonce}
              onBack={onBack}
              canReturnToRoom={canReturnToRoom}
              onRetry={() => setRetryNonce((n) => n + 1)}
            >
              <ReviewsNotepadBody
                visible={visible}
                retryNonce={retryNonce}
                onRequestRetry={() => setRetryNonce((n) => n + 1)}
              />
            </ReviewsErrorBoundary>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
