/**
 * Central Portfolio Configuration
 * ---------------------------------------------------------------------------
 * Edit all visible text, bio details, projects, experience entries, external
 * links, and optional 3D avatar settings right here.
 *
 * Custom 3D avatar:
 *   Place a GLB file at `public/avatar.glb` and restart/rebuild — it will be
 *   loaded automatically. If no file is present, the built-in procedural
 *   avatar is shown with no network errors. If you upload `/avatar.glb` to a
 *   static host after building, set `avatar.forceLoadGlb` to `true`.
 */

export type PortfolioSectionId = 'about' | 'experience' | 'projects' | 'contact';

export interface ProjectItem {
  id: string;
  title: string;
  description: string;
  tags: string[];
  /** Replace with your live site or GitHub repository URL. */
  url: string;
  linkLabel: string;
  year: string;
}

export interface ExperienceItem {
  id: string;
  role: string;
  organization: string;
  location: string;
  period: string;
  summary: string;
}

export interface AboutFact {
  label: string;
  value: string;
}

export interface FocusArea {
  title: string;
  detail: string;
}

export const PORTFOLIO_CONFIG = {
  profile: {
    name: 'Aleksandre Shanidze',
    shortName: 'Aleksandre',
    role: 'AI Product Builder & Marketer',
    location: 'Tbilisi, Georgia',
    timezone: 'Asia/Tbilisi',
    timezoneLabel: 'Tbilisi',
    age: 19,
  },

  /** Optional GLB avatar override (falls back cleanly to procedural avatar). */
  avatar: {
    glbUrl: '/avatar.glb',
    /** Set to true only if hosting /avatar.glb outside the Vite public folder. */
    forceLoadGlb: false,
    /** Adjust uniform scale & vertical offset if your GLB uses a different rig. */
    scale: 1,
    positionOffset: [0, 0, 0] as [number, number, number],
  },

  intro: {
    ctaLabel: 'START',
    loadingLabel: 'Preparing workspace',
    subtitle: 'Interactive Desk Portfolio',
  },

  hud: {
    openScreenLabel: 'Open Portfolio in Mac',
    openScreenMobileLabel: 'Open Portfolio in Mac',
    hintText: 'Drag to look around · Click the MacBook or Review note',
    backLabel: 'Back',
    backAriaLabel: 'Back to desk',
    escLabel: 'Esc',
    loadingFallback: 'Loading scene',
  },

  navigation: [
    { id: 'about' as PortfolioSectionId, label: 'About' },
    { id: 'experience' as PortfolioSectionId, label: 'Experience' },
    { id: 'projects' as PortfolioSectionId, label: 'Projects' },
    { id: 'contact' as PortfolioSectionId, label: 'Contact' },
  ],

  about: {
    heading: 'Building useful AI products and clear stories around them.',
    lead: 'I am Aleksandre Shanidze, a 19-year-old student at Business and Technology University (BTU) in Tbilisi, Georgia, working at the intersection of marketing and AI product building.',
    paragraphs: [
      'Most of my time goes into designing, shipping, and positioning small AI-powered tools and web apps — taking an idea from a quick prototype to something people genuinely enjoy opening every day.',
      'Away from the keyboard, I help grow blueberries on my family farm in Samtredia. Spending seasons outdoors around real agriculture keeps me grounded and reminds me to build practical things with patience.',
    ],
    facts: [
      { label: 'Based in', value: 'Tbilisi, Georgia' },
      { label: 'Education', value: 'BTU · Marketing & AI' },
      { label: 'Roots', value: 'Samtredia, Georgia' },
    ] as AboutFact[],
    focusHeading: 'Current focus',
    focusAreas: [
      {
        title: 'AI product prototyping',
        detail: 'Turning language models and clean interfaces into focused consumer tools.',
      },
      {
        title: 'Marketing & positioning',
        detail: 'Shaping messaging, launches, and distribution loops for digital products.',
      },
      {
        title: 'Web apps & interactive experiences',
        detail: 'Shipping fast, thoughtful frontends with strong attention to simplicity.',
      },
    ] as FocusArea[],
    primaryCta: 'Explore projects',
    secondaryCta: 'Get in touch',
  },

  experience: {
    heading: 'Experience',
    subheading: 'A timeline of what I am studying, building, and learning along the way.',
    /** Placeholder entries — replace dates, organizations, and details with yours. */
    items: [
      {
        id: 'exp-builder',
        role: 'Independent AI Product Builder',
        organization: 'Self-Directed Projects',
        location: 'Tbilisi, Georgia',
        period: '2024 — Present',
        summary:
          'Concepting, building, and launching focused web applications, daily browser games, and AI-assisted utilities from first sketch to release.',
      },
      {
        id: 'exp-btu',
        role: 'Undergraduate Student',
        organization: 'Business and Technology University (BTU)',
        location: 'Tbilisi, Georgia',
        period: '2024 — Present',
        summary:
          'Studying business, digital marketing, and applied technology while collaborating with peers on startup concepts and product experiments.',
      },
      {
        id: 'exp-marketing',
        role: 'Marketing & Growth Contributor',
        organization: 'Student & Early-Stage Projects',
        location: 'Tbilisi, Georgia',
        period: '2023 — Present',
        summary:
          'Supporting early product launches with positioning copy, landing page structure, audience research, and lightweight campaign testing.',
      },
      {
        id: 'exp-farm',
        role: 'Family Blueberry Farm Operations',
        organization: 'Shanidze Family Farm',
        location: 'Samtredia, Georgia',
        period: 'Seasonal',
        summary:
          'Hands-on seasonal work cultivating and harvesting blueberries alongside family — learning operations, planning, and long-term care.',
      },
    ] as ExperienceItem[],
  },

  projects: {
    heading: 'Projects',
    subheading: 'Selected apps, games, and experiments built across AI, web, and automation.',
    /** Live project demos and web apps. */
    items: [
      {
        id: 'codemania',
        title: 'CodeMania',
        description:
          'Gamified programming learning site turning coding fundamentals into short interactive challenges.',
        tags: ['EdTech', 'Web App', 'Interactive'],
        url: 'https://codemania-992f.vercel.app/',
        linkLabel: 'Visit project',
        year: '2026',
      },
      {
        id: 'chronicle',
        title: 'Chronicle',
        description:
          'Interactive web experience for exploring timelines, stories, and memorable moments in history.',
        tags: ['History', 'Web App', 'Interactive'],
        url: 'https://chronicle-580268655673.europe-west1.run.app/',
        linkLabel: 'Visit project',
        year: '2026',
      },
      {
        id: 'guilty-pleasure',
        title: 'Guilty Pleasure',
        description:
          'Playful interactive web app built for lighthearted discovery and sharing.',
        tags: ['Product', 'Web App', 'Interactive'],
        url: 'https://guiltypleasure.lovable.app/',
        linkLabel: 'Visit project',
        year: '2026',
      },
      {
        id: 'hidden-brushstroke',
        title: 'Hidden Brushstroke',
        description:
          'Story-driven web experience uncovering the hidden details and narratives behind visual art.',
        tags: ['Art', 'Storytelling', 'Web App'],
        url: 'https://hidden-brushstroke-stories.lovable.app/',
        linkLabel: 'Visit project',
        year: '2026',
      },
      {
        id: 'epam-funny-game',
        title: 'EPAM Funny Game',
        description:
          'Built in 2 hours at EPAM Live, together with Mariam and Giorgi.',
        tags: ['Hackathon', 'Game', 'EPAM Live'],
        url: 'https://epampo-funny-game.vercel.app/',
        linkLabel: 'Visit project',
        year: '2026',
      },
    ] as ProjectItem[],
  },

  contact: {
    heading: 'Contact',
    subheading:
      'Open to conversations about AI products, marketing collaborations, internships, and interesting ideas.',
    linkedinUrl: 'https://ge.linkedin.com/in/aleksandre-shanidze-01ab24378',
    linkedinLabel: 'Open LinkedIn',
    email: 'sandroshanidze6@gmail.com',
    emailLabel: 'Send an email',
    copyLabel: 'Copy email',
    copiedLabel: 'Copied',
    availabilityNote: 'Based in Tbilisi, Georgia (UTC+4). Usually reply within a day.',
    placeholderLinkNotice:
      'Placeholder link — update this URL in src/config/portfolio.ts before publishing.',
  },

  reviews: {
    eyebrow: 'Public Notepad',
    heading: 'Review',
    subheading:
      'Notes and reviews from companies, teammates, friends, and people who know me — visible to everyone.',
    formPrompt:
      'Worked with Aleksandre, studied together, or know him personally? Write your name and leave a review visible to everyone.',
    emptyMessage:
      'Be the first company, colleague, friend, or individual to write a review about Aleksandre.',
  },
} as const;
