import { GoogleGenAI, Part, Type, ThinkingLevel } from '@google/genai';
import { AiAdvisorError } from './aiAdvisor';

export type AiModeratorSensitivity = 'lenient' | 'balanced' | 'strict';

export interface AiModeratorConfig {
  enabled: boolean;
  autoModerateChat: boolean;
  autoTriageReports: boolean;
  autoInspectDisputes: boolean;
  autoEnforceActions: boolean;
  autoMuteOnRepeat: boolean;
  muteDurationMinutes: number;
  confidenceThreshold: number;
  strikeBanThreshold: number;
  sensitivity: AiModeratorSensitivity;
  blockedKeywords: string[];
  customRulesPrompt: string;
}

export const DEFAULT_AI_MODERATOR_CONFIG: AiModeratorConfig = {
  enabled: true,
  autoModerateChat: true,
  autoTriageReports: true,
  autoInspectDisputes: true,
  autoEnforceActions: false,
  autoMuteOnRepeat: true,
  muteDurationMinutes: 30,
  confidenceThreshold: 85,
  strikeBanThreshold: 3,
  sensitivity: 'balanced',
  blockedKeywords: [],
  customRulesPrompt: '',
};

export type AiModerationDecision =
  | 'allow'
  | 'warn'
  | 'block'
  | 'auto_mute'
  | 'dismiss'
  | 'warn_player'
  | 'suspend_player'
  | 'escalate_staff'
  | 'approve_score'
  | 'flag_dispute'
  | 'cancel_match'
  | 'needs_human_review'
  | 'none'
  | 'monitor'
  | 'mute_chat'
  | 'suspend_review'
  | 'error';

export type AiModerationSeverity = 'low' | 'medium' | 'high' | 'critical';

export interface AiModerationLog {
  id: string;
  targetType: 'chat' | 'report' | 'match' | 'sandbox' | 'player_audit';
  targetId: string;
  playerId?: string | null;
  playerUsername?: string | null;
  sourceLabel: string;
  inputPreview: string;
  decision: AiModerationDecision;
  severity: AiModerationSeverity;
  confidence: number;
  category: string;
  summaryMn: string;
  summaryEn: string;
  autoExecuted: boolean;
  model: string;
  status: 'completed' | 'error';
  errorMessage?: string;
  reviewedByStaff?: boolean;
  createdAt: string;
}

export interface AiChatModerationResult {
  decision: 'allow' | 'warn' | 'block' | 'auto_mute';
  severity: AiModerationSeverity;
  category:
    | 'clean'
    | 'toxicity'
    | 'harassment'
    | 'hate_speech'
    | 'spam_scam'
    | 'match_fixing'
    | 'cheating_promo';
  confidence: number;
  reasonMn: string;
  reasonEn: string;
  model: string;
}

export interface AiReportTriageResult {
  recommendedAction: 'dismiss' | 'warn_player' | 'suspend_player' | 'escalate_staff';
  riskScore: number;
  severity: AiModerationSeverity;
  confidence: number;
  summaryMn: string;
  summaryEn: string;
  reasoningMn: string;
  reasoningEn: string;
  model: string;
  analyzedAt: string;
}

export interface AiMatchAuditResult {
  verdict: 'approve_score' | 'flag_dispute' | 'cancel_match' | 'needs_human_review';
  detectedScoreA: number | null;
  detectedScoreB: number | null;
  proofMatchesSubmittedScore: boolean | null;
  confidence: number;
  summaryMn: string;
  summaryEn: string;
  anomalies: string[];
  model: string;
  analyzedAt: string;
}

export interface AiPlayerRiskAudit {
  riskLevel: 'trusted' | 'watch' | 'elevated' | 'critical';
  smurfRisk: number;
  toxicityRisk: number;
  recommendedAction: 'none' | 'monitor' | 'mute_chat' | 'suspend_review';
  confidence: number;
  summaryMn: string;
  summaryEn: string;
  signals: string[];
  model: string;
  analyzedAt: string;
}

let cachedClient: GoogleGenAI | null = null;
let cachedKey = '';
let hydrogenCooldownUntil = 0;

function getModGeminiClient(): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY ?? '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new AiAdvisorError(
      503,
      'Gemini API түлхүүр тохируулагдаагүй байна. Settings > Secrets хэсгээс GEMINI_API_KEY-г шалгана уу.'
    );
  }
  if (!cachedClient || cachedKey !== apiKey) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    cachedKey = apiKey;
  }
  return cachedClient;
}

function getHttpStatus(err: unknown): number | undefined {
  if (!err || typeof err !== 'object') return undefined;
  const e = err as Record<string, unknown>;
  if (typeof e.status === 'number') return e.status;
  if (typeof e.code === 'number') return e.code;
  return undefined;
}

function getCandidateModels(): ('gemini-4-hydrogen' | 'gemini-3.5-flash-lite')[] {
  if (Date.now() < hydrogenCooldownUntil) {
    return ['gemini-3.5-flash-lite'];
  }
  return ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'];
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function clampPct(n: unknown, fallback = 75): number {
  const num = Number(n);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(0, Math.min(100, Math.round(num)));
}

function normalizeSeverity(raw: unknown): AiModerationSeverity {
  if (raw === 'low' || raw === 'medium' || raw === 'high' || raw === 'critical') return raw;
  return 'low';
}

function extractInlineImagePart(imageUrl?: string | null): Part | null {
  if (!imageUrl || typeof imageUrl !== 'string') return null;
  const trimmed = imageUrl.trim();
  const match = /^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,([A-Za-z0-9+/=]+)$/i.exec(trimmed);
  if (!match) return null;
  // Cap binary payload size cleanly (~1.2MB base64)
  if (match[2].length > 1_600_000) return null;
  return {
    inlineData: {
      mimeType: match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase(),
      data: match[2],
    },
  };
}

function throwMappedGeminiError(lastError: unknown): never {
  const status = getHttpStatus(lastError);
  const rawMessage = lastError instanceof Error ? lastError.message : String(lastError);
  if (status === 400 || status === 401 || status === 403 || /API_KEY|PERMISSION_DENIED/i.test(rawMessage)) {
    throw new AiAdvisorError(
      status ?? 403,
      'Gemini API түлхүүр хүчингүй эсвэл эрхгүй байна. Settings > Secrets хэсгээс GEMINI_API_KEY-г шалгана уу.'
    );
  }
  if (status === 429 || /RESOURCE_EXHAUSTED/i.test(rawMessage)) {
    throw new AiAdvisorError(
      429,
      'AI Модератор хүсэлтийн хязгаар түр дүүрсэн байна. Хэдхэн секундийн дараа дахин оролдоно уу.'
    );
  }
  if (status === 503 || /UNAVAILABLE|high demand/i.test(rawMessage)) {
    throw new AiAdvisorError(
      503,
      'Gemini AI сервер түр ачаалалтай байна. Түр хүлээгээд дахин оролдоно уу.'
    );
  }
  if (status === 404 || /NOT_FOUND/i.test(rawMessage)) {
    throw new AiAdvisorError(
      502,
      'AI Модератор загвар одоогоор боломжгүй байна.'
    );
  }
  throw new AiAdvisorError(
    502,
    rawMessage || 'AI Модератор хариу боловсруулахад алдаа гарлаа.'
  );
}

function findMatchedBlockedKeyword(text: string, keywords?: string[]): string | null {
  if (!Array.isArray(keywords) || keywords.length === 0) return null;
  const normalized = text.toLowerCase().trim();
  for (const rawKw of keywords) {
    const kw = String(rawKw ?? '').trim().toLowerCase();
    if (kw.length >= 2 && normalized.includes(kw)) {
      return rawKw.trim();
    }
  }
  return null;
}

export async function moderateChatText(input: {
  text: string;
  senderUsername: string;
  channel: 'lobby' | 'match' | 'dm' | 'sandbox';
  recentMessages?: string[];
  config: AiModeratorConfig;
}): Promise<AiChatModerationResult> {
  const matchedKw = findMatchedBlockedKeyword(input.text, input.config.blockedKeywords);
  if (matchedKw) {
    return {
      decision: 'block',
      severity: 'high',
      category: 'toxicity',
      confidence: 100,
      reasonMn: `Хориотой үг/хэллэг ("${matchedKw}") илэрсэн тул мессежийг шууд хаалаа.`,
      reasonEn: `Blocked immediately by keyword filter ("${matchedKw}").`,
      model: 'keyword-shield',
    };
  }

  const ai = getModGeminiClient();
  const candidateModels = getCandidateModels();

  const sensitivityGuidance =
    input.config.sensitivity === 'strict'
      ? 'STRICT policy: Flag mild profanity, aggressive flaming, suspicious links, and passive-aggressive harassment as warn/block.'
      : input.config.sensitivity === 'lenient'
      ? 'LENIENT policy: Allow normal competitive banter ("ez", "nice try", mild frustration) and only block severe hate speech, slurs, doxxing, real-money scams/phishing, cheat selling, or severe harassment.'
      : 'BALANCED policy: Allow friendly competitive FPS banter and callouts, warn on toxic insults/spam, and block slurs, hate speech, threats, scam/phishing links, match-fixing, or cheat promotion.';

  const customRules = input.config.customRulesPrompt.trim()
    ? `Extra Admin Rules: ${input.config.customRulesPrompt.trim().slice(0, 600)}`
    : '';

  const systemInstruction = [
    'You are the automated esports trust & safety AI Moderator for MONGOL FACEIT (a Mongolian Standoff 2 competitive platform).',
    'You understand Mongolian (both Cyrillic like "алах", "хулгай", "новш", "гөлөг", "пизда", and Latin transliterated Mongolian like "suka", "lalar", "pizda", "huts", "sda", "novsh"), English, and Russian gaming chat.',
    sensitivityGuidance,
    customRules,
    'Evaluate ONLY the new message in context. Do not punish normal game callouts like "kill mid", "rush B", "shoot", "bomb", "eco", "gg", "ns", "nt".',
    'decision rules:',
    '- "allow": clean, tactical callout, or harmless banter.',
    '- "warn": mild toxicity, spam, excessive caps/flooding, or borderline disrespect.',
    '- "block": explicit insults, hate speech, slurs, threats, cheat advertisement, or phishing/scam links.',
    '- "auto_mute": extreme hate speech, severe harassment/doxxing, or blatant match-fixing/cheat selling.',
    'Provide short, clear explanations in BOTH Mongolian (reasonMn) and English (reasonEn).',
  ]
    .filter(Boolean)
    .join('\n');

  const payload = {
    channel: input.channel,
    sender: input.senderUsername,
    newMessage: input.text.slice(0, 600),
    recentContext: (input.recentMessages ?? []).slice(-4),
  };

  let lastError: unknown = null;
  for (let attempt = 0; attempt < candidateModels.length; attempt += 1) {
    const model = candidateModels[attempt];
    try {
      const response = await ai.models.generateContent({
        model,
        contents: JSON.stringify(payload),
        config: {
          systemInstruction,
          thinkingConfig: {
            thinkingLevel: model === 'gemini-4-hydrogen' ? ThinkingLevel.LOW : ThinkingLevel.MINIMAL,
          },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              decision: {
                type: Type.STRING,
                description: 'One of: allow, warn, block, auto_mute',
              },
              severity: {
                type: Type.STRING,
                description: 'One of: low, medium, high, critical',
              },
              category: {
                type: Type.STRING,
                description:
                  'One of: clean, toxicity, harassment, hate_speech, spam_scam, match_fixing, cheating_promo',
              },
              confidence: {
                type: Type.INTEGER,
                description: 'Confidence score from 0 to 100',
              },
              reasonMn: {
                type: Type.STRING,
                description: 'Concise 1-sentence reason in Mongolian Cyrillic',
              },
              reasonEn: {
                type: Type.STRING,
                description: 'Concise 1-sentence reason in English',
              },
            },
            required: ['decision', 'severity', 'category', 'confidence', 'reasonMn', 'reasonEn'],
          },
        },
      });

      const raw = (response.text ?? '').trim();
      if (!raw) throw new Error('Empty response from Gemini AI Moderator');
      const parsed = JSON.parse(raw) as Partial<AiChatModerationResult>;

      const validDecisions = ['allow', 'warn', 'block', 'auto_mute'] as const;
      const decision = validDecisions.includes(parsed.decision as (typeof validDecisions)[number])
        ? (parsed.decision as AiChatModerationResult['decision'])
        : 'allow';

      const validCategories = [
        'clean',
        'toxicity',
        'harassment',
        'hate_speech',
        'spam_scam',
        'match_fixing',
        'cheating_promo',
      ] as const;
      const category = validCategories.includes(parsed.category as (typeof validCategories)[number])
        ? (parsed.category as AiChatModerationResult['category'])
        : 'clean';

      return {
        decision,
        severity: normalizeSeverity(parsed.severity),
        category,
        confidence: clampPct(parsed.confidence, 82),
        reasonMn:
          typeof parsed.reasonMn === 'string' && parsed.reasonMn.trim()
            ? parsed.reasonMn.trim()
            : decision === 'allow'
            ? 'Зөрчил илрээгүй.'
            : 'Чат дүрэм зөрчсөн тул анхааруулга өгөв.',
        reasonEn:
          typeof parsed.reasonEn === 'string' && parsed.reasonEn.trim()
            ? parsed.reasonEn.trim()
            : decision === 'allow'
            ? 'Message complies with community rules.'
            : 'Message flagged by Auto AI Moderator.',
        model,
      };
    } catch (err) {
      lastError = err;
      const status = getHttpStatus(err);
      if (model === 'gemini-4-hydrogen' && (status === 503 || status === 429)) {
        hydrogenCooldownUntil = Date.now() + 90_000;
      }
      if (status === 400 || status === 401 || status === 403 || status === 404) {
        break;
      }
      if (attempt < candidateModels.length - 1) {
        await sleep(120);
      }
    }
  }

  throwMappedGeminiError(lastError);
}

export async function triagePlayerReport(input: {
  report: {
    id: string;
    matchCode: string;
    reason: string;
    details: string;
    createdAt: string;
  };
  reportedPlayer: {
    username: string;
    elo: number;
    matchesPlayed: number;
    wins: number;
    kills: number;
    deaths: number;
    isVerifiedPlayer: boolean;
    priorReportsCount: number;
    moderationStrikes: number;
    isBanned: boolean;
  };
  reporterUsername: string;
  matchSummary?: {
    status: string;
    mapName: string | null;
    teamAScore: number | null;
    teamBScore: number | null;
    disputeReason?: string | null;
  } | null;
  config: AiModeratorConfig;
}): Promise<AiReportTriageResult> {
  const ai = getModGeminiClient();
  const candidateModels = getCandidateModels();

  const customRules = input.config.customRulesPrompt.trim()
    ? `Extra Admin Rules: ${input.config.customRulesPrompt.trim().slice(0, 600)}`
    : '';

  const systemInstruction = [
    'You are the automated esports integrity & conduct AI Moderator for MONGOL FACEIT (Standoff 2).',
    'Analyze the submitted player report, reporter claim, player statistics (K/D, ELO, matches played, prior reports, strikes), and match context.',
    'Do not recommend permanent suspension ("suspend_player") from a single vague accusation unless there are repeated reports, clear admission/evidence in details, extreme K/D anomaly, or high strikes.',
    'Sensitivity mode: ' + input.config.sensitivity.toUpperCase(),
    customRules,
    'Provide clear, objective summaries and reasoning in BOTH Mongolian Cyrillic and English.',
  ]
    .filter(Boolean)
    .join('\n');

  let lastError: unknown = null;
  for (let attempt = 0; attempt < candidateModels.length; attempt += 1) {
    const model = candidateModels[attempt];
    try {
      const response = await ai.models.generateContent({
        model,
        contents: JSON.stringify(input),
        config: {
          systemInstruction,
          thinkingConfig: {
            thinkingLevel: model === 'gemini-4-hydrogen' ? ThinkingLevel.LOW : ThinkingLevel.MINIMAL,
          },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              recommendedAction: {
                type: Type.STRING,
                description: 'One of: dismiss, warn_player, suspend_player, escalate_staff',
              },
              riskScore: {
                type: Type.INTEGER,
                description: 'Player risk score from 0 to 100',
              },
              severity: {
                type: Type.STRING,
                description: 'One of: low, medium, high, critical',
              },
              confidence: {
                type: Type.INTEGER,
                description: 'Confidence score from 0 to 100',
              },
              summaryMn: {
                type: Type.STRING,
                description: 'Short 1-sentence verdict summary in Mongolian Cyrillic',
              },
              summaryEn: {
                type: Type.STRING,
                description: 'Short 1-sentence verdict summary in English',
              },
              reasoningMn: {
                type: Type.STRING,
                description: '2-sentence analysis in Mongolian Cyrillic',
              },
              reasoningEn: {
                type: Type.STRING,
                description: '2-sentence analysis in English',
              },
            },
            required: [
              'recommendedAction',
              'riskScore',
              'severity',
              'confidence',
              'summaryMn',
              'summaryEn',
              'reasoningMn',
              'reasoningEn',
            ],
          },
        },
      });

      const raw = (response.text ?? '').trim();
      if (!raw) throw new Error('Empty response from Gemini AI Moderator');
      const parsed = JSON.parse(raw) as Partial<AiReportTriageResult>;

      const validActions = ['dismiss', 'warn_player', 'suspend_player', 'escalate_staff'] as const;
      const recommendedAction = validActions.includes(
        parsed.recommendedAction as (typeof validActions)[number]
      )
        ? (parsed.recommendedAction as AiReportTriageResult['recommendedAction'])
        : 'escalate_staff';

      return {
        recommendedAction,
        riskScore: clampPct(parsed.riskScore, 50),
        severity: normalizeSeverity(parsed.severity),
        confidence: clampPct(parsed.confidence, 80),
        summaryMn:
          typeof parsed.summaryMn === 'string' && parsed.summaryMn.trim()
            ? parsed.summaryMn.trim()
            : 'AI гомдлын үнэлгээ бэлэн боллоо.',
        summaryEn:
          typeof parsed.summaryEn === 'string' && parsed.summaryEn.trim()
            ? parsed.summaryEn.trim()
            : 'AI report triage completed.',
        reasoningMn:
          typeof parsed.reasoningMn === 'string' && parsed.reasoningMn.trim()
            ? parsed.reasoningMn.trim()
            : '',
        reasoningEn:
          typeof parsed.reasoningEn === 'string' && parsed.reasoningEn.trim()
            ? parsed.reasoningEn.trim()
            : '',
        model,
        analyzedAt: new Date().toISOString(),
      };
    } catch (err) {
      lastError = err;
      const status = getHttpStatus(err);
      if (model === 'gemini-4-hydrogen' && (status === 503 || status === 429)) {
        hydrogenCooldownUntil = Date.now() + 90_000;
      }
      if (status === 400 || status === 401 || status === 403 || status === 404) {
        break;
      }
      if (attempt < candidateModels.length - 1) {
        await sleep(120);
      }
    }
  }

  throwMappedGeminiError(lastError);
}

export async function auditMatchDisputeOrProof(input: {
  matchCode: string;
  mode: string;
  mapName: string | null;
  status: string;
  teamAName: string;
  teamBName: string;
  teamAScore: number | null;
  teamBScore: number | null;
  disputeReason?: string | null;
  proofUrl?: string;
  proofImageUrl?: string | null;
  players: Array<{ username: string; teamSide: 'A' | 'B' | null; elo: number }>;
  recentChat?: string[];
  config: AiModeratorConfig;
}): Promise<AiMatchAuditResult> {
  const ai = getModGeminiClient();
  const candidateModels = getCandidateModels();

  const inlineImage = extractInlineImagePart(input.proofImageUrl);
  const hasInlineImage = Boolean(inlineImage);

  const systemInstruction = [
    'You are the automated esports match referee & scoreboard auditor AI for MONGOL FACEIT (Standoff 2).',
    'Inspect the submitted match scores, dispute claim, team rosters, and any attached Standoff 2 scoreboard screenshot.',
    hasInlineImage
      ? 'An uploaded scoreboard screenshot is attached. Read the final Team/CT vs T round scores visible in the screenshot and verify whether they match teamAScore and teamBScore. Check for obvious screenshot tampering or mismatched map/players.'
      : 'No inline screenshot image bytes were provided; evaluate consistency of the submitted scores, dispute reason, and chat context.',
    'Standoff 2 Competitive usually finishes at 13 rounds (or 10/8 in Allies/Duels, or overtime).',
    'verdict options:',
    '- "approve_score": Evidence supports the submitted score with no major dispute issues.',
    '- "flag_dispute": Score mismatch, missing proof, or credible dispute claim requiring staff inspection.',
    '- "cancel_match": Match appears invalid/abandoned/remade or severely disputed before valid completion.',
    '- "needs_human_review": Ambiguous evidence or low screenshot readability.',
    'Write summaryMn in crisp Mongolian Cyrillic and summaryEn in concise English.',
  ].join('\n');

  const metaJson = JSON.stringify({
    matchCode: input.matchCode,
    mode: input.mode,
    mapName: input.mapName,
    status: input.status,
    teamAName: input.teamAName,
    teamBName: input.teamBName,
    submittedScoreA: input.teamAScore,
    submittedScoreB: input.teamBScore,
    disputeReason: input.disputeReason ?? null,
    proofUrl: input.proofUrl ?? null,
    hasInlineScreenshot: hasInlineImage,
    players: input.players,
    recentChat: (input.recentChat ?? []).slice(-6),
  });

  const parts: Part[] = [];
  if (inlineImage) {
    parts.push(inlineImage);
  }
  parts.push({ text: metaJson });

  let lastError: unknown = null;
  for (let attempt = 0; attempt < candidateModels.length; attempt += 1) {
    const model = candidateModels[attempt];
    try {
      const response = await ai.models.generateContent({
        model,
        contents: { parts },
        config: {
          systemInstruction,
          thinkingConfig: {
            thinkingLevel: model === 'gemini-4-hydrogen' ? ThinkingLevel.LOW : ThinkingLevel.MINIMAL,
          },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              verdict: {
                type: Type.STRING,
                description:
                  'One of: approve_score, flag_dispute, cancel_match, needs_human_review',
              },
              detectedScoreA: {
                type: Type.INTEGER,
                nullable: true,
                description: 'Score A read from screenshot, or null if not visible',
              },
              detectedScoreB: {
                type: Type.INTEGER,
                nullable: true,
                description: 'Score B read from screenshot, or null if not visible',
              },
              proofMatchesSubmittedScore: {
                type: Type.BOOLEAN,
                nullable: true,
                description: 'Whether screenshot score matches submitted scores, or null if no image',
              },
              confidence: {
                type: Type.INTEGER,
                description: 'Confidence score from 0 to 100',
              },
              summaryMn: {
                type: Type.STRING,
                description: '2-sentence referee audit summary in Mongolian Cyrillic',
              },
              summaryEn: {
                type: Type.STRING,
                description: '2-sentence referee audit summary in English',
              },
              anomalies: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Short list of detected issues or verification points',
              },
            },
            required: [
              'verdict',
              'confidence',
              'summaryMn',
              'summaryEn',
              'anomalies',
            ],
          },
        },
      });

      const raw = (response.text ?? '').trim();
      if (!raw) throw new Error('Empty response from Gemini AI Match Auditor');
      const parsed = JSON.parse(raw) as Partial<AiMatchAuditResult>;

      const validVerdicts = [
        'approve_score',
        'flag_dispute',
        'cancel_match',
        'needs_human_review',
      ] as const;
      const verdict = validVerdicts.includes(parsed.verdict as (typeof validVerdicts)[number])
        ? (parsed.verdict as AiMatchAuditResult['verdict'])
        : 'needs_human_review';

      const detA =
        typeof parsed.detectedScoreA === 'number' && Number.isFinite(parsed.detectedScoreA)
          ? Math.max(0, Math.min(30, Math.round(parsed.detectedScoreA)))
          : null;
      const detB =
        typeof parsed.detectedScoreB === 'number' && Number.isFinite(parsed.detectedScoreB)
          ? Math.max(0, Math.min(30, Math.round(parsed.detectedScoreB)))
          : null;

      return {
        verdict,
        detectedScoreA: detA,
        detectedScoreB: detB,
        proofMatchesSubmittedScore:
          typeof parsed.proofMatchesSubmittedScore === 'boolean'
            ? parsed.proofMatchesSubmittedScore
            : null,
        confidence: clampPct(parsed.confidence, 76),
        summaryMn:
          typeof parsed.summaryMn === 'string' && parsed.summaryMn.trim()
            ? parsed.summaryMn.trim()
            : 'Тоглолтын нотолгоо болон маргааны AI шалгалт дууслаа.',
        summaryEn:
          typeof parsed.summaryEn === 'string' && parsed.summaryEn.trim()
            ? parsed.summaryEn.trim()
            : 'AI match proof audit finished.',
        anomalies: Array.isArray(parsed.anomalies)
          ? parsed.anomalies.map((x) => String(x).trim()).filter(Boolean).slice(0, 5)
          : [],
        model,
        analyzedAt: new Date().toISOString(),
      };
    } catch (err) {
      lastError = err;
      const status = getHttpStatus(err);
      if (model === 'gemini-4-hydrogen' && (status === 503 || status === 429)) {
        hydrogenCooldownUntil = Date.now() + 90_000;
      }
      if (status === 400 || status === 401 || status === 403 || status === 404) {
        break;
      }
      if (attempt < candidateModels.length - 1) {
        await sleep(120);
      }
    }
  }

  throwMappedGeminiError(lastError);
}

export async function analyzePlayerConduct(input: {
  player: {
    id: string;
    username: string;
    elo: number;
    matchesPlayed: number;
    wins: number;
    kills: number;
    deaths: number;
    isVerifiedPlayer: boolean;
    trustScore: number;
    moderationStrikes: number;
    isMuted: boolean;
    isBanned: boolean;
    recentEloHistory: number[];
  };
  reportsAgainst: Array<{
    reason: string;
    details: string;
    status: string;
    createdAt: string;
  }>;
  recentAiLogs: Array<{
    targetType: string;
    decision: string;
    category: string;
    severity: string;
    inputPreview: string;
    createdAt: string;
  }>;
  config: AiModeratorConfig;
}): Promise<AiPlayerRiskAudit> {
  const ai = getModGeminiClient();
  const candidateModels = getCandidateModels();

  const kd = input.player.deaths > 0 ? (input.player.kills / input.player.deaths).toFixed(2) : input.player.kills.toFixed(2);
  const winRate = input.player.matchesPlayed > 0
    ? Math.round((input.player.wins / input.player.matchesPlayed) * 100)
    : 0;

  const systemInstruction = [
    'You are the FACEIT-grade Trust & Safety AI Risk Profiler for MONGOL FACEIT (Standoff 2 competitive platform).',
    'Evaluate the player profile, combat metrics (K/D, Win Rate, ELO trajectory, match count, verification status), Trust Score (0-100), moderation strikes, reports filed against them, and recent AI moderation logs.',
    'Assess:',
    '- smurfRisk (0-100): high K/D (>2.0) + high win rate (>75%) on a low match count (<15) or unverified account signals smurf/boosting risk.',
    '- toxicityRisk (0-100): strikes, low trustScore, chat blocks, or toxicity/harassment reports.',
    '- riskLevel: trusted | watch | elevated | critical',
    '- recommendedAction: none | monitor | mute_chat | suspend_review',
    'Provide concise summaries in BOTH Mongolian Cyrillic (summaryMn) and English (summaryEn), plus up to 4 short factual signals.',
  ].join('\n');

  const payload = {
    player: {
      ...input.player,
      kdRatio: kd,
      winRatePct: winRate,
    },
    reportsCount: input.reportsAgainst.length,
    recentReports: input.reportsAgainst.slice(0, 6),
    recentAiLogs: input.recentAiLogs.slice(0, 8),
  };

  let lastError: unknown = null;
  for (let attempt = 0; attempt < candidateModels.length; attempt += 1) {
    const model = candidateModels[attempt];
    try {
      const response = await ai.models.generateContent({
        model,
        contents: JSON.stringify(payload),
        config: {
          systemInstruction,
          thinkingConfig: {
            thinkingLevel: model === 'gemini-4-hydrogen' ? ThinkingLevel.LOW : ThinkingLevel.MINIMAL,
          },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              riskLevel: {
                type: Type.STRING,
                description: 'One of: trusted, watch, elevated, critical',
              },
              smurfRisk: {
                type: Type.INTEGER,
                description: '0 to 100 smurf/boosting risk score',
              },
              toxicityRisk: {
                type: Type.INTEGER,
                description: '0 to 100 toxicity/misconduct risk score',
              },
              recommendedAction: {
                type: Type.STRING,
                description: 'One of: none, monitor, mute_chat, suspend_review',
              },
              confidence: {
                type: Type.INTEGER,
                description: '0 to 100 confidence percentage',
              },
              summaryMn: {
                type: Type.STRING,
                description: '2-sentence risk summary in Mongolian Cyrillic',
              },
              summaryEn: {
                type: Type.STRING,
                description: '2-sentence risk summary in English',
              },
              signals: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Up to 4 short risk or trust indicators',
              },
            },
            required: [
              'riskLevel',
              'smurfRisk',
              'toxicityRisk',
              'recommendedAction',
              'confidence',
              'summaryMn',
              'summaryEn',
              'signals',
            ],
          },
        },
      });

      const raw = (response.text ?? '').trim();
      if (!raw) throw new Error('Empty response from Gemini Player Conduct Profiler');
      const parsed = JSON.parse(raw) as Partial<AiPlayerRiskAudit>;

      const validRisk = ['trusted', 'watch', 'elevated', 'critical'] as const;
      const riskLevel = validRisk.includes(parsed.riskLevel as (typeof validRisk)[number])
        ? (parsed.riskLevel as AiPlayerRiskAudit['riskLevel'])
        : 'watch';

      const validAction = ['none', 'monitor', 'mute_chat', 'suspend_review'] as const;
      const recommendedAction = validAction.includes(
        parsed.recommendedAction as (typeof validAction)[number]
      )
        ? (parsed.recommendedAction as AiPlayerRiskAudit['recommendedAction'])
        : 'monitor';

      return {
        riskLevel,
        smurfRisk: clampPct(parsed.smurfRisk, 15),
        toxicityRisk: clampPct(parsed.toxicityRisk, 15),
        recommendedAction,
        confidence: clampPct(parsed.confidence, 82),
        summaryMn:
          typeof parsed.summaryMn === 'string' && parsed.summaryMn.trim()
            ? parsed.summaryMn.trim()
            : 'Тоглогчийн AI итгэлцэл ба эрсдэлийн үнэлгээ дууслаа.',
        summaryEn:
          typeof parsed.summaryEn === 'string' && parsed.summaryEn.trim()
            ? parsed.summaryEn.trim()
            : 'Player AI conduct & risk assessment complete.',
        signals: Array.isArray(parsed.signals)
          ? parsed.signals.map((x) => String(x).trim()).filter(Boolean).slice(0, 4)
          : [],
        model,
        analyzedAt: new Date().toISOString(),
      };
    } catch (err) {
      lastError = err;
      const status = getHttpStatus(err);
      if (model === 'gemini-4-hydrogen' && (status === 503 || status === 429)) {
        hydrogenCooldownUntil = Date.now() + 90_000;
      }
      if (status === 400 || status === 401 || status === 403 || status === 404) {
        break;
      }
      if (attempt < candidateModels.length - 1) {
        await sleep(120);
      }
    }
  }

  throwMappedGeminiError(lastError);
}
