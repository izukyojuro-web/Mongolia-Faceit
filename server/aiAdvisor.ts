import { GoogleGenAI, Part, ThinkingLevel, Type } from '@google/genai';

export type AiAdvisorFocus = 'matchmaking' | 'veto' | 'training';
export type AiAdvisorLanguage = 'mn' | 'en';

export interface AiMapStatSummary {
  mapName: string;
  played: number;
  wins: number;
  winRate: number;
  kd: string;
}

export interface AiLobbySummary {
  code: string;
  name: string;
  mode: string;
  playersCount: number;
  maxPlayers: number;
  selectedMap: string;
}

export interface AiTournamentSummary {
  title: string;
  format: string;
  status: string;
  prizePool: string;
}

export interface AiAdvisorContextInput {
  focus: AiAdvisorFocus;
  language: AiAdvisorLanguage;
  player: {
    username: string;
    elo: number;
    rankTier: string;
    matchesPlayed: number;
    wins: number;
    winRate: number;
    kd: string;
    region: string;
    hasTeam: boolean;
    teamName?: string | null;
  } | null;
  mapStats: AiMapStatSummary[];
  openLobbies: AiLobbySummary[];
  activeTournaments: AiTournamentSummary[];
  activeMatchContext?: {
    matchCode: string;
    mode: string;
    bannedMaps: string[];
    remainingMaps: string[];
    teamAName: string;
    teamBName: string;
  } | null;
}

export interface AiRecommendationResult {
  headline: string;
  recommendedMode: string;
  recommendedModeId: 'competitive_5v5' | 'allies_2v2' | 'duels_1v1' | 'tournament';
  recommendedMap: string;
  avoidMap: string;
  summary: string;
  tips: string[];
  confidenceNote: string;
  generatedAt: string;
  model: string;
}

export class AiAdvisorError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const VALID_MODES = ['competitive_5v5', 'allies_2v2', 'duels_1v1', 'tournament'] as const;
const STANDOFF_MAPS = [
  'Sandstone',
  'Province',
  'Rust',
  'Zone 9',
  'Breeze',
  'Dune',
  'Hanami',
] as const;

let cachedClient: GoogleGenAI | null = null;
let cachedApiKey = '';

function getGeminiClient(): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY ?? '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new AiAdvisorError(
      503,
      'Gemini API түлхүүр (GEMINI_API_KEY) тохируулагдаагүй байна. Vercel Environment Variables эсвэл Settings > Secrets хэсэгт GEMINI_API_KEY-г нэмнэ үү.'
    );
  }
  if (!cachedClient || cachedApiKey !== apiKey) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    cachedApiKey = apiKey;
  }
  return cachedClient;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getHttpStatus(err: unknown): number | undefined {
  if (!err || typeof err !== 'object') return undefined;
  const e = err as Record<string, unknown>;
  if (typeof e.status === 'number') return e.status;
  if (typeof e.code === 'number') return e.code;
  return undefined;
}

let hydrogenCooldownUntil = 0;

function getCandidateModels(): ('gemini-4-hydrogen' | 'gemini-3.5-flash-lite')[] {
  if (Date.now() < hydrogenCooldownUntil) {
    return ['gemini-3.5-flash-lite'];
  }
  return ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'];
}

export async function generateAiRecommendation(
  input: AiAdvisorContextInput
): Promise<AiRecommendationResult> {
  const ai = getGeminiClient();
  const isMn = input.language === 'mn';
  const candidateModels = getCandidateModels();

  const systemInstruction = isMn
    ? [
        'Чи бол MONGOL FACEIT (Монголын Standoff 2 өрсөлдөөнт платформ)-ийн "ChatLock" нэртэй мэргэжлийн esports дасгалжуулагч ба AI санал болгогч юм.',
        'БҮХ тайлбар, гарчиг, зөвлөгөө, дүгнэлтийг заавал цэвэр, ойлгомжтой МОНГОЛ ХЭЛ (Кирилл бичиг)-ээр бич.',
        'Standoff 2 мапын нэрс (Sandstone, Province, Rust, Zone 9, Breeze, Dune, Hanami) болон ELO, K/D, Win Rate, Veto зэрэг нэр томьёог оновчтой ашигла.',
        'Өгөгдсөн тоглогчийн бодит статистик, идэвхтэй лобби, тэмцээний нөхцөлд тулгуурлан товч, бодитой 3 тактик/бэлтгэлийн зөвлөмж өг.',
        'recommendedModeId нь зөвхөн competitive_5v5, allies_2v2, duels_1v1, tournament гэсэн 4 утгын нэг байна.',
        'recommendedMap ба avoidMap нь зөвхөн албан ёсны 7 мапын нэрнээс (Sandstone, Province, Rust, Zone 9, Breeze, Dune, Hanami) тус бүр ялгаатай нэр байна.',
      ].join(' ')
    : [
        'You are "ChatLock", the professional Standoff 2 tactical coach and matchmaking advisor for MONGOL FACEIT.',
        'Write all headline, summary, tips, and confidenceNote fields in crisp, concise English.',
        'Ground your recommendation in the player ELO, K/D, map win rates, active lobbies, and tournaments provided.',
        'recommendedModeId must be one of: competitive_5v5, allies_2v2, duels_1v1, tournament.',
        'recommendedMap and avoidMap must be distinct official Standoff 2 maps from: Sandstone, Province, Rust, Zone 9, Breeze, Dune, Hanami.',
      ].join(' ');

  const focusLabel =
    input.focus === 'veto'
      ? isMn
        ? 'Мап сонголт ба хориглолт (Map Veto)'
        : 'Map Pick & Ban Strategy (Veto)'
      : input.focus === 'training'
      ? isMn
        ? 'Ур чадвар ба K/D, ELO ахиулах бэлтгэл'
        : 'Skill Training & ELO Climb Focus'
      : isMn
      ? 'Одоо тоглоход хамгийн тохиромжтой горим ба лобби'
      : 'Best Game Mode & Lobby Recommendation Right Now';

  const promptPayload = {
    focus: focusLabel,
    player: input.player ?? {
      username: isMn ? 'Шинэ тоглогч' : 'Guest Player',
      elo: 1000,
      rankTier: 'Silver',
      matchesPlayed: 0,
      wins: 0,
      winRate: 0,
      kd: '1.00',
      region: 'Ulaanbaatar',
      hasTeam: false,
    },
    mapStats: input.mapStats,
    openLobbies: input.openLobbies.slice(0, 6),
    activeTournaments: input.activeTournaments.slice(0, 4),
    activeMatchContext: input.activeMatchContext ?? null,
  };

  let lastError: unknown = null;
  for (let attempt = 0; attempt < candidateModels.length; attempt += 1) {
    const model = candidateModels[attempt];
    try {
      const response = await ai.models.generateContent({
        model,
        contents: JSON.stringify(promptPayload),
        config: {
          systemInstruction,
          thinkingConfig: {
            thinkingLevel: model === 'gemini-4-hydrogen' ? ThinkingLevel.LOW : ThinkingLevel.MINIMAL,
          },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              headline: {
                type: Type.STRING,
                description: isMn
                  ? 'Тоглогчид зориулсан гол санал (1 богино өгүүлбэр, Монгол хэлээр)'
                  : 'Short headline recommendation (1 concise sentence)',
              },
              recommendedMode: {
                type: Type.STRING,
                description: isMn
                  ? 'Санал болгож буй тоглолтын горимын нэр (жишээ: 5v5 Өрсөлдөөнт)'
                  : 'Recommended mode display name',
              },
              recommendedModeId: {
                type: Type.STRING,
                description:
                  'One of competitive_5v5, allies_2v2, duels_1v1, tournament',
              },
              recommendedMap: {
                type: Type.STRING,
                description:
                  'Official Standoff 2 map to pick/play: Sandstone, Province, Rust, Zone 9, Breeze, Dune, or Hanami',
              },
              avoidMap: {
                type: Type.STRING,
                description:
                  'Official Standoff 2 map to ban/avoid: Sandstone, Province, Rust, Zone 9, Breeze, Dune, or Hanami',
              },
              summary: {
                type: Type.STRING,
                description: isMn
                  ? 'Шалтгаан ба статистик дүгнэлт (2-3 өгүүлбэр, Монгол хэлээр)'
                  : '2-3 sentence analysis grounded in stats and lobbies',
              },
              tips: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: isMn
                  ? '3 тодорхой, хэрэгжихүйц тактик/бэлтгэлийн зөвлөмөө (Монгол хэлээр)'
                  : '3 concrete tactical or training tips',
              },
              confidenceNote: {
                type: Type.STRING,
                description: isMn
                  ? 'Санал ямар статистик/нөхцөлд тулгуурласан тухай богино тайлбар (Монгол хэлээр)'
                  : 'Short note explaining what stats/context drove this suggestion',
              },
            },
            required: [
              'headline',
              'recommendedMode',
              'recommendedModeId',
              'recommendedMap',
              'avoidMap',
              'summary',
              'tips',
              'confidenceNote',
            ],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        throw new Error('Empty response from Gemini API');
      }
      const parsed = JSON.parse(rawText) as Partial<AiRecommendationResult>;

      const modeId = VALID_MODES.includes(
        parsed.recommendedModeId as (typeof VALID_MODES)[number]
      )
        ? (parsed.recommendedModeId as AiRecommendationResult['recommendedModeId'])
        : 'competitive_5v5';

      const recMap = STANDOFF_MAPS.includes(
        parsed.recommendedMap as (typeof STANDOFF_MAPS)[number]
      )
        ? (parsed.recommendedMap as string)
        : 'Sandstone';

      const banMap =
        STANDOFF_MAPS.includes(parsed.avoidMap as (typeof STANDOFF_MAPS)[number]) &&
        parsed.avoidMap !== recMap
          ? (parsed.avoidMap as string)
          : STANDOFF_MAPS.find((m) => m !== recMap) ?? 'Dune';

      const tips = Array.isArray(parsed.tips)
        ? parsed.tips
            .map((t) => String(t).trim())
            .filter(Boolean)
            .slice(0, 4)
        : [];

      return {
        headline:
          typeof parsed.headline === 'string' && parsed.headline.trim()
            ? parsed.headline.trim()
            : isMn
            ? 'Таны үзүүлэлтэд тохирсон AI санал'
            : 'Personalized AI Recommendation',
        recommendedMode:
          typeof parsed.recommendedMode === 'string' && parsed.recommendedMode.trim()
            ? parsed.recommendedMode.trim()
            : modeId,
        recommendedModeId: modeId,
        recommendedMap: recMap,
        avoidMap: banMap,
        summary:
          typeof parsed.summary === 'string' && parsed.summary.trim()
            ? parsed.summary.trim()
            : '',
        tips,
        confidenceNote:
          typeof parsed.confidenceNote === 'string' && parsed.confidenceNote.trim()
            ? parsed.confidenceNote.trim()
            : '',
        generatedAt: new Date().toISOString(),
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
        await sleep(150);
      }
    }
  }

  const status = getHttpStatus(lastError);
  const rawMessage = lastError instanceof Error ? lastError.message : String(lastError);
  if (status === 400 || status === 401 || status === 403 || /API_KEY|PERMISSION_DENIED/i.test(rawMessage)) {
    throw new AiAdvisorError(
      status ?? 403,
      isMn
        ? 'Gemini API түлхүүр хүчингүй эсвэл эрхгүй байна. Settings > Secrets хэсгээс GEMINI_API_KEY-г шалгана уу.'
        : 'Gemini API key is invalid or lacks permission. Please verify GEMINI_API_KEY in Settings > Secrets.'
    );
  }
  if (status === 429 || /RESOURCE_EXHAUSTED/i.test(rawMessage)) {
    throw new AiAdvisorError(
      429,
      isMn
        ? 'AI хүсэлтийн хязгаар түр дүүрсэн байна. Хэдхэн секундийн дараа дахин оролдоно уу.'
        : 'Gemini API rate limit reached. Please retry in a few seconds.'
    );
  }
  if (status === 503 || /UNAVAILABLE|high demand/i.test(rawMessage)) {
    throw new AiAdvisorError(
      503,
      isMn
        ? 'Gemini AI сервер түр ачаалалтай байна. Хэдхэн секундийн дараа дахин оролдоно уу.'
        : 'Gemini AI service is temporarily busy. Please retry in a few seconds.'
    );
  }
  if (status === 404 || /NOT_FOUND/i.test(rawMessage)) {
    throw new AiAdvisorError(
      502,
      isMn
        ? 'AI загвар одоогоор боломжгүй байна. Түр хүлээгээд дахин оролдоно уу.'
        : 'Requested Gemini model is currently unavailable.'
    );
  }
  throw new AiAdvisorError(
    502,
    isMn
      ? 'AI зөвлөхөөс хариу авахад алдаа гарлаа. Дахин оролдоно уу.'
      : 'Could not generate AI recommendation right now. Please try again.'
  );
}

export type ChatLockMode = 'general' | 'tactics' | 'analysis' | 'training';

export interface ChatLockAttachmentInput {
  name: string;
  mimeType: string;
  kind: 'image' | 'pdf' | 'text';
  dataBase64?: string;
  textContent?: string;
}

export interface ChatLockTurnInput {
  role: 'user' | 'model';
  text: string;
  attachments?: ChatLockAttachmentInput[];
}

export interface ChatLockChatInput {
  language: AiAdvisorLanguage;
  mode?: ChatLockMode;
  messages: ChatLockTurnInput[];
  player: AiAdvisorContextInput['player'];
  mapStats: AiMapStatSummary[];
  openLobbies: AiLobbySummary[];
  activeTournaments: AiTournamentSummary[];
  activeMatchContext?: AiAdvisorContextInput['activeMatchContext'];
}

function mapGeminiError(lastError: unknown, isMn: boolean): AiAdvisorError {
  const status = getHttpStatus(lastError);
  const rawMessage = lastError instanceof Error ? lastError.message : String(lastError);
  if (status === 400 || status === 401 || status === 403 || /API_KEY|PERMISSION_DENIED/i.test(rawMessage)) {
    return new AiAdvisorError(
      status ?? 403,
      isMn
        ? 'Gemini API түлхүүр хүчингүй эсвэл эрхгүй байна. Settings > Secrets хэсгээс GEMINI_API_KEY-г шалгана уу.'
        : 'Gemini API key is invalid or lacks permission. Please verify GEMINI_API_KEY in Settings > Secrets.'
    );
  }
  if (status === 429 || /RESOURCE_EXHAUSTED/i.test(rawMessage)) {
    return new AiAdvisorError(
      429,
      isMn
        ? 'ChatLock хүсэлтийн хязгаар түр дүүрсэн байна. Хэдхэн секундийн дараа дахин оролдоно уу.'
        : 'ChatLock rate limit reached. Please retry in a few seconds.'
    );
  }
  if (status === 503 || /UNAVAILABLE|high demand/i.test(rawMessage)) {
    return new AiAdvisorError(
      503,
      isMn
        ? 'ChatLock AI сервер түр ачаалалтай байна. Хэдхэн секундийн дараа дахин оролдоно уу.'
        : 'ChatLock AI service is temporarily busy. Please retry in a few seconds.'
    );
  }
  if (status === 404 || /NOT_FOUND/i.test(rawMessage)) {
    return new AiAdvisorError(
      502,
      isMn
        ? 'ChatLock AI загвар одоогоор боломжгүй байна. Түр хүлээгээд дахин оролдоно уу.'
        : 'Requested Gemini model is currently unavailable.'
    );
  }
  return new AiAdvisorError(
    502,
    isMn
      ? 'ChatLock-оос хариу авахад алдаа гарлаа. Дахин оролдоно уу.'
      : 'Could not reach ChatLock right now. Please try again.'
  );
}

function buildTurnParts(turn: ChatLockTurnInput, isMn: boolean, includeBinary: boolean): Part[] {
  const parts: Part[] = [];
  for (const att of turn.attachments ?? []) {
    if (att.kind === 'text' && att.textContent) {
      parts.push({
        text: isMn
          ? `[Хавсаргасан текст файл: ${att.name}]\n\`\`\`\n${att.textContent.slice(0, 24000)}\n\`\`\``
          : `[Attached text file: ${att.name}]\n\`\`\`\n${att.textContent.slice(0, 24000)}\n\`\`\``,
      });
    } else if (includeBinary && att.dataBase64 && (att.kind === 'image' || att.kind === 'pdf')) {
      parts.push({
        inlineData: {
          mimeType: att.mimeType,
          data: att.dataBase64,
        },
      });
    } else if (!includeBinary && (att.kind === 'image' || att.kind === 'pdf')) {
      parts.push({
        text: isMn ? `[Өмнөх хавсралт: ${att.name}]` : `[Earlier attachment: ${att.name}]`,
      });
    }
  }
  const cleanText = turn.text.trim();
  parts.push({
    text:
      cleanText ||
      (isMn
        ? 'Хавсаргасан зураг болон файлыг нарийвчлан шинжилж тайлбарлаж өгнө үү.'
        : 'Please analyze and explain the attached image(s) or file(s) in detail.'),
  });
  return parts;
}

export async function streamChatLockReply(
  input: ChatLockChatInput,
  callbacks: {
    onDelta: (chunkText: string) => void;
    signal?: AbortSignal;
  }
): Promise<{ model: string; fullText: string }> {
  const ai = getGeminiClient();
  const isMn = input.language === 'mn';
  const mode = input.mode ?? 'general';
  const candidateModels = getCandidateModels();

  const trimmedHistory = input.messages
    .filter((m) => m.text.trim().length > 0 || (m.attachments && m.attachments.length > 0))
    .slice(-20);
  if (trimmedHistory.length === 0) {
    throw new AiAdvisorError(
      400,
      isMn ? 'Хоосон мессеж илгээх боломжгүй.' : 'Message cannot be empty.'
    );
  }

  const lastMessage = trimmedHistory[trimmedHistory.length - 1];
  if (lastMessage.role !== 'user') {
    throw new AiAdvisorError(
      400,
      isMn ? 'Сүүлийн мессеж хэрэглэгчийнх байх ёстой.' : 'Last message must be from user.'
    );
  }

  const priorSlice = trimmedHistory.slice(0, -1);
  const priorTurns = priorSlice.map((m, idx) => ({
    role: m.role,
    parts: buildTurnParts(m, isMn, idx >= priorSlice.length - 3),
  }));
  const lastParts = buildTurnParts(lastMessage, isMn, true);

  const contextSnapshot = JSON.stringify({
    player: input.player,
    mapStats: input.mapStats,
    openLobbies: input.openLobbies.slice(0, 6),
    activeTournaments: input.activeTournaments.slice(0, 4),
    activeMatchContext: input.activeMatchContext ?? null,
  });

  const modeDirective = isMn
    ? mode === 'tactics'
      ? 'Одоогийн горим: ТАКТИК & МАП VETO. Standoff 2-ын мап callout, смок/флаш шугам, эдийн засаг, 5v5 veto дараалалд голчлон төвлөр.'
      : mode === 'analysis'
      ? 'Одоогийн горим: ЗУРАГ & ФАЙЛ ШИНЖИЛГЭЭ. Хэрэглэгчийн оруулсан зураг, скриншот, онооны самбар, тохиргоо, PDF эсвэл файлыг нарийн задлан шинжилж тодорхой дүгнэлт гарга.'
      : mode === 'training'
      ? 'Одоогийн горим: БЭЛТГЭЛ & ELO ДАСГАЛЖУУЛАГЧ. Aim, crosshair placement, тоглолтын сэтгэл зүй, K/D ба ELO өсгөх өдөр тутмын дасгалд төвлөр.'
      : 'Одоогийн горим: ЕРӨНХИЙ ЧАТ. ChatGPT шиг олон талын асуулт, зураг/файл тайлбар, Standoff 2 болон бусад сэдвээр чөлөөтэй, тодорхой тусал.'
    : mode === 'tactics'
    ? 'Active mode: TACTICS & MAP VETO. Prioritize Standoff 2 callouts, utility setups, economy rounds, and 5v5 map veto decisions.'
    : mode === 'analysis'
    ? 'Active mode: VISUAL & FILE ANALYSIS. Inspect uploaded screenshots, scoreboards, settings, PDFs, or text files carefully and give structured insights.'
    : mode === 'training'
    ? 'Active mode: TRAINING & ELO COACHING. Focus on aim drills, crosshair placement, habits, and actionable ELO progression plans.'
    : 'Active mode: GENERAL ASSISTANT. Help conversationally like ChatGPT across uploaded images, files, Standoff 2 topics, and general queries.';

  const systemInstruction = isMn
    ? [
        'Чи бол MONGOL FACEIT (Монголын Standoff 2 өрсөлдөөнт эспортын платформ)-ийн "ChatLock" нэртэй ухаалаг, мультимодал AI туслах юм.',
        'ChatGPT шиг ээлтэй, цэгцтэй, ойлгомжтой бүтэцтэйгээр БҮХ хариултаа цэвэр МОНГОЛ ХЭЛ (Кирилл бичиг)-ээр өг (код болон техник нэр томьёог оновчтой ашигла).',
        'Хэрэглэгч зураг, скриншот, PDF, код болон текст файл хавсаргасан бол түүний агуулгыг бодитоор харж уншаад нарийвчлан шинжилж тайлбарла.',
        modeDirective,
        'Доорх платформын бодит мэдээллийг тоглогчид тохирсон хувийн зөвлөгөө өгөх шаардлагатай үед ашиглаарай:',
        contextSnapshot,
      ].join('\n')
    : [
        'You are "ChatLock", the intelligent multimodal AI assistant and Standoff 2 tactical coach on MONGOL FACEIT.',
        'Respond clearly, cleanly, and concisely in English like ChatGPT, using Markdown tables, lists, or code blocks when useful.',
        'When the user attaches images, screenshots, PDFs, or text/code files, carefully inspect their contents and answer accurately.',
        modeDirective,
        'Live platform & player snapshot for context (reference naturally when relevant):',
        contextSnapshot,
      ].join('\n');

  let lastError: unknown = null;
  for (let attempt = 0; attempt < candidateModels.length; attempt += 1) {
    const model = candidateModels[attempt];
    let emittedAny = false;
    let fullText = '';

    try {
      const chat = ai.chats.create({
        model,
        history: priorTurns,
        config: {
          systemInstruction,
          thinkingConfig: {
            thinkingLevel: model === 'gemini-4-hydrogen' ? ThinkingLevel.LOW : ThinkingLevel.MINIMAL,
          },
        },
      });

      const hasFallback = attempt < candidateModels.length - 1;
      const attemptController = new AbortController();
      const onParentAbort = () => attemptController.abort();
      callbacks.signal?.addEventListener('abort', onParentAbort, { once: true });

      const withFirstTokenTimeout = <T>(promise: Promise<T>): Promise<T> => {
        if (!hasFallback) return promise;
        return new Promise<T>((resolve, reject) => {
          const timer = setTimeout(() => {
            attemptController.abort();
            const err = new Error('Primary AI model first-token timeout');
            (err as { status?: number }).status = 503;
            reject(err);
          }, 10_000);
          promise.then(
            (val) => {
              clearTimeout(timer);
              resolve(val);
            },
            (err) => {
              clearTimeout(timer);
              reject(err);
            }
          );
        });
      };

      try {
        const streamResponse = await withFirstTokenTimeout(
          chat.sendMessageStream({
            message: lastParts,
            config: { abortSignal: attemptController.signal },
          })
        );

        const iterator = streamResponse[Symbol.asyncIterator]();
        while (true) {
          const nextStep = !emittedAny && hasFallback
            ? await withFirstTokenTimeout(iterator.next())
            : await iterator.next();
          if (nextStep.done) break;
          if (callbacks.signal?.aborted) {
            await iterator.return?.(undefined).catch(() => {});
            break;
          }
          const chunk = nextStep.value;
          const delta = typeof chunk.text === 'string' ? chunk.text : '';
          if (delta) {
            emittedAny = true;
            fullText += delta;
            callbacks.onDelta(delta);
          }
        }
      } finally {
        callbacks.signal?.removeEventListener('abort', onParentAbort);
      }

      if (!fullText && !callbacks.signal?.aborted) {
        throw new Error('Empty streaming response from Gemini API');
      }
      return { model, fullText };
    } catch (err) {
      lastError = err;
      const status = getHttpStatus(err);
      if (model === 'gemini-4-hydrogen' && (status === 503 || status === 429)) {
        hydrogenCooldownUntil = Date.now() + 90_000;
      }
      if (emittedAny || status === 400 || status === 401 || status === 403 || status === 404) {
        break;
      }
      if (attempt < candidateModels.length - 1) {
        await sleep(150);
      }
    }
  }

  throw mapGeminiError(lastError, isMn);
}
