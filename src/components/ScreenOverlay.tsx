import { useState, type MouseEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, ArrowUpRight, Check, Copy, Mail, PenLine } from 'lucide-react';
import { PORTFOLIO_CONFIG, type PortfolioSectionId } from '../config/portfolio';
import { useTbilisiClock } from '../hooks/useTbilisiClock';
import { isPlaceholderUrl } from '../utils/time';

interface ScreenOverlayProps {
  visible: boolean;
  canReturnToRoom: boolean;
  isSoftwareGl: boolean;
  activeSection: PortfolioSectionId;
  onSelectSection: (section: PortfolioSectionId) => void;
  onOpenNotes: () => void;
  onBack: () => void;
}

/**
 * Full-viewport Apple-like HTML portfolio overlay mapped seamlessly onto the
 * zoomed-in MacBook Pro display. Also acts as the graceful fallback experience
 * on devices where WebGL is unavailable.
 *
 * Strictly flat light surfaces (white / #f5f5f7), Inter/SF typography, 12px
 * radius, generous whitespace, zero neon, zero gradients, and zero emojis.
 */
export function ScreenOverlay({
  visible,
  canReturnToRoom,
  isSoftwareGl,
  activeSection,
  onSelectSection,
  onOpenNotes,
  onBack,
}: ScreenOverlayProps) {
  const tbilisiTime = useTbilisiClock(true);
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [placeholderNoticeId, setPlaceholderNoticeId] = useState<string | null>(null);

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(PORTFOLIO_CONFIG.contact.email);
      setCopiedEmail(true);
      window.setTimeout(() => setCopiedEmail(false), 2000);
    } catch {
      // Fallback for restricted clipboard environments
      const textarea = document.createElement('textarea');
      textarea.value = PORTFOLIO_CONFIG.contact.email;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopiedEmail(true);
      window.setTimeout(() => setCopiedEmail(false), 2000);
    }
  };

  const handleExternalClick = (
    e: MouseEvent<HTMLAnchorElement>,
    url: string,
    id: string,
  ) => {
    if (isPlaceholderUrl(url)) {
      e.preventDefault();
      setPlaceholderNoticeId((prev) => (prev === id ? null : id));
    } else {
      setPlaceholderNoticeId(null);
    }
  };

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="screen-overlay"
          initial={{ opacity: 0, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.97 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          className="fixed inset-0 z-30 flex h-full w-full bg-white md:bg-[#141518] md:p-3"
          role="region"
          aria-label="Portfolio"
          data-testid="screen-overlay"
        >
          <div className="flex h-full w-full min-w-0 flex-col overflow-hidden bg-white md:flex-row md:rounded-[12px] md:border md:border-white/10 md:shadow-[0_24px_64px_rgba(0,0,0,0.38)]">
            {/* Desktop macOS-style sidebar */}
            <aside className="hidden md:flex md:w-64 md:shrink-0 md:flex-col md:justify-between border-r border-black/[0.07] bg-[#f5f5f7] p-6">
              <div>
                <div className="px-2">
                  <p className="text-[15px] font-semibold tracking-tight text-[#1d1d1f]">
                    {PORTFOLIO_CONFIG.profile.name}
                  </p>
                  <p className="mt-0.5 text-xs text-[#6e6e73]">
                    {PORTFOLIO_CONFIG.profile.location}
                  </p>
                </div>

                <nav aria-label="Portfolio sections" className="mt-8 flex flex-col gap-1">
                  {PORTFOLIO_CONFIG.navigation.map((item) => {
                    const isActive = item.id === activeSection;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          onSelectSection(item.id);
                          setPlaceholderNoticeId(null);
                        }}
                        aria-current={isActive ? 'page' : undefined}
                        className={`flex min-h-[40px] w-full items-center rounded-[8px] px-3 text-left text-sm transition-colors whitespace-nowrap shrink-0 ${
                          isActive
                            ? 'bg-black/[0.08] font-semibold text-[#1d1d1f]'
                            : 'font-medium text-[#525257] hover:bg-black/[0.04] hover:text-[#1d1d1f]'
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </nav>
              </div>

              <div className="flex flex-col gap-2.5 border-t border-black/[0.07] pt-5">
                <p className="px-1 text-xs text-[#6e6e73] tabular-nums">
                  {PORTFOLIO_CONFIG.profile.timezoneLabel} · {tbilisiTime}
                </p>
                <button
                  type="button"
                  onClick={onOpenNotes}
                  className="inline-flex min-h-[38px] w-full items-center gap-2 rounded-[8px] px-3 text-left text-xs font-medium text-[#525257] transition-colors hover:bg-black/[0.05] hover:text-[#1d1d1f] whitespace-nowrap shrink-0"
                >
                  <PenLine className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  Review
                </button>
                {canReturnToRoom && (
                  <button
                    type="button"
                    onClick={onBack}
                    aria-label={PORTFOLIO_CONFIG.hud.backAriaLabel}
                    className="inline-flex min-h-[40px] w-full items-center justify-between rounded-[8px] border border-black/[0.1] bg-white px-3.5 text-sm font-medium text-[#1d1d1f] shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-colors hover:bg-[#ececef] whitespace-nowrap shrink-0"
                  >
                    <span className="inline-flex items-center gap-2">
                      <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
                      {PORTFOLIO_CONFIG.hud.backLabel}
                    </span>
                    <span className="text-xs font-normal text-[#6e6e73]">
                      {PORTFOLIO_CONFIG.hud.escLabel}
                    </span>
                  </button>
                )}
              </div>
            </aside>

            {/* Mobile compact top bar + horizontal tabs */}
            <header className="flex shrink-0 flex-col border-b border-black/[0.08] bg-[#f5f5f7] md:hidden">
              <div className="flex items-center justify-between gap-3 px-4 py-2.5">
                <p className="truncate text-sm font-semibold tracking-tight text-[#1d1d1f]">
                  {PORTFOLIO_CONFIG.profile.name}
                </p>
                {canReturnToRoom ? (
                  <button
                    type="button"
                    onClick={onBack}
                    aria-label={PORTFOLIO_CONFIG.hud.backAriaLabel}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[8px] border border-black/[0.1] bg-white px-3 text-xs font-medium text-[#1d1d1f] whitespace-nowrap shrink-0"
                  >
                    <ArrowLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    {PORTFOLIO_CONFIG.hud.backLabel}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onOpenNotes}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[8px] border border-black/[0.1] bg-white px-3 text-xs font-medium text-[#1d1d1f] whitespace-nowrap shrink-0"
                  >
                    <PenLine className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    Review
                  </button>
                )}
              </div>
              <nav
                aria-label="Portfolio sections"
                className="grid grid-cols-4 border-t border-black/[0.06] px-2"
              >
                {PORTFOLIO_CONFIG.navigation.map((item) => {
                  const isActive = item.id === activeSection;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onSelectSection(item.id);
                        setPlaceholderNoticeId(null);
                      }}
                      aria-current={isActive ? 'page' : undefined}
                      className={`min-h-[44px] border-b-2 px-1 text-center text-xs transition-colors whitespace-nowrap truncate ${
                        isActive
                          ? 'border-[#1d1d1f] font-semibold text-[#1d1d1f]'
                          : 'border-transparent font-medium text-[#6e6e73]'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </nav>
            </header>

            {/* Main scrollable content viewport */}
            <main className="portfolio-scroll min-w-0 flex-1 overflow-y-auto bg-white">
              <div className="mx-auto w-full max-w-3xl px-6 py-8 sm:px-10 md:px-14 md:py-14">
                <AnimatePresence mode="wait">
                  {activeSection === 'about' && (
                    <motion.section
                      key="section-about"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                      aria-labelledby="about-heading"
                    >
                      <p className="text-xs font-medium text-[#6e6e73]">About</p>
                      <h1
                        id="about-heading"
                        className="mt-3 font-display text-3xl font-semibold leading-[1.14] tracking-tight text-[#1d1d1f] sm:text-4xl text-balance"
                      >
                        {PORTFOLIO_CONFIG.about.heading}
                      </h1>

                      <p className="mt-7 text-base leading-relaxed text-[#2c2c2e] sm:text-lg">
                        {PORTFOLIO_CONFIG.about.lead}
                      </p>

                      <div className="mt-5 space-y-4 text-[15px] leading-[1.7] text-[#525257]">
                        {PORTFOLIO_CONFIG.about.paragraphs.map((text, i) => (
                          <p key={i}>{text}</p>
                        ))}
                      </div>

                      <dl className="mt-10 grid grid-cols-1 gap-6 border-y border-black/[0.08] py-7 sm:grid-cols-3">
                        {PORTFOLIO_CONFIG.about.facts.map((fact) => (
                          <div key={fact.label}>
                            <dt className="text-xs font-medium text-[#6e6e73]">{fact.label}</dt>
                            <dd className="mt-1.5 text-[15px] font-semibold text-[#1d1d1f]">
                              {fact.value}
                            </dd>
                          </div>
                        ))}
                      </dl>

                      <div className="mt-10">
                        <h2 className="text-base font-semibold tracking-tight text-[#1d1d1f]">
                          {PORTFOLIO_CONFIG.about.focusHeading}
                        </h2>
                        <ul className="mt-4 divide-y divide-black/[0.07]">
                          {PORTFOLIO_CONFIG.about.focusAreas.map((area, idx) => (
                            <li
                              key={area.title}
                              className="flex flex-col gap-1 py-4 sm:flex-row sm:items-baseline sm:gap-6"
                            >
                              <span className="w-60 shrink-0 text-[15px] font-medium text-[#1d1d1f]">
                                0{idx + 1}. {area.title}
                              </span>
                              <span className="text-[15px] leading-relaxed text-[#525257]">
                                {area.detail}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="mt-10 flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={() => onSelectSection('projects')}
                          className="min-h-[44px] rounded-[8px] bg-[#1d1d1f] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#323236] whitespace-nowrap shrink-0"
                        >
                          {PORTFOLIO_CONFIG.about.primaryCta}
                        </button>
                        <a
                          href={PORTFOLIO_CONFIG.contact.linkedinUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) =>
                            handleExternalClick(
                              e,
                              PORTFOLIO_CONFIG.contact.linkedinUrl,
                              'about-linkedin',
                            )
                          }
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[8px] border border-black/[0.14] bg-white px-5 py-2.5 text-sm font-medium text-[#1d1d1f] transition-colors hover:bg-[#f5f5f7] whitespace-nowrap shrink-0"
                        >
                          {PORTFOLIO_CONFIG.about.secondaryCta}
                          <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                        </a>
                      </div>
                    </motion.section>
                  )}

                  {activeSection === 'experience' && (
                    <motion.section
                      key="section-experience"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                      aria-labelledby="experience-heading"
                    >
                      <p className="text-xs font-medium text-[#6e6e73]">Experience</p>
                      <h1
                        id="experience-heading"
                        className="mt-3 font-display text-3xl font-semibold tracking-tight text-[#1d1d1f] sm:text-4xl"
                      >
                        {PORTFOLIO_CONFIG.experience.heading}
                      </h1>
                      <p className="mt-3 text-[15px] leading-relaxed text-[#525257] sm:text-base">
                        {PORTFOLIO_CONFIG.experience.subheading}
                      </p>

                      {/* Neutral tinted surface framing the frosted glass-style timeline cards */}
                      <div className="mt-9 rounded-[12px] bg-[#efeff3] p-5 sm:p-8">
                        <ol className="relative space-y-5 pl-6 sm:pl-8">
                          {/* Vertical timeline spine */}
                          <span
                            aria-hidden="true"
                            className="absolute top-3 bottom-3 left-[3px] w-px bg-black/[0.14]"
                          />
                          {PORTFOLIO_CONFIG.experience.items.map((item) => (
                            <li key={item.id} className="relative">
                              <span
                                aria-hidden="true"
                                className="absolute top-6 -left-[24px] h-[7px] w-[7px] rounded-full bg-[#1d1d1f] ring-4 ring-[#efeff3] sm:-left-[32px]"
                              />
                              <article
                                className={`rounded-[12px] border border-black/[0.06] bg-white/88 p-5 shadow-[0_4px_20px_rgba(0,0,0,0.045)] sm:p-6 ${
                                  isSoftwareGl ? '' : 'backdrop-blur-md'
                                }`}
                              >
                                <div className="flex flex-col justify-between gap-1 sm:flex-row sm:items-baseline sm:gap-4">
                                  <h2 className="text-base font-semibold text-[#1d1d1f]">
                                    {item.role}
                                  </h2>
                                  <span className="text-xs font-medium text-[#6e6e73] tabular-nums whitespace-nowrap shrink-0">
                                    {item.period}
                                  </span>
                                </div>
                                <p className="mt-1 text-xs text-[#6e6e73]">
                                  {item.organization}
                                  <span aria-hidden="true"> · </span>
                                  {item.location}
                                </p>
                                <p className="mt-3 text-[15px] leading-relaxed text-[#424245]">
                                  {item.summary}
                                </p>
                              </article>
                            </li>
                          ))}
                        </ol>
                      </div>
                    </motion.section>
                  )}

                  {activeSection === 'projects' && (
                    <motion.section
                      key="section-projects"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                      aria-labelledby="projects-heading"
                    >
                      <p className="text-xs font-medium text-[#6e6e73]">Projects</p>
                      <h1
                        id="projects-heading"
                        className="mt-3 font-display text-3xl font-semibold tracking-tight text-[#1d1d1f] sm:text-4xl"
                      >
                        {PORTFOLIO_CONFIG.projects.heading}
                      </h1>
                      <p className="mt-3 text-[15px] leading-relaxed text-[#525257] sm:text-base">
                        {PORTFOLIO_CONFIG.projects.subheading}
                      </p>

                      <ul className="mt-9 space-y-4">
                        {PORTFOLIO_CONFIG.projects.items.map((project) => (
                          <li key={project.id}>
                            <article className="rounded-[12px] border border-black/[0.08] bg-white p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-colors hover:border-black/[0.18]">
                              <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start sm:gap-6">
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-baseline gap-3">
                                    <h2 className="text-lg font-semibold tracking-tight text-[#1d1d1f]">
                                      <a
                                        href={project.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        onClick={(e) =>
                                          handleExternalClick(e, project.url, project.id)
                                        }
                                        className="transition-colors hover:text-[#0071e3] hover:underline"
                                      >
                                        {project.title}
                                      </a>
                                    </h2>
                                    <span className="text-xs text-[#6e6e73] tabular-nums shrink-0">
                                      {project.year}
                                    </span>
                                  </div>
                                  <p className="mt-1.5 text-[15px] leading-relaxed text-[#525257]">
                                    {project.description}
                                  </p>
                                  <p className="mt-3 text-xs text-[#6e6e73]">
                                    {project.tags.join(' · ')}
                                  </p>
                                </div>

                                <a
                                  href={project.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  aria-label={`Visit ${project.title}`}
                                  onClick={(e) =>
                                    handleExternalClick(e, project.url, project.id)
                                  }
                                  className="inline-flex min-h-[40px] items-center gap-1.5 self-start rounded-[8px] px-3 py-2 text-sm font-medium text-[#0071e3] transition-colors hover:bg-[#f5f5f7] whitespace-nowrap shrink-0"
                                >
                                  {project.linkLabel}
                                  <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                                </a>
                              </div>

                              {placeholderNoticeId === project.id && (
                                <p
                                  role="status"
                                  className="mt-4 border-t border-black/[0.06] pt-3 text-xs text-[#6e6e73]"
                                >
                                  {PORTFOLIO_CONFIG.contact.placeholderLinkNotice}
                                </p>
                              )}
                            </article>
                          </li>
                        ))}
                      </ul>
                    </motion.section>
                  )}

                  {activeSection === 'contact' && (
                    <motion.section
                      key="section-contact"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                      aria-labelledby="contact-heading"
                    >
                      <p className="text-xs font-medium text-[#6e6e73]">Contact</p>
                      <h1
                        id="contact-heading"
                        className="mt-3 font-display text-3xl font-semibold tracking-tight text-[#1d1d1f] sm:text-4xl"
                      >
                        {PORTFOLIO_CONFIG.contact.heading}
                      </h1>
                      <p className="mt-3 max-w-xl text-base leading-relaxed text-[#525257]">
                        {PORTFOLIO_CONFIG.contact.subheading}
                      </p>

                      <div className="mt-9 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                        <a
                          href={PORTFOLIO_CONFIG.contact.linkedinUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) =>
                            handleExternalClick(
                              e,
                              PORTFOLIO_CONFIG.contact.linkedinUrl,
                              'linkedin',
                            )
                          }
                          className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-[12px] bg-[#1d1d1f] px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-[#323236] whitespace-nowrap shrink-0"
                        >
                          {PORTFOLIO_CONFIG.contact.linkedinLabel}
                          <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                        </a>

                        <a
                          href={`mailto:${PORTFOLIO_CONFIG.contact.email}`}
                          className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-[12px] border border-black/[0.14] bg-white px-6 py-3 text-sm font-medium text-[#1d1d1f] transition-colors hover:bg-[#f5f5f7] whitespace-nowrap shrink-0"
                        >
                          <Mail className="h-4 w-4 shrink-0" aria-hidden="true" />
                          {PORTFOLIO_CONFIG.contact.email}
                        </a>

                        <button
                          type="button"
                          onClick={handleCopyEmail}
                          className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-[12px] px-4 py-3 text-sm font-medium text-[#525257] transition-colors hover:bg-[#f5f5f7] hover:text-[#1d1d1f] whitespace-nowrap shrink-0"
                        >
                          {copiedEmail ? (
                            <>
                              <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                              {PORTFOLIO_CONFIG.contact.copiedLabel}
                            </>
                          ) : (
                            <>
                              <Copy className="h-4 w-4 shrink-0" aria-hidden="true" />
                              {PORTFOLIO_CONFIG.contact.copyLabel}
                            </>
                          )}
                        </button>
                      </div>

                      {placeholderNoticeId === 'linkedin' && (
                        <p
                          role="status"
                          className="mt-4 text-xs text-[#6e6e73]"
                        >
                          {PORTFOLIO_CONFIG.contact.placeholderLinkNotice}
                        </p>
                      )}

                      <dl className="mt-12 grid grid-cols-1 gap-6 border-t border-black/[0.08] pt-8 sm:grid-cols-2">
                        <div>
                          <dt className="text-xs font-medium text-[#6e6e73]">Email</dt>
                          <dd className="mt-1 text-[15px] font-medium text-[#1d1d1f]">
                            <a
                              href={`mailto:${PORTFOLIO_CONFIG.contact.email}`}
                              className="hover:underline"
                            >
                              {PORTFOLIO_CONFIG.contact.email}
                            </a>
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs font-medium text-[#6e6e73]">Local time</dt>
                          <dd className="mt-1 text-[15px] font-medium text-[#1d1d1f] tabular-nums">
                            {PORTFOLIO_CONFIG.profile.location} · {tbilisiTime}
                          </dd>
                        </div>
                      </dl>

                      <p className="mt-8 text-sm text-[#6e6e73]">
                        {PORTFOLIO_CONFIG.contact.availabilityNote}
                      </p>
                    </motion.section>
                  )}
                </AnimatePresence>
              </div>
            </main>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
