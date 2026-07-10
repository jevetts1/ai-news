import type { Article, RssSource } from '../types/news';

const hoursAgo = (hours: number) => new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();
const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60 * 1000).toISOString();
const daysAgo = (days: number, extraHours = 0) => hoursAgo(days * 24 + extraHours);

export const mockSources: RssSource[] = [
  {
    id: 'source-1',
    name: 'Frontier Model Monitor',
    url: 'https://example.com/frontier-models/rss.xml',
    categoryHint: 'AI labs',
    enabled: true,
    lastSyncedAt: hoursAgo(1),
    storyCount: 38,
    averageRelevance: 89,
  },
  {
    id: 'source-2',
    name: 'Infra Dispatch',
    url: 'https://example.com/infra/rss.xml',
    categoryHint: 'Infrastructure watch',
    enabled: true,
    lastSyncedAt: hoursAgo(2),
    storyCount: 24,
    averageRelevance: 76,
  },
  {
    id: 'source-3',
    name: 'Policy Ledger',
    url: 'https://example.com/policy/rss.xml',
    categoryHint: 'Policy watch',
    enabled: true,
    lastSyncedAt: daysAgo(1, 2),
    storyCount: 19,
    averageRelevance: 82,
  },
  {
    id: 'source-4',
    name: 'Security Signals',
    url: 'https://example.com/security/rss.xml',
    categoryHint: 'Security watch',
    enabled: false,
    lastSyncedAt: daysAgo(2, 4),
    storyCount: 11,
    averageRelevance: 68,
  },
];

export const mockArticles: Article[] = [
  {
    id: 'article-1',
    title: 'Open model benchmark jumps after new synthetic evaluation suite lands',
    summary:
      'Several labs are reporting higher reasoning scores after switching to a harder synthetic benchmark that better catches memorized answers and shallow chain-of-thought patterns.',
    sourceId: 'source-1',
    sourceName: 'Frontier Model Monitor',
    sourceUrl: 'https://example.com/frontier-models/rss.xml',
    sourceCategory: 'AI labs',
    publishedAt: minutesAgo(12),
    themes: ['AI Research', 'Product'],
    score: { impact: 68, relevance: 88, novelty: 50, confidence: 75 },
    scoreInputs: {
      impact: {
        scale: { score: 4, reasoning: 'Affects benchmarks across multiple labs.' },
        severity: { score: 4, reasoning: 'Changes evaluation methodology.' },
        ripple: { score: 4, reasoning: 'Impacts model selection and procurement.' },
        stayingPower: { score: 3, reasoning: 'Methodology takes months to adopt.' },
        surprise: { score: 3, reasoning: 'Expected evolution of evaluation.' },
        confidence: { score: 4, reasoning: 'Multiple labs confirm findings.' },
        urgency: { score: 3, reasoning: 'Gradual shift, not immediate.' },
      },
      relevance: {
        themeAlignments: [
          { score: 90, reasoning: 'Directly relevant to AI Research.', theme: 'AI Research' },
          { score: 85, reasoning: 'Product impact from benchmark changes.', theme: 'Product' },
        ],
        userSummaryAlignment: { score: 88, reasoning: 'Strong alignment with reader interests.' },
      },
    },
    scoreReasoning: {
      impact: 'Broad methodology shift with moderate urgency.',
      relevance: 'Highly relevant to AI research and product themes.',
    },
    readingMinutes: 4,
    url: 'https://example.com/stories/benchmark-suite',
    isRead: false,
    tags: ['benchmarks', 'evaluation', 'open models'],
  },
  {
    id: 'article-2',
    title: 'Cloud inference prices fall again as accelerator supply loosens',
    summary:
      'Three major providers cut hosted inference pricing this week, with the sharpest reductions aimed at long-context workloads and bursty agent traffic.',
    sourceId: 'source-2',
    sourceName: 'Infra Dispatch',
    sourceUrl: 'https://example.com/infra/rss.xml',
    sourceCategory: 'Infrastructure watch',
    publishedAt: minutesAgo(28),
    themes: ['Infrastructure', 'Markets'],
    score: { impact: 72, relevance: 82, novelty: 30, confidence: 100 },
    scoreInputs: {
      impact: {
        scale: { score: 4, reasoning: 'Price cuts affect a broad market segment.' },
        severity: { score: 4, reasoning: 'Significant pricing pressure on competitors.' },
        ripple: { score: 4, reasoning: 'Lower costs enable new use cases and workflows.' },
        stayingPower: { score: 4, reasoning: 'Supply-side shift expected to persist.' },
        surprise: { score: 2, reasoning: 'Continued price drops were widely anticipated.' },
        confidence: { score: 5, reasoning: 'Official announcements from multiple providers.' },
        urgency: { score: 4, reasoning: 'Immediate impact on procurement decisions.' },
      },
      relevance: {
        themeAlignments: [
          { score: 85, reasoning: 'Core infrastructure pricing story.', theme: 'Infrastructure' },
          { score: 80, reasoning: 'Market dynamics around AI compute.', theme: 'Markets' },
        ],
        userSummaryAlignment: { score: 82, reasoning: 'Relevant to cost-conscious readers.' },
      },
    },
    scoreReasoning: {
      impact: 'Broad pricing shift with lasting market implications.',
      relevance: 'Strong relevance to infra and markets themes.',
    },
    readingMinutes: 3,
    url: 'https://example.com/stories/inference-pricing',
    isRead: false,
    tags: ['inference', 'pricing', 'accelerators'],
  },
  {
    id: 'article-3',
    title: 'New AI procurement rules push agencies toward auditable model logs',
    summary:
      'Draft guidance would require vendors to expose evaluation histories, model update records, and incident reporting paths for public-sector deployments.',
    sourceId: 'source-3',
    sourceName: 'Policy Ledger',
    sourceUrl: 'https://example.com/policy/rss.xml',
    sourceCategory: 'Policy watch',
    publishedAt: minutesAgo(44),
    themes: ['Policy', 'Security'],
    score: { impact: 90, relevance: 80, novelty: 50, confidence: 75 },
    scoreInputs: {
      impact: {
        scale: { score: 5, reasoning: 'Nationwide procurement rules affect all vendors.' },
        severity: { score: 5, reasoning: 'Mandatory compliance requirements.' },
        ripple: { score: 5, reasoning: 'Sets precedent for other jurisdictions.' },
        stayingPower: { score: 4, reasoning: 'Regulatory frameworks last for years.' },
        surprise: { score: 3, reasoning: 'Expected direction but aggressive timeline.' },
        confidence: { score: 4, reasoning: 'Draft guidance with bipartisan support.' },
        urgency: { score: 5, reasoning: 'Comment period ends soon.' },
      },
      relevance: {
        themeAlignments: [
          { score: 88, reasoning: 'Direct policy impact on AI governance.', theme: 'Policy' },
          { score: 75, reasoning: 'Security implications from audit requirements.', theme: 'Security' },
        ],
        userSummaryAlignment: { score: 78, reasoning: 'Moderate alignment with reader interests.' },
      },
    },
    scoreReasoning: {
      impact: 'Widespread regulatory change with high urgency.',
      relevance: 'Strong policy relevance, moderate security angle.',
    },
    readingMinutes: 6,
    url: 'https://example.com/stories/procurement-logs',
    isRead: true,
    tags: ['governance', 'audits', 'public sector'],
  },
  {
    id: 'article-4',
    title: 'Agent browser startup ships enterprise policy controls',
    summary:
      'The release adds admin approval flows, site-level tool restrictions, and replayable action traces for teams rolling agentic browsing into daily work.',
    sourceId: 'source-1',
    sourceName: 'Frontier Model Monitor',
    sourceUrl: 'https://example.com/frontier-models/rss.xml',
    sourceCategory: 'AI labs',
    publishedAt: daysAgo(1, 2),
    themes: ['Startups', 'Product', 'Security'],
    score: { impact: 58, relevance: 79, novelty: 50, confidence: 75 },
    scoreInputs: {
      impact: {
        scale: { score: 4, reasoning: 'Impacts enterprise agent deployment.' },
        severity: { score: 3, reasoning: 'Moderate shift in security posture.' },
        ripple: { score: 3, reasoning: 'Other startups may follow suit.' },
        stayingPower: { score: 3, reasoning: 'Feature will become table stakes.' },
        surprise: { score: 3, reasoning: 'Expected product maturation.' },
        confidence: { score: 4, reasoning: 'Public release with documented features.' },
        urgency: { score: 3, reasoning: 'Gradual enterprise adoption.' },
      },
      relevance: {
        themeAlignments: [
          { score: 85, reasoning: 'Startup product launch in agent space.', theme: 'Startups' },
          { score: 80, reasoning: 'Product feature with enterprise angle.', theme: 'Product' },
          { score: 70, reasoning: 'Security controls relevant to policy teams.', theme: 'Security' },
        ],
        userSummaryAlignment: { score: 82, reasoning: 'Good alignment with startup/product interests.' },
      },
    },
    scoreReasoning: {
      impact: 'Incremental but meaningful product milestone.',
      relevance: 'Spans startup, product, and security themes.',
    },
    readingMinutes: 5,
    url: 'https://example.com/stories/agent-browser-controls',
    isRead: false,
    tags: ['agents', 'enterprise', 'browser'],
  },
  {
    id: 'article-5',
    title: 'Prompt injection incident renews focus on source trust scoring',
    summary:
      'A high-profile automation workflow was manipulated through an untrusted feed item, prompting teams to add source provenance and confidence weighting.',
    sourceId: 'source-4',
    sourceName: 'Security Signals',
    sourceUrl: 'https://example.com/security/rss.xml',
    sourceCategory: 'Security watch',
    publishedAt: daysAgo(2, 5),
    themes: ['Security', 'Infrastructure'],
    score: { impact: 81, relevance: 77, novelty: 75, confidence: 50 },
    scoreInputs: {
      impact: {
        scale: { score: 5, reasoning: 'Incident highlights systemic vulnerability.' },
        severity: { score: 4, reasoning: 'Real-world compromise demonstrated.' },
        ripple: { score: 4, reasoning: 'Spurs industry-wide trust scoring adoption.' },
        stayingPower: { score: 4, reasoning: 'Trust infrastructure takes months to build.' },
        surprise: { score: 4, reasoning: 'Novel attack vector in automation.' },
        confidence: { score: 3, reasoning: 'Single incident, limited public details.' },
        urgency: { score: 5, reasoning: 'Immediate remediation required.' },
      },
      relevance: {
        themeAlignments: [
          { score: 90, reasoning: 'Core security incident with broad implications.', theme: 'Security' },
          { score: 70, reasoning: 'Infrastructure impact from trust changes.', theme: 'Infrastructure' },
        ],
        userSummaryAlignment: { score: 72, reasoning: 'Relevant to security-focused readers.' },
      },
    },
    scoreReasoning: {
      impact: 'Significant security incident driving architectural change.',
      relevance: 'Strong security angle, moderate infrastructure relevance.',
    },
    readingMinutes: 7,
    url: 'https://example.com/stories/source-trust-scoring',
    isRead: true,
    tags: ['prompt injection', 'rss', 'trust'],
  },
  {
    id: 'article-6',
    title: 'Vertical AI funds shift from chat apps to workflow ownership',
    summary:
      'Investors are favoring startups that control full operational loops instead of wrapping domain-specific chat interfaces around third-party systems.',
    sourceId: 'source-2',
    sourceName: 'Infra Dispatch',
    sourceUrl: 'https://example.com/infra/rss.xml',
    sourceCategory: 'Infrastructure watch',
    publishedAt: daysAgo(4, 3),
    themes: ['Startups', 'Markets'],
    score: { impact: 52, relevance: 71, novelty: 30, confidence: 75 },
    scoreInputs: {
      impact: {
        scale: { score: 3, reasoning: 'Affects startup funding landscape.' },
        severity: { score: 3, reasoning: 'Moderate shift in investment thesis.' },
        ripple: { score: 3, reasoning: 'Influences founder strategy over time.' },
        stayingPower: { score: 4, reasoning: 'Long-term trend in VC allocation.' },
        surprise: { score: 2, reasoning: 'Continuation of existing pattern.' },
        confidence: { score: 4, reasoning: 'Multiple data points from Q2 reports.' },
        urgency: { score: 2, reasoning: 'Slow-moving market shift.' },
      },
      relevance: {
        themeAlignments: [
          { score: 75, reasoning: 'Startup funding trends relevant to founders.', theme: 'Startups' },
          { score: 70, reasoning: 'Market analysis of AI investment patterns.', theme: 'Markets' },
        ],
        userSummaryAlignment: { score: 68, reasoning: 'Moderate alignment for business readers.' },
      },
    },
    scoreReasoning: {
      impact: 'Gradual market evolution with moderate impact.',
      relevance: 'Relevant to startup and market themes.',
    },
    readingMinutes: 4,
    url: 'https://example.com/stories/vertical-ai-funds',
    isRead: false,
    tags: ['funding', 'workflow', 'vertical ai'],
  },
];
