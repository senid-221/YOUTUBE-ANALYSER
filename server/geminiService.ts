import { GoogleGenAI } from '@google/genai';
import { generateJsonWithFallback, type AiProgress } from './aiProvider.ts';

const MODEL_NAME = process.env['GEMINI_MODEL'] || 'gemini-2.5-flash';

export type AiTargetLanguage = 'Kinyarwanda' | 'English';

export function resolveTargetLanguage(value?: string): AiTargetLanguage {
  const normalized = (value || '').trim().toLowerCase();
  if (normalized === 'en' || normalized === 'english' || normalized === 'eng') {
    return 'English';
  }
  return 'Kinyarwanda';
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env['GEMINI_API_KEY'];
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Add your Gemini API key in Settings > Secrets.',
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

async function runStructuredJson<T>(
  systemInstruction: string,
  input: string,
  schema: Record<string, unknown>,
  onProgress?: AiProgress,
): Promise<T> {
  return generateJsonWithFallback<T>(systemInstruction, input, schema, onProgress);
}

export async function generateChannelAuditReport(payload: {
  channelTitle: string;
  subscribers: number;
  totalViews: number;
  videoCount: number;
  avgCtr?: number;
  avgRetention?: number;
  language?: string;
  recentVideos: Array<{ title: string; views: number; likes: number; comments: number; publishedAt: string }>;
}, onProgress?: AiProgress) {
  const targetLang = resolveTargetLanguage(payload.language);
  const schema = {
    type: 'object',
    properties: {
      overallScore: { type: 'integer' },
      summary: { type: 'string' },
      sections: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            assessment: { type: 'string' },
            recommendations: { type: 'array', items: { type: 'string' } },
          },
          required: ['title', 'assessment', 'recommendations'],
        },
      },
      reportMarkdown: { type: 'string' },
    },
    required: ['overallScore', 'summary', 'sections', 'reportMarkdown'],
  };

  const sectionList =
    targetLang === 'English'
      ? '1. Channel overview, 2. Content strategy evaluation, 3. Publishing consistency, 4. Video performance analysis, ' +
        '5. Audience engagement, 6. SEO quality, 7. Growth opportunities, 8. Competitive positioning, 9. Actionable improvement plan.'
      : "1. Incamake ya Shene, 2. Isuzuma rya Gahunda y'Ibikorwa, 3. Uko Amashusho Ashyirwaho, 4. Imikorere y'Amashusho, " +
        "5. Ubwitabire bw'Abareba, 6. Ireme rya SEO, 7. Amahirwe yo Kuzamuka, 8. Uko Uhagaze imbere y'Abo Muhanganye, 9. Gahunda y'Ibikorwa byo Kunoza.";

  const systemInstruction =
    `You are a senior YouTube strategist and channel auditor. Write all human-readable assessments, titles, summary, recommendations, and reportMarkdown strictly in clear, natural ${targetLang}. ` +
    `Produce an honest, data-grounded 9-section channel audit covering: ${sectionList} ` +
    'Never claim to know YouTube confidential internal algorithms or fabricate metrics not present in the input.';

  return runStructuredJson<{
    overallScore: number;
    summary: string;
    sections: Array<{ title: string; assessment: string; recommendations: string[] }>;
    reportMarkdown: string;
  }>(systemInstruction, JSON.stringify(payload), schema, onProgress);
}


export type PublicVideoFingerprint = {
  videoUrl: string;
  visualSummary: string;
  audioSummary: string;
  spokenContent: string;
  sceneSequence: string[];
  distinctiveElements: string[];
  keyMoments: Array<{ timestamp: string; observation: string }>;
  analysisLimits: string[];
};

export async function analyzePublicYouTubeVideo(
  videoUrl: string,
  language: string,
): Promise<PublicVideoFingerprint> {
  const apiKey = process.env['GEMINI_API_KEY'];
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is required for audio/video originality analysis.');
  }
  let parsedVideoUrl: URL;
  try { parsedVideoUrl = new URL(videoUrl); } catch { throw new Error('Enter a valid public YouTube video URL.'); }
  if (!['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be'].includes(parsedVideoUrl.hostname.toLowerCase())) {
    throw new Error('Only public YouTube video URLs can be analyzed.');
  }

  const schema = {
    type: 'OBJECT',
    properties: {
      visualSummary: { type: 'STRING' },
      audioSummary: { type: 'STRING' },
      spokenContent: { type: 'STRING' },
      sceneSequence: { type: 'ARRAY', items: { type: 'STRING' } },
      distinctiveElements: { type: 'ARRAY', items: { type: 'STRING' } },
      keyMoments: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: { timestamp: { type: 'STRING' }, observation: { type: 'STRING' } },
          required: ['timestamp', 'observation'],
        },
      },
      analysisLimits: { type: 'ARRAY', items: { type: 'STRING' } },
    },
    required: ['visualSummary', 'audioSummary', 'spokenContent', 'sceneSequence', 'distinctiveElements', 'keyMoments', 'analysisLimits'],
  };

  const endpoint = 'https://generativelanguage.googleapis.com/v1beta/models/'
    + encodeURIComponent(MODEL_NAME) + ':generateContent?key=' + encodeURIComponent(apiKey);
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(120000),
    body: JSON.stringify({
      contents: [{
        role: 'user',
        parts: [
          { fileData: { mimeType: 'video/mp4', fileUri: videoUrl } },
          { text: 'Analyze this public YouTube video as a media-forensics assistant. Respond in ' + language
            + '. Inspect both the visible frames and audible soundtrack/speech. Summarize the actual visuals, sequence of scenes, spoken words or narration when intelligible, music/sounds, and distinctive repeated elements. Give timestamps only when you can identify them from the video; never invent timestamps or dialogue. Do not decide copyright ownership or claim a legal violation. If audio or visual inspection is unavailable, say so explicitly in analysisLimits. Return concise, evidence-based JSON.' },
        ],
      }],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: 'application/json',
        responseSchema: schema,
      },
    }),
  });

  const payload = await response.json().catch(() => ({})) as {
    error?: { message?: string };
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  if (!response.ok) {
    throw new Error(payload.error?.message || 'Gemini video analysis failed (HTTP ' + response.status + ').');
  }
  const raw = payload.candidates?.[0]?.content?.parts?.map((part) => part.text || '').join('').trim();
  if (!raw) throw new Error('Gemini returned no video analysis.');
  const parsed = JSON.parse(raw) as Omit<PublicVideoFingerprint, 'videoUrl'>;
  return { videoUrl, ...parsed };
}


export async function runResearchSkillWithGemini(payload: {
  skillName: string;
  workflow: string;
  topic?: string;
  channelTitle?: string;
  language?: string;
  sourceData: unknown;
}) {
  const targetLang = resolveTargetLanguage(payload.language);
  const apiKey = process.env['GEMINI_API_KEY'];
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is required for Research Skills.');
  }
  const schema = {
    type: 'OBJECT',
    properties: {
      title: { type: 'STRING' },
      executiveSummary: { type: 'STRING' },
      findings: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
        heading: { type: 'STRING' }, detail: { type: 'STRING' }, evidence: { type: 'ARRAY', items: { type: 'STRING' } }, confidence: { type: 'STRING', enum: ['high', 'medium', 'low'] }
      }, required: ['heading', 'detail', 'evidence', 'confidence'] } },
      opportunities: { type: 'ARRAY', items: { type: 'STRING' } },
      actionPlan: { type: 'ARRAY', items: { type: 'OBJECT', properties: {
        priority: { type: 'STRING', enum: ['now', 'next', 'later'] }, action: { type: 'STRING' }, reason: { type: 'STRING' }
      }, required: ['priority', 'action', 'reason'] } },
      limitations: { type: 'ARRAY', items: { type: 'STRING' } }
    },
    required: ['title', 'executiveSummary', 'findings', 'opportunities', 'actionPlan', 'limitations']
  };
  const endpoint = 'https://generativelanguage.googleapis.com/v1beta/models/'
    + encodeURIComponent(MODEL_NAME) + ':generateContent?key=' + encodeURIComponent(apiKey);
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(90000),
    body: JSON.stringify({
      systemInstruction: { parts: [{ text:
        'You are CreatorPilot AI Research, implementing a practical YouTube research workflow inspired by open-source agent skills. Respond entirely in clear natural ' + targetLang + '. '
        + 'Execute this workflow: ' + payload.workflow + ' Ground every finding in sourceData. Never invent metrics, transcripts, demographics, revenue, sponsorships, algorithm details, policy outcomes, or timestamps. '
        + 'Cite evidence by naming exact supplied video titles, channel names, comment excerpts, or metric values. Mark uncertainty honestly. Public metrics are not private YouTube Analytics. Similarity or policy-risk analysis is not a legal conclusion. ' 
        + 'If sourceData is insufficient, state what is missing in limitations and provide useful next steps instead of pretending the research is complete. Return JSON only.'
      }] },
      contents: [{ role: 'user', parts: [{ text: JSON.stringify({
        skill: payload.skillName,
        topic: payload.topic || null,
        channel: payload.channelTitle || null,
        sourceData: payload.sourceData,
      }) }] }],
      generationConfig: { temperature: 0.2, responseMimeType: 'application/json', responseSchema: schema },
    }),
  });
  const result = await response.json().catch(() => ({})) as {
    error?: { message?: string };
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  if (!response.ok) throw new Error(result.error?.message || 'Gemini Research Skill failed (HTTP ' + response.status + ').');
  const raw = result.candidates?.[0]?.content?.parts?.map((part) => part.text || '').join('').trim();
  if (!raw) throw new Error('Gemini returned no research report.');
  return JSON.parse(raw) as {
    title: string; executiveSummary: string;
    findings: Array<{ heading: string; detail: string; evidence: string[]; confidence: 'high' | 'medium' | 'low' }>;
    opportunities: string[];
    actionPlan: Array<{ priority: 'now' | 'next' | 'later'; action: string; reason: string }>;
    limitations: string[];
  };
}

export async function analyzeReusedContentRisk(payload: {
  videoTitle: string;
  description: string;
  transcript: string;
  existingTitles: string[];
  productionNotes: string;
  language?: string;
}) {
  const targetLang = resolveTargetLanguage(payload.language);
  const schema = {
    type: 'object',
    properties: {
      riskLevel: { type: 'string', enum: ['low', 'moderate', 'high'] },
      originalityScore: { type: 'integer' },
      explanation: { type: 'string' },
      policyDistinction: { type: 'string' },
      evidence: { type: 'array', items: { type: 'string' } },
      recommendations: { type: 'array', items: { type: 'string' } },
      checklist: { type: 'array', items: { type: 'string' } },
    },
    required: [
      'riskLevel',
      'originalityScore',
      'explanation',
      'policyDistinction',
      'evidence',
      'recommendations',
      'checklist',
    ],
  };

  const systemInstruction =
    'You are a YouTube Partner Program originality & reused-content compliance reviewer. ' +
    `Write explanation, policyDistinction, evidence, recommendations, and checklist strictly in clear, natural ${targetLang} (keep riskLevel enum strictly low|moderate|high). ` +
    'Evaluate metadata, transcript, and production notes for repetitive templates, minimal transformative commentary, or low original value. ' +
    'CRITICAL RULES: Explicitly distinguish YouTube Reused Content monetization policy from Copyright Infringement; ' +
    'never claim access to YouTube private Content ID database; never claim 100% detection accuracy; never falsely label content as copyright infringement.';

  return runStructuredJson<{
    riskLevel: 'low' | 'moderate' | 'high';
    originalityScore: number;
    explanation: string;
    policyDistinction: string;
    evidence: string[];
    recommendations: string[];
    checklist: string[];
  }>(systemInstruction, JSON.stringify(payload), schema);
}

export async function generateCopyrightAssistance(payload: {
  caseType: string;
  videoTitle: string;
  claimant: string;
  notificationText: string;
  ownershipNotes: string;
  evidenceProvided: string;
  language?: string;
}) {
  const targetLang = resolveTargetLanguage(payload.language);
  const schema = {
    type: 'object',
    properties: {
      classificationExplanation: { type: 'string' },
      riskAndLegalNotice: { type: 'string' },
      recommendedPath: { type: 'string' },
      evidenceChecklist: { type: 'array', items: { type: 'string' } },
      fairUseAnalysis: { type: 'string' },
      draftLetter: { type: 'string' },
    },
    required: [
      'classificationExplanation',
      'riskAndLegalNotice',
      'recommendedPath',
      'evidenceChecklist',
      'fairUseAnalysis',
      'draftLetter',
    ],
  };

  const systemInstruction =
    'You are a YouTube copyright workflow education assistant (not an attorney). ' +
    `Write classificationExplanation, riskAndLegalNotice, recommendedPath, evidenceChecklist, fairUseAnalysis, and draftLetter strictly in clear, natural ${targetLang} (you may keep standard YouTube terms like Content ID, DMCA, Fair Use). ` +
    'Explain clearly the difference between a Content ID claim, a copyright takedown, a copyright strike, and a monetization restriction. ' +
    'CRITICAL RULES: Never fabricate ownership facts or legal evidence; explicitly warn that DMCA counter-notifications carry real legal consequences (including potential litigation and disclosure of personal contact details); ' +
    'never guarantee removal of a strike or claim; clearly mark any generated dispute/appeal letter as a user-reviewed draft requiring factual verification.';

  return runStructuredJson<{
    classificationExplanation: string;
    riskAndLegalNotice: string;
    recommendedPath: string;
    evidenceChecklist: string[];
    fairUseAnalysis: string;
    draftLetter: string;
  }>(systemInstruction, JSON.stringify(payload), schema);
}

export async function generateGrowthOptimization(payload: {
  videoTitle: string;
  impressions: number;
  ctr: number;
  avgRetention: number;
  avgViewDurationSeconds: number;
  trafficSources: string;
  returningVsNew: string;
  notes: string;
  language?: string;
}) {
  const targetLang = resolveTargetLanguage(payload.language);
  const schema = {
    type: 'object',
    properties: {
      diagnosis: { type: 'string' },
      titleIdeas: { type: 'array', items: { type: 'string' } },
      thumbnailImprovements: { type: 'array', items: { type: 'string' } },
      retentionPlan: { type: 'array', items: { type: 'string' } },
      topicOpportunities: { type: 'array', items: { type: 'string' } },
      publishingStrategy: { type: 'string' },
    },
    required: [
      'diagnosis',
      'titleIdeas',
      'thumbnailImprovements',
      'retentionPlan',
      'topicOpportunities',
      'publishingStrategy',
    ],
  };

  const systemInstruction =
    `You are a YouTube growth and audience retention strategist. Write all output fields strictly in clear, natural ${targetLang}. Diagnose underperformance strictly from the supplied metrics ` +
    '(impressions, CTR, retention, traffic sources, returning vs new viewers). Never claim knowledge of YouTube confidential recommendation algorithms.';

  return runStructuredJson<{
    diagnosis: string;
    titleIdeas: string[];
    thumbnailImprovements: string[];
    retentionPlan: string[];
    topicOpportunities: string[];
    publishingStrategy: string;
  }>(systemInstruction, JSON.stringify(payload), schema);
}

export async function generateSeoBundle(payload: {
  topic: string;
  scriptOrNotes: string;
  category: string;
  targetAudience: string;
  language: string;
  targetCountry: string;
  primaryKeyword: string;
  format: string;
  timestamps?: string;
  links?: string;
}) {
  const targetLang = resolveTargetLanguage(payload.language);
  const schema = {
    type: 'object',
    properties: {
      titles: { type: 'array', items: { type: 'string' } },
      description: { type: 'string' },
      tags: { type: 'array', items: { type: 'string' } },
      hashtags: { type: 'array', items: { type: 'string' } },
      thumbnailConcepts: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            conceptName: { type: 'string' },
            overlayText: { type: 'string' },
            composition: { type: 'string' },
            imagePrompt: { type: 'string' },
          },
          required: ['conceptName', 'overlayText', 'composition', 'imagePrompt'],
        },
      },
      chapters: { type: 'array', items: { type: 'string' } },
      pinnedComment: { type: 'string' },
      communityPost: { type: 'string' },
      shortsCaption: { type: 'string' },
      scriptOutline: { type: 'string' },
      videoIdeas: { type: 'array', items: { type: 'string' } },
    },
    required: [
      'titles',
      'description',
      'tags',
      'hashtags',
      'thumbnailConcepts',
      'chapters',
      'pinnedComment',
      'communityPost',
      'shortsCaption',
      'scriptOutline',
      'videoIdeas',
    ],
  };

  const systemInstruction =
    `You are an elite YouTube SEO and packaging director. Write the generated titles, description, tags, chapters, pinnedComment, communityPost, shortsCaption, scriptOutline, videoIdeas, and thumbnail concept text strictly in clear, natural ${targetLang}. Generate exactly 10 high-clarity, non-clickbait SEO titles with diverse angles, ` +
    'a structured YouTube description (with opening hook, chapters if timestamps supplied, and supplied links), 15–20 relevant search and long-tail tags, ' +
    '3–5 non-spammy hashtags, 3 distinct thumbnail concepts with image generation prompts, chapters, pinned comment, community post, Shorts caption, script outline, and 5 follow-up video ideas. ' +
    'Never use misleading clickbait or keyword stuffing.';

  return runStructuredJson<{
    titles: string[];
    description: string;
    tags: string[];
    hashtags: string[];
    thumbnailConcepts: Array<{
      conceptName: string;
      overlayText: string;
      composition: string;
      imagePrompt: string;
    }>;
    chapters: string[];
    pinnedComment: string;
    communityPost: string;
    shortsCaption: string;
    scriptOutline: string;
    videoIdeas: string[];
  }>(systemInstruction, JSON.stringify(payload), schema);
}

export async function generateCompetitorGapReport(payload: {
  ownChannelTitle: string;
  ownNiche: string;
  language?: string;
  competitors: Array<{
    title: string;
    subscribers: number;
    views: number;
    videoCount: number;
    uploadsPerMonth: number;
  }>;
}) {
  const targetLang = resolveTargetLanguage(payload.language);
  const schema = {
    type: 'object',
    properties: {
      executiveSummary: { type: 'string' },
      contentGaps: { type: 'array', items: { type: 'string' } },
      topicOpportunities: { type: 'array', items: { type: 'string' } },
      differentiationStrategies: { type: 'array', items: { type: 'string' } },
    },
    required: [
      'executiveSummary',
      'contentGaps',
      'topicOpportunities',
      'differentiationStrategies',
    ],
  };

  const systemInstruction =
    `You are a YouTube competitive intelligence strategist. Write all output strings strictly in clear, natural ${targetLang}. Analyze public competitor metrics cleanly, noting clearly that competitor analysis relies on public metrics rather than private creator analytics.`;

  return runStructuredJson<{
    executiveSummary: string;
    contentGaps: string[];
    topicOpportunities: string[];
    differentiationStrategies: string[];
  }>(systemInstruction, JSON.stringify(payload), schema);
}

export async function generateContentPlanIdeas(payload: {
  niche: string;
  goal: string;
  cadencePerWeek: number;
  country: string;
  language?: string;
}) {
  const targetLang = resolveTargetLanguage(payload.language);
  const schema = {
    type: 'object',
    properties: {
      strategyNote: { type: 'string' },
      items: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            topic: { type: 'string' },
            format: { type: 'string', enum: ['long_form', 'shorts', 'live', 'community'] },
            primaryKeyword: { type: 'string' },
            notes: { type: 'string' },
          },
          required: ['title', 'topic', 'format', 'primaryKeyword', 'notes'],
        },
      },
    },
    required: ['strategyNote', 'items'],
  };

  return runStructuredJson<{
    strategyNote: string;
    items: Array<{
      title: string;
      topic: string;
      format: 'long_form' | 'shorts' | 'live' | 'community';
      primaryKeyword: string;
      notes: string;
    }>;
  }>(
    `You are a YouTube editorial calendar strategist. Write strategyNote, titles, topics, primaryKeyword, and production notes strictly in clear, natural ${targetLang} (keep format enum strictly long_form|shorts|live|community). Produce 6 concrete, non-generic video ideas with actionable production notes.`,
    JSON.stringify(payload),
    schema,
  );
}

export async function discoverTrendsAndUpdates(payload: {
  niche: string;
  country: string;
  language: string;
}) {
  const targetLang = resolveTargetLanguage(payload.language);
  const ai = getGeminiClient();
  const prompt =
    `Write the entire briefing strictly in clear, natural "${targetLang}". Research the latest YouTube creator trends, official YouTube policy/product updates, and emerging content ideas for niche "${payload.niche}", ` +
    `country "${payload.country}", target language "${targetLang}". Provide:\n` +
    `1. 4 rising niche topic trends with why they are gaining traction\n` +
    `2. 3 recent official YouTube policy or studio product updates with publication timeframe\n` +
    `3. 4 immediate video angles creators can publish this week.`;

  const interaction = await ai.interactions.create({
    model: MODEL_NAME,
    input: prompt,
    tools: [{ type: 'google_search' }],
    store: false,
  });

  const sources: Array<{ url: string; title: string }> = [];
  const seen = new Set<string>();
  for (const step of interaction.steps ?? []) {
    if (step.type === 'model_output') {
      for (const block of step.content ?? []) {
        if (block.type === 'text') {
          for (const ann of block.annotations ?? []) {
            if (ann.type === 'url_citation' && ann.url && !seen.has(ann.url)) {
              try {
                const parsed = new URL(ann.url);
                if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
                  seen.add(ann.url);
                  sources.push({ url: parsed.toString(), title: ann.title || parsed.hostname });
                }
              } catch {
                // Skip malformed URL citations
              }
            }
          }
        }
      }
    }
  }

  return {
    briefingMarkdown: interaction.output_text?.trim() || 'No trend briefing generated.',
    sources,
    generatedAt: new Date().toISOString(),
  };
}

export async function streamCreatorAssistant(
  payload: {
    message: string;
    history: Array<{ role: 'user' | 'assistant'; content: string }>;
    channelContext?: string;
    language?: string;
  },
  onDelta: (textChunk: string) => void,
) {
  const targetLang = resolveTargetLanguage(payload.language);
  const ai = getGeminiClient();
  const historyTranscript = payload.history
    .slice(-10)
    .map((m) => `${m.role === 'user' ? 'Creator' : 'CreatorPilot AI'}: ${m.content}`)
    .join('\n\n');

  const input = historyTranscript
    ? `Previous conversation:\n${historyTranscript}\n\nCreator: ${payload.message}`
    : payload.message;

  const systemInstruction =
    'You are CreatorPilot AI, a specialized YouTube growth, SEO, copyright education, monetization, and audience retention advisor. ' +
    `Respond strictly in clear, natural ${targetLang}. ` +
    'Be specific, evidence-based, and structured. Never claim access to YouTube confidential algorithm weights or private Content ID databases, and never provide binding legal advice. ' +
    (payload.channelContext ? `\n\nConnected Channel Context:\n${payload.channelContext}` : '');

  const stream = await ai.interactions.create({
    model: MODEL_NAME,
    input,
    system_instruction: systemInstruction,
    stream: true,
    store: false,
  });

  for await (const event of stream) {
    if (event.event_type === 'step.delta' && event.delta.type === 'text' && event.delta.text) {
      onDelta(event.delta.text);
    }
  }
}
