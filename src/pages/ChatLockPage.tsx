import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  Check,
  Copy,
  Crosshair,
  Download,
  FileCode2,
  FileText,
  Image as ImageIcon,
  MapPin,
  MessageSquare,
  Mic,
  MicOff,
  PanelLeft,
  PanelLeftClose,
  Paperclip,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Send,
  Shield,
  Square,
  Swords,
  Trash2,
  Trophy,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import {
  ChatLockAttachment,
  ChatLockMode,
  getKdRatio,
  getRankTier,
  getWinRate,
} from '../types/platform';
import { AvatarDisplay } from '../components/AvatarDisplay';
import { ErrorBanner } from '../components/StateViews';
import chatlockEmblemImg from '../assets/images/chatlock_emblem_1796829317928.jpg';

const CHATLOCK_EMBLEM_SRC = chatlockEmblemImg;

const TEXT_FILE_EXTS = new Set([
  'txt',
  'md',
  'csv',
  'json',
  'log',
  'js',
  'jsx',
  'ts',
  'tsx',
  'py',
  'html',
  'css',
  'xml',
  'yaml',
  'yml',
  'cfg',
  'ini',
]);

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
}

async function compressImageIfNeeded(
  file: File
): Promise<{ mimeType: string; dataBase64: string; previewUrl: string }> {
  const rawDataUrl = await readFileAsDataUrl(file);
  const commaIdx = rawDataUrl.indexOf(',');
  const rawBase64 = commaIdx >= 0 ? rawDataUrl.slice(commaIdx + 1) : rawDataUrl;

  if (file.type === 'image/gif' || file.size <= 750 * 1024) {
    return {
      mimeType: file.type || 'image/png',
      dataBase64: rawBase64,
      previewUrl: rawDataUrl,
    };
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 1440;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        if (width >= height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve({
          mimeType: file.type || 'image/png',
          dataBase64: rawBase64,
          previewUrl: rawDataUrl,
        });
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      const targetMime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
      const outUrl = canvas.toDataURL(targetMime, 0.86);
      const outComma = outUrl.indexOf(',');
      resolve({
        mimeType: targetMime,
        dataBase64: outComma >= 0 ? outUrl.slice(outComma + 1) : rawBase64,
        previewUrl: outUrl,
      });
    };
    img.onerror = () => {
      resolve({
        mimeType: file.type || 'image/png',
        dataBase64: rawBase64,
        previewUrl: rawDataUrl,
      });
    };
    img.src = rawDataUrl;
  });
}

async function processUploadedFiles(
  fileList: File[],
  isMn: boolean
): Promise<{ items: ChatLockAttachment[]; error: string | null }> {
  const items: ChatLockAttachment[] = [];
  let error: string | null = null;

  for (const file of fileList.slice(0, 4)) {
    if (file.size > 8 * 1024 * 1024) {
      error = isMn
        ? `"${file.name}" файл 8MB-аас их хэмжээтэй байна.`
        : `"${file.name}" exceeds the 8MB limit.`;
      continue;
    }

    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    const id = `att-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    if (file.type.startsWith('image/')) {
      try {
        const processed = await compressImageIfNeeded(file);
        items.push({
          id,
          name: file.name || 'screenshot.png',
          mimeType: processed.mimeType,
          size: file.size,
          kind: 'image',
          dataBase64: processed.dataBase64,
          previewUrl: processed.previewUrl,
        });
      } catch {
        error = isMn ? `Зураг уншиж чадсангүй: ${file.name}` : `Could not read image: ${file.name}`;
      }
      continue;
    }

    if (file.type === 'application/pdf' || ext === 'pdf') {
      try {
        const dataUrl = await readFileAsDataUrl(file);
        const commaIdx = dataUrl.indexOf(',');
        const dataBase64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : '';
        if (dataBase64) {
          items.push({
            id,
            name: file.name,
            mimeType: 'application/pdf',
            size: file.size,
            kind: 'pdf',
            dataBase64,
          });
        }
      } catch {
        error = isMn ? `PDF уншиж чадсангүй: ${file.name}` : `Could not read PDF: ${file.name}`;
      }
      continue;
    }

    if (file.type.startsWith('text/') || TEXT_FILE_EXTS.has(ext)) {
      try {
        const rawText = await file.text();
        if (!rawText.trim()) {
          error = isMn ? `"${file.name}" файл хоосон байна.` : `"${file.name}" is empty.`;
          continue;
        }
        items.push({
          id,
          name: file.name,
          mimeType: file.type || 'text/plain',
          size: file.size,
          kind: 'text',
          textContent: rawText.slice(0, 32000),
        });
      } catch {
        error = isMn ? `Файл уншиж чадсангүй: ${file.name}` : `Could not read file: ${file.name}`;
      }
      continue;
    }

    error = isMn
      ? `"${file.name}" төрөл дэмжигдээгүй байна (Зураг, PDF, TXT/MD/CSV/JSON/Код дэмжинэ).`
      : `Unsupported file type "${file.name}" (Images, PDF, TXT/MD/CSV/JSON/Code supported).`;
  }

  return { items, error };
}

export const ChatLockAvatar: React.FC<{ size?: 'xs' | 'sm' | 'md' | 'lg' }> = ({ size = 'sm' }) => {
  const [imgFailed, setImgFailed] = useState(false);

  const dims =
    size === 'lg'
      ? 'w-16 h-16 rounded-2xl'
      : size === 'md'
      ? 'w-10 h-10 rounded-xl'
      : size === 'xs'
      ? 'w-7 h-7 rounded-lg'
      : 'w-8 h-8 rounded-lg';

  const iconSize =
    size === 'lg'
      ? 'w-7 h-7'
      : size === 'md'
      ? 'w-5 h-5'
      : size === 'xs'
      ? 'w-3.5 h-3.5'
      : 'w-4 h-4';

  return (
    <div
      className={`${dims} overflow-hidden shrink-0 bg-[#121216] border border-[#ff5500]/40 flex items-center justify-center shadow-[0_4px_16px_-6px_rgba(255,85,0,0.45)]`}
    >
      {!imgFailed ? (
        <img
          src={CHATLOCK_EMBLEM_SRC}
          alt="ChatLock AI"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <Shield className={`${iconSize} text-[#ff5500]`} />
      )}
    </div>
  );
};

function renderInlineFormatting(text: string): React.ReactNode[] {
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 rounded bg-[#09090b] border border-[#26262b] font-mono-tabular text-[12px] text-[#ff8a4c]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

type ParsedBlock =
  | { type: 'code'; lang: string; content: string }
  | { type: 'table'; headers: string[]; rows: string[][] }
  | { type: 'lines'; lines: string[] };

function parseMarkdownBlocks(text: string): ParsedBlock[] {
  const rawLines = text.split('\n');
  const blocks: ParsedBlock[] = [];
  let i = 0;

  const isTableRow = (line: string) => {
    const t = line.trim();
    return t.startsWith('|') && t.endsWith('|') && t.length >= 3;
  };

  const isSeparatorRow = (line: string) => {
    const t = line.trim();
    return /^\|[\s:|-]+\|$/.test(t);
  };

  const splitTableCells = (line: string) =>
    line
      .trim()
      .slice(1, -1)
      .split('|')
      .map((cell) => cell.trim());

  let lineBuffer: string[] = [];
  const flushLineBuffer = () => {
    if (lineBuffer.length > 0) {
      blocks.push({ type: 'lines', lines: lineBuffer });
      lineBuffer = [];
    }
  };

  while (i < rawLines.length) {
    const current = rawLines[i];
    const trimmed = current.trim();

    if (trimmed.startsWith('```')) {
      flushLineBuffer();
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i += 1;
      while (i < rawLines.length && !rawLines[i].trim().startsWith('```')) {
        codeLines.push(rawLines[i]);
        i += 1;
      }
      if (i < rawLines.length) i += 1;
      blocks.push({ type: 'code', lang, content: codeLines.join('\n') });
      continue;
    }

    if (
      isTableRow(current) &&
      i + 1 < rawLines.length &&
      isSeparatorRow(rawLines[i + 1])
    ) {
      flushLineBuffer();
      const headers = splitTableCells(current);
      const rows: string[][] = [];
      i += 2;
      while (i < rawLines.length && isTableRow(rawLines[i])) {
        rows.push(splitTableCells(rawLines[i]));
        i += 1;
      }
      blocks.push({ type: 'table', headers, rows });
      continue;
    }

    lineBuffer.push(current);
    i += 1;
  }

  flushLineBuffer();
  return blocks;
}

export const ChatLockFormattedText: React.FC<{ text: string }> = ({ text }) => {
  const blocks = useMemo(() => parseMarkdownBlocks(text), [text]);

  return (
    <div className="space-y-2.5 text-[14px] leading-[1.68] text-[#e2e8f0] break-words">
      {blocks.map((block, blockIdx) => {
        if (block.type === 'code') {
          return (
            <div
              key={blockIdx}
              className="rounded-xl bg-[#09090b] border border-[#24242b] overflow-hidden my-2"
            >
              {block.lang && (
                <div className="px-3.5 py-1.5 border-b border-[#1e1e24] text-[11px] font-mono-tabular text-[#94a3b8]">
                  {block.lang}
                </div>
              )}
              <pre className="p-3.5 overflow-x-auto text-[12.5px] font-mono-tabular text-[#f8fafc] leading-relaxed">
                <code>{block.content}</code>
              </pre>
            </div>
          );
        }

        if (block.type === 'table') {
          return (
            <div
              key={blockIdx}
              className="overflow-x-auto rounded-xl border border-[#24242b] bg-[#0b0b0e] my-2"
            >
              <table className="w-full text-left border-collapse text-xs sm:text-[13px]">
                <thead>
                  <tr className="border-b border-[#24242b] bg-[#131318]">
                    {block.headers.map((h, hIdx) => (
                      <th
                        key={hIdx}
                        className="px-3.5 py-2.5 font-semibold text-[#f8fafc] whitespace-nowrap"
                      >
                        {renderInlineFormatting(h)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1c1c22]">
                  {block.rows.map((row, rIdx) => (
                    <tr key={rIdx} className="hover:bg-[#141419] transition-colors">
                      {row.map((cell, cIdx) => (
                        <td
                          key={cIdx}
                          className="px-3.5 py-2 text-[#cbd5e1] tabular-nums"
                        >
                          {renderInlineFormatting(cell)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }

        return (
          <div key={blockIdx} className="space-y-1.5">
            {block.lines.map((line, idx) => {
              const trimmed = line.trim();
              if (!trimmed) {
                return <div key={idx} className="h-1" />;
              }
              if (/^---+$/.test(trimmed)) {
                return <hr key={idx} className="border-[#24242b] my-2" />;
              }
              if (trimmed.startsWith('### ') || trimmed.startsWith('## ') || trimmed.startsWith('# ')) {
                const clean = trimmed.replace(/^#{1,3}\s+/, '');
                return (
                  <h4
                    key={idx}
                    className="font-display text-[15px] sm:text-base font-bold text-white pt-1.5"
                  >
                    {renderInlineFormatting(clean)}
                  </h4>
                );
              }
              if (/^[-*•]\s+/.test(trimmed)) {
                return (
                  <div key={idx} className="flex items-start gap-2.5 pl-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#ff5500] shrink-0 mt-[9px]" />
                    <span className="flex-1">
                      {renderInlineFormatting(trimmed.replace(/^[-*•]\s+/, ''))}
                    </span>
                  </div>
                );
              }
              const numMatch = trimmed.match(/^(\d+)[.)]\s+(.*)$/);
              if (numMatch) {
                return (
                  <div key={idx} className="flex items-start gap-2.5 pl-0.5">
                    <span className="font-mono-tabular text-xs font-bold text-[#ff5500] shrink-0 mt-1 min-w-[18px]">
                      {numMatch[1]}.
                    </span>
                    <span className="flex-1">{renderInlineFormatting(numMatch[2])}</span>
                  </div>
                );
              }
              return <p key={idx}>{renderInlineFormatting(trimmed)}</p>;
            })}
          </div>
        );
      })}
    </div>
  );
};

function formatMessageTime(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export const ChatLockPage: React.FC = () => {
  const {
    language,
    currentUser,
    activeMatch,
    lobbies,
    tournaments,
    chatLockMessages,
    chatLockThreads,
    activeChatLockThreadId,
    chatLockMode,
    setChatLockMode,
    chatLockStreaming,
    chatLockError,
    sendChatLockMessage,
    editAndResendChatLockMessage,
    regenerateLastChatLockReply,
    selectChatLockThread,
    createNewChatLockThread,
    deleteChatLockThread,
    stopChatLockStream,
    dismissChatLockError,
    setActivePage,
  } = usePlatform();

  const isMn = language === 'mn';
  const [input, setInput] = useState('');
  const [pendingAttachments, setPendingAttachments] = useState<ChatLockAttachment[]>([]);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<{ src: string; name: string } | null>(null);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileHistoryOpen, setMobileHistoryOpen] = useState(false);
  const [threadSearch, setThreadSearch] = useState('');
  const [showScrollBottom, setShowScrollBottom] = useState(false);

  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const openLobbiesCount = lobbies.filter((l) => l.status !== 'started').length;
  const openTournamentsCount = tournaments.filter((tr) => tr.status === 'open' || tr.status === 'live').length;

  const speechSupported = useMemo(() => {
    if (typeof window === 'undefined') return false;
    const w = window as unknown as Record<string, unknown>;
    return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
  }, []);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (distanceFromBottom < 220) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [chatLockMessages, chatLockStreaming]);

  const handleScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowScrollBottom(distanceFromBottom > 180);
  };

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  };

  const modes: { id: ChatLockMode; label: string }[] = [
    { id: 'general', label: isMn ? 'Ерөнхий чат' : 'General' },
    { id: 'tactics', label: isMn ? 'Мап & Veto' : 'Map & Veto' },
    { id: 'analysis', label: isMn ? 'Зураг & Файл' : 'Visual & Files' },
    { id: 'training', label: isMn ? 'Бэлтгэл & ELO' : 'Training' },
  ];

  const starterPrompts = isMn
    ? [
        {
          icon: Crosshair,
          title: 'Одоо тоглох горим ба лобби',
          prompt:
            'Миний одоогийн ELO болон идэвхтэй лоббинуудыг хараад өнөөдөр аль горим, аль мап дээр тоглох нь хамгийн ашигтай вэ?',
        },
        {
          icon: MapPin,
          title: 'Sandstone & Province тактик',
          prompt:
            'Standoff 2-ын Sandstone болон Province мап дээр T болон CT талд эхний раундад ямар тактик барих вэ?',
        },
        {
          icon: ImageIcon,
          title: 'Скриншот эсвэл файл шинжлүүлэх',
          prompt:
            'Би Standoff 2-ын онооны самбар эсвэл тохиргооны зургийг оруулахаар бэлдэж байна — юу юун дээр голчлон дүгнэлт хийх вэ?',
        },
        {
          icon: Zap,
          title: 'ELO ба K/D ахиулах төлөвлөгөө',
          prompt:
            'Миний статистик, хожлын хувь, мап дээрх үзүүлэлтэд үндэслээд ELO хурдан өсгөх 3 тодорхой зөвлөгөө өгөөч.',
        },
      ]
    : [
        {
          icon: Crosshair,
          title: 'Best Mode & Lobby Now',
          prompt:
            'Look at my current ELO and live open lobbies — which mode and map should I queue right now?',
        },
        {
          icon: MapPin,
          title: 'Sandstone & Province Tactics',
          prompt:
            'Give me practical T-side default and CT-side setup strategies for Sandstone and Province in Standoff 2.',
        },
        {
          icon: ImageIcon,
          title: 'Analyze Screenshots & Files',
          prompt:
            'How should I share match scoreboards, radar screenshots, or CSV stats with you for tactical feedback?',
        },
        {
          icon: Zap,
          title: 'ELO & K/D Breakdown',
          prompt:
            'Analyze my ELO, win rate, and map performance, then suggest 3 focused habits to climb faster.',
        },
      ];

  const handleFilesSelected = async (files: File[]) => {
    if (files.length === 0) return;
    setUploadError(null);
    const { items, error } = await processUploadedFiles(files, isMn);
    if (error) setUploadError(error);
    if (items.length > 0) {
      setPendingAttachments((prev) => [...prev, ...items].slice(0, 4));
      if (items.some((i) => i.kind === 'image' || i.kind === 'pdf')) {
        setChatLockMode('analysis');
      }
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const pastedFiles: File[] = [];
    for (const item of Array.from(e.clipboardData?.items ?? [])) {
      if (item.kind === 'file') {
        const f = item.getAsFile();
        if (f) pastedFiles.push(f);
      }
    }
    if (pastedFiles.length > 0) {
      e.preventDefault();
      void handleFilesSelected(pastedFiles);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const dropped = Array.from(e.dataTransfer?.files ?? []);
    if (dropped.length > 0) {
      void handleFilesSelected(dropped);
    }
  };

  const toggleVoiceInput = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!SpeechRec) return;

    const rec = new SpeechRec();
    rec.lang = isMn ? 'mn-MN' : 'en-US';
    rec.interimResults = false;
    rec.continuous = false;

    rec.onresult = (event) => {
      const chunks: string[] = [];
      for (let i = 0; i < event.results.length; i += 1) {
        const transcript = event.results[i]?.[0]?.transcript;
        if (transcript) chunks.push(transcript);
      }
      const spoken = chunks.join(' ').trim();
      if (spoken) {
        setInput((prev) => (prev.trim() ? `${prev.trim()} ${spoken}` : spoken));
      }
    };
    rec.onerror = () => {
      setIsListening(false);
      setUploadError(
        isMn
          ? 'Микрофон ашиглах зөвшөөрөл эсвэл дуу танилт амжилтгүй боллоо.'
          : 'Microphone permission or speech recognition failed.'
      );
    };
    rec.onend = () => {
      setIsListening(false);
    };

    recognitionRef.current = rec;
    setIsListening(true);
    try {
      rec.start();
    } catch {
      setIsListening(false);
    }
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = input.trim();
    if ((!trimmed && pendingAttachments.length === 0) || chatLockStreaming) return;
    const attachmentsToSend = pendingAttachments;
    setInput('');
    setPendingAttachments([]);
    setUploadError(null);
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
    await sendChatLockMessage(trimmed, {
      matchId: activeMatch?.id,
      attachments: attachmentsToSend,
      mode: chatLockMode,
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSubmit();
    }
  };

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedId(id);
    window.setTimeout(() => setCopiedId(null), 1600);
  };

  const handleExportMarkdown = () => {
    if (chatLockMessages.length === 0) return;
    const lines = [
      `# ChatLock — MONGOL FACEIT`,
      currentUser ? `Player: ${currentUser.username} (${currentUser.elo} ELO)` : '',
      `Date: ${new Date().toLocaleString()}`,
      '',
      ...chatLockMessages.map((m) => {
        const speaker = m.role === 'user' ? currentUser?.username ?? 'User' : 'ChatLock';
        const attNames = m.attachments?.length
          ? `\n> Attachments: ${m.attachments.map((a) => a.name).join(', ')}\n`
          : '';
        return `### ${speaker}\n${attNames}${m.text}\n`;
      }),
    ].filter(Boolean);
    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `chatlock-${new Date().toISOString().slice(0, 10)}.md`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const filteredThreads = useMemo(() => {
    const q = threadSearch.trim().toLowerCase();
    if (!q) return chatLockThreads;
    return chatLockThreads.filter(
      (th) =>
        th.title.toLowerCase().includes(q) ||
        th.messages.some((m) => m.text.toLowerCase().includes(q))
    );
  }, [chatLockThreads, threadSearch]);

  const lastAssistantId = useMemo(() => {
    for (let i = chatLockMessages.length - 1; i >= 0; i -= 1) {
      if (chatLockMessages[i].role === 'assistant') return chatLockMessages[i].id;
    }
    return null;
  }, [chatLockMessages]);

  const quickFollowUps = isMn
    ? ['Товчилж өг', 'Жишээ тактик нэм', 'Хүснэгтээр харьцуул']
    : ['Summarize briefly', 'Give tactical example', 'Compare as table'];

  const threadSidebarContent = (
    <div className="flex flex-col h-full">
      <div className="p-3.5 border-b border-[#202026] space-y-2.5">
        <button
          type="button"
          onClick={() => {
            createNewChatLockThread();
            setMobileHistoryOpen(false);
          }}
          className="w-full h-10 px-3.5 rounded-xl bg-[#ff5500] hover:bg-[#ff6a1f] text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>{isMn ? 'Шинэ харилцаа' : 'New Conversation'}</span>
        </button>

        {chatLockThreads.length > 0 && (
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#64748b] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={threadSearch}
              onChange={(e) => setThreadSearch(e.target.value)}
              placeholder={isMn ? 'Чатаас хайх...' : 'Search chats...'}
              className="w-full h-8 pl-8 pr-2.5 rounded-lg bg-[#141419] border border-[#24242c] focus:border-[#ff5500]/60 text-xs text-[#f8fafc] placeholder-[#64748b] focus:outline-none"
            />
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-2.5 space-y-1">
        <div className="px-2 py-1.5 text-[11px] font-semibold text-[#64748b]">
          {isMn ? 'Хадгалсан чатууд' : 'Recent Chats'}
        </div>

        {filteredThreads.length === 0 ? (
          <div className="px-3 py-6 text-center text-xs text-[#64748b] leading-relaxed">
            {chatLockThreads.length === 0
              ? isMn
                ? 'Таны харилцан яриа энд автоматаар хадгалагдана.'
                : 'Your conversations will appear here automatically.'
              : isMn
              ? 'Илэрц олдсонгүй.'
              : 'No matching chats.'}
          </div>
        ) : (
          filteredThreads.map((thread) => {
            const isSelected = activeChatLockThreadId === thread.id;
            return (
              <div
                key={thread.id}
                className={`group flex items-center gap-2 rounded-xl px-2.5 py-2 transition-colors ${
                  isSelected
                    ? 'bg-[#1a1a21] text-white'
                    : 'text-[#cbd5e1] hover:bg-[#15151a] hover:text-white'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    selectChatLockThread(thread.id);
                    setMobileHistoryOpen(false);
                  }}
                  className="flex-1 min-w-0 text-left cursor-pointer"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <MessageSquare
                      className={`w-3.5 h-3.5 shrink-0 ${
                        isSelected ? 'text-[#ff5500]' : 'text-[#64748b]'
                      }`}
                    />
                    <span className="text-xs font-medium truncate">{thread.title}</span>
                  </div>
                  <div className="pl-5.5 text-[11px] text-[#64748b] font-mono-tabular">
                    {formatMessageTime(thread.updatedAt)} · {thread.messages.length}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    deleteChatLockThread(thread.id);
                  }}
                  aria-label={isMn ? 'Чат устгах' : 'Delete thread'}
                  className="p-1.5 rounded-lg text-[#64748b] hover:text-[#fca5a5] hover:bg-[#ef4444]/10 opacity-70 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })
        )}
      </div>

      <div className="p-3.5 border-t border-[#202026] text-[11px] text-[#94a3b8] space-y-1">
        {currentUser ? (
          <>
            <div className="font-semibold text-[#f8fafc] truncate">{currentUser.username}</div>
            <div className="font-mono-tabular text-[#94a3b8]">
              {currentUser.elo} ELO · {getRankTier(currentUser.elo)}
            </div>
          </>
        ) : (
          <button
            type="button"
            onClick={() => setActivePage('login')}
            className="text-xs font-semibold text-[#ff8a4c] hover:text-white transition-colors cursor-pointer"
          >
            {isMn ? 'Нэвтэрч статистик холбох →' : 'Sign in to link stats →'}
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        if (!isDragging) setIsDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDragging(false);
      }}
      onDrop={handleDrop}
      className="max-w-[1200px] mx-auto surface-panel overflow-hidden flex h-[calc(100dvh-10.5rem)] lg:h-[calc(100vh-8.5rem)] min-h-[460px] relative"
    >
      {/* Hidden file picker */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/png,image/jpeg,image/webp,image/gif,application/pdf,text/*,.md,.csv,.json,.log,.ts,.tsx,.js,.py"
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          void handleFilesSelected(files);
          e.target.value = '';
        }}
      />

      {/* Drag & Drop Overlay */}
      {isDragging && (
        <div
          onDragLeave={() => setIsDragging(false)}
          className="absolute inset-0 z-50 bg-[#09090b]/90 backdrop-blur-sm border-2 border-dashed border-[#ff5500] rounded-2xl flex flex-col items-center justify-center gap-3 pointer-events-none"
        >
          <div className="w-14 h-14 rounded-2xl bg-[#ff5500]/15 border border-[#ff5500]/50 flex items-center justify-center text-[#ff5500]">
            <Upload className="w-7 h-7" />
          </div>
          <div className="font-display text-lg font-bold text-white">
            {isMn ? 'Зураг эсвэл файлаа энд чирж тавина уу' : 'Drop image or file to attach'}
          </div>
          <div className="text-xs text-[#94a3b8]">
            {isMn
              ? 'PNG, JPG, WebP, PDF, TXT, CSV, JSON, Код дэмжинэ'
              : 'Supports PNG, JPG, WebP, PDF, TXT, CSV, JSON, Code'}
          </div>
        </div>
      )}

      {/* Lightbox for Viewing Attached Images */}
      {lightboxImage && (
        <div
          onClick={() => setLightboxImage(null)}
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex items-center justify-center p-4 sm:p-8"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-4xl max-h-[88vh] flex flex-col gap-3"
          >
            <div className="flex items-center justify-between gap-4 text-xs text-[#e2e8f0]">
              <span className="truncate font-medium">{lightboxImage.name}</span>
              <button
                type="button"
                onClick={() => setLightboxImage(null)}
                className="p-1.5 rounded-lg bg-[#18181f] hover:bg-[#262630] text-white cursor-pointer"
                aria-label="Close image preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={lightboxImage.src}
              alt={lightboxImage.name}
              className="max-h-[80vh] w-auto object-contain rounded-xl border border-[#2a2a34]"
            />
          </div>
        </div>
      )}

      {/* Desktop Collapsible History Rail */}
      {sidebarOpen && (
        <aside className="hidden lg:flex w-[264px] shrink-0 bg-[#0d0d10] border-r border-[#222228] flex-col">
          {threadSidebarContent}
        </aside>
      )}

      {/* Mobile Thread History Drawer */}
      {mobileHistoryOpen && (
        <div className="lg:hidden fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex">
          <div className="w-72 max-w-[85vw] bg-[#0d0d10] border-r border-[#26262b] h-full flex flex-col">
            <div className="px-4 py-3 border-b border-[#222228] flex items-center justify-between">
              <span className="font-display text-sm font-bold text-white">ChatLock</span>
              <button
                type="button"
                onClick={() => setMobileHistoryOpen(false)}
                aria-label="Close chat history"
                className="p-1.5 rounded-lg text-[#94a3b8] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 min-h-0">{threadSidebarContent}</div>
          </div>
          <div className="flex-1" onClick={() => setMobileHistoryOpen(false)} />
        </div>
      )}

      {/* Main Conversational Workspace */}
      <div className="flex-1 min-w-0 flex flex-col bg-[#0a0a0d] relative">
        {/* Clean Minimal Workspace Header */}
        <header className="px-4 sm:px-6 py-3 border-b border-[#202026] bg-[#111114] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen((v) => !v)}
              title={sidebarOpen ? (isMn ? 'Түүх нуух' : 'Hide sidebar') : isMn ? 'Түүх харах' : 'Show sidebar'}
              aria-label={isMn ? 'Чатын түүх хаах эсвэл нээх' : 'Toggle chat sidebar'}
              className="hidden lg:flex w-9 h-9 rounded-lg bg-[#16161b] hover:bg-[#1e1e25] border border-[#26262e] items-center justify-center text-[#94a3b8] hover:text-white transition-colors cursor-pointer shrink-0"
            >
              {sidebarOpen ? (
                <PanelLeftClose className="w-4 h-4" />
              ) : (
                <PanelLeft className="w-4 h-4" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setMobileHistoryOpen(true)}
              aria-label={isMn ? 'Чатын түүх нээх' : 'Open chat history'}
              className="lg:hidden w-9 h-9 rounded-lg bg-[#16161b] border border-[#26262e] flex items-center justify-center text-[#94a3b8] hover:text-white cursor-pointer shrink-0"
            >
              <PanelLeft className="w-4 h-4" />
            </button>

            <ChatLockAvatar size="sm" />

            <div className="min-w-0">
              <div className="text-sm font-display font-bold text-white">ChatLock</div>
              <p className="text-[12px] text-[#94a3b8] truncate tabular-nums">
                {currentUser
                  ? `${currentUser.username} · ${currentUser.elo} ELO · K/D ${getKdRatio(currentUser.kills, currentUser.deaths)} · ${getWinRate(currentUser.wins, currentUser.matchesPlayed)}% WR`
                  : isMn
                  ? `Нээлттэй лобби ${openLobbiesCount} · Идэвхтэй тэмцээн ${openTournamentsCount}`
                  : `${openLobbiesCount} open lobbies · ${openTournamentsCount} live tournaments`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="segmented-shell hidden md:flex items-center gap-1">
              {modes.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setChatLockMode(m.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    chatLockMode === m.id
                      ? 'bg-[#ff5500] text-white'
                      : 'text-[#94a3b8] hover:text-white'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {chatLockMessages.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={handleExportMarkdown}
                  title={isMn ? 'Markdown файлаар татах' : 'Download as Markdown'}
                  className="h-9 px-2.5 rounded-lg bg-[#16161b] hover:bg-[#1f1f26] border border-[#2a2a32] text-xs font-semibold text-[#cbd5e1] hover:text-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span className="hidden xl:inline">.md</span>
                </button>

                <button
                  type="button"
                  onClick={createNewChatLockThread}
                  className="h-9 px-3 rounded-lg bg-[#16161b] hover:bg-[#1f1f26] border border-[#2a2a32] text-xs font-semibold text-[#e2e8f0] hover:text-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{isMn ? 'Шинэ чат' : 'New Chat'}</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setActivePage('play')}
              className="h-9 px-3.5 rounded-lg bg-[#19191f] hover:bg-[#ff5500] border border-[#2c2c35] hover:border-[#ff5500] text-xs font-bold text-[#f8fafc] hover:text-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            >
              <Swords className="w-3.5 h-3.5" />
              <span>{isMn ? 'Тоглох' : 'Play'}</span>
            </button>
          </div>
        </header>

        {/* Mobile Mode Bar */}
        <div className="md:hidden px-4 py-2 border-b border-[#1d1d23] bg-[#0e0e12] flex items-center gap-1 overflow-x-auto shrink-0">
          {modes.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setChatLockMode(m.id)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                chatLockMode === m.id
                  ? 'bg-[#ff5500] text-white'
                  : 'text-[#94a3b8] hover:text-white bg-[#15151a]'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {/* Scrollable Message Viewport */}
        <div
          ref={scrollContainerRef}
          onScroll={handleScroll}
          className="flex-1 overflow-y-auto px-4 sm:px-8 py-6 space-y-6"
        >
          {(chatLockError || uploadError) && (
            <div className="max-w-3xl mx-auto space-y-2">
              {uploadError && (
                <ErrorBanner message={uploadError} onDismiss={() => setUploadError(null)} />
              )}
              {chatLockError && (
                <ErrorBanner message={chatLockError} onDismiss={dismissChatLockError} />
              )}
            </div>
          )}

          {chatLockMessages.length === 0 ? (
            <div className="max-w-2xl mx-auto py-4 sm:py-8 space-y-7">
              <div className="flex flex-col items-center text-center space-y-3.5">
                <ChatLockAvatar size="lg" />
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight text-balance">
                  {currentUser
                    ? isMn
                      ? `Сайн уу, ${currentUser.username}. Юу төлөвлөх вэ?`
                      : `Hey ${currentUser.username}, what’s the game plan?`
                    : isMn
                    ? 'ChatLock-оос юу ч асуугаарай'
                    : 'Ask ChatLock Anything'}
                </h1>
                <p className="text-sm text-[#94a3b8] max-w-lg leading-relaxed">
                  {isMn
                    ? 'Зураг, скриншот, PDF болон текст файл оруулаад шинжлүүлэх эсвэл мапын тактик, veto, ELO ахиулах талаар шууд ярилцаарай.'
                    : 'Drop screenshots, PDFs, or code/data files for analysis, or chat naturally about Standoff 2 tactics, map vetoes, and ELO climbing.'}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {starterPrompts.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.title}
                      type="button"
                      onClick={() =>
                        void sendChatLockMessage(item.prompt, {
                          matchId: activeMatch?.id,
                          mode: chatLockMode,
                        })
                      }
                      className="p-4 rounded-xl bg-[#121216] hover:bg-[#17171d] border border-[#24242b] hover:border-[#ff5500]/55 text-left transition-colors cursor-pointer group space-y-1.5"
                    >
                      <div className="flex items-center gap-2 text-xs font-bold text-[#ff5500]">
                        <Icon className="w-4 h-4 shrink-0" />
                        <span className="text-[#f8fafc] group-hover:text-white">
                          {item.title}
                        </span>
                      </div>
                      <p className="text-xs text-[#94a3b8] line-clamp-2 leading-relaxed">
                        {item.prompt}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="max-w-3xl mx-auto space-y-6 pb-4">
              {chatLockMessages.map((msg) => {
                const isUser = msg.role === 'user';
                const timeLabel = formatMessageTime(msg.createdAt);

                if (isUser) {
                  const isEditingThis = editingMsgId === msg.id;

                  return (
                    <div key={msg.id} className="group flex items-start justify-end gap-3">
                      <div className="max-w-[85%] sm:max-w-[75%] space-y-1.5 flex flex-col items-end">
                        {isEditingThis ? (
                          <div className="w-full min-w-[260px] sm:min-w-[380px] p-3 rounded-2xl bg-[#16161d] border border-[#ff5500]/60 space-y-2.5">
                            <textarea
                              rows={3}
                              value={editingText}
                              onChange={(e) => setEditingText(e.target.value)}
                              className="w-full bg-[#0d0d11] border border-[#292932] rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-[#ff5500]"
                            />
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setEditingMsgId(null)}
                                className="h-8 px-3 rounded-lg bg-[#202028] text-xs font-semibold text-[#cbd5e1] hover:text-white cursor-pointer"
                              >
                                {isMn ? 'Болих' : 'Cancel'}
                              </button>
                              <button
                                type="button"
                                disabled={!editingText.trim() || chatLockStreaming}
                                onClick={() => {
                                  const nextVal = editingText;
                                  setEditingMsgId(null);
                                  void editAndResendChatLockMessage(msg.id, nextVal);
                                }}
                                className="h-8 px-3.5 rounded-lg bg-[#ff5500] hover:bg-[#ff6a1f] text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                              >
                                {isMn ? 'Хадгалаад илгээх' : 'Save & Send'}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="px-4 py-3 rounded-2xl rounded-tr-sm bg-[#18181f] border border-[#2c2c36] text-[14px] text-[#f8fafc] leading-relaxed whitespace-pre-wrap break-words space-y-2.5">
                              {msg.attachments && msg.attachments.length > 0 && (
                                <div className="flex flex-wrap gap-2">
                                  {msg.attachments.map((att) =>
                                    att.kind === 'image' && att.previewUrl ? (
                                      <button
                                        key={att.id}
                                        type="button"
                                        onClick={() =>
                                          setLightboxImage({
                                            src: att.previewUrl!,
                                            name: att.name,
                                          })
                                        }
                                        className="block rounded-xl overflow-hidden border border-[#2e2e3a] hover:border-[#ff5500]/70 transition-colors cursor-pointer"
                                      >
                                        <img
                                          src={att.previewUrl}
                                          alt={att.name}
                                          className="max-w-[210px] max-h-[160px] object-cover"
                                        />
                                      </button>
                                    ) : (
                                      <div
                                        key={att.id}
                                        className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[#101015] border border-[#2a2a35] text-xs text-[#e2e8f0]"
                                      >
                                        {att.kind === 'pdf' ? (
                                          <FileText className="w-3.5 h-3.5 text-[#ff5500] shrink-0" />
                                        ) : (
                                          <FileCode2 className="w-3.5 h-3.5 text-[#38bdf8] shrink-0" />
                                        )}
                                        <span className="truncate max-w-[160px]">{att.name}</span>
                                        <span className="text-[10px] font-mono-tabular text-[#64748b]">
                                          {formatBytes(att.size)}
                                        </span>
                                      </div>
                                    )
                                  )}
                                </div>
                              )}
                              {msg.text && <div>{msg.text}</div>}
                            </div>

                            {!chatLockStreaming && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingMsgId(msg.id);
                                  setEditingText(msg.text);
                                }}
                                className="opacity-60 lg:opacity-0 lg:group-hover:opacity-100 inline-flex items-center gap-1 text-[11px] text-[#94a3b8] hover:text-white cursor-pointer transition-opacity"
                              >
                                <Pencil className="w-3 h-3" />
                                <span>{isMn ? 'Засах' : 'Edit'}</span>
                              </button>
                            )}
                          </>
                        )}
                      </div>

                      {currentUser ? (
                        <AvatarDisplay
                          src={currentUser.avatarUrl}
                          alt={currentUser.username}
                          size="sm"
                          frameId={currentUser.equippedFrameId}
                        />
                      ) : (
                        <div className="w-8 h-8 rounded-lg bg-[#19191d] border border-[#2d2d34] flex items-center justify-center text-xs font-bold text-[#cbd5e1] shrink-0">
                          {isMn ? 'Та' : 'You'}
                        </div>
                      )}
                    </div>
                  );
                }

                const isLastAssistant = msg.id === lastAssistantId;

                return (
                  <div key={msg.id} className="flex items-start gap-3.5">
                    <div className="mt-0.5 shrink-0">
                      <ChatLockAvatar size="sm" />
                    </div>
                    <div className="flex-1 min-w-0 space-y-2">
                      <div className="flex items-center gap-2 text-xs text-[#94a3b8] tabular-nums">
                        <span className="font-display font-bold text-white">ChatLock</span>
                        {timeLabel && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-tabular text-[11px]">{timeLabel}</span>
                          </>
                        )}
                      </div>

                      <div
                        className={
                          msg.isError
                            ? 'p-3.5 rounded-xl bg-[#1f1114] border border-[#ef4444]/35 text-[#fca5a5]'
                            : ''
                        }
                      >
                        {msg.text ? (
                          <ChatLockFormattedText text={msg.text} />
                        ) : (
                          <div className="flex items-center gap-1.5 py-2">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#ff5500] animate-bounce" />
                            <span
                              className="w-1.5 h-1.5 rounded-full bg-[#ff5500] animate-bounce"
                              style={{ animationDelay: '150ms' }}
                            />
                            <span
                              className="w-1.5 h-1.5 rounded-full bg-[#ff5500] animate-bounce"
                              style={{ animationDelay: '300ms' }}
                            />
                          </div>
                        )}

                        {msg.isStreaming && msg.text && (
                          <span
                            aria-hidden="true"
                            className="inline-block w-2 h-4 ml-1 align-middle bg-[#ff5500] animate-pulse"
                          />
                        )}
                      </div>

                      {!msg.isStreaming && msg.text.trim() && (
                        <div className="space-y-2 pt-0.5">
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => handleCopy(msg.id, msg.text)}
                              className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#94a3b8] hover:text-white cursor-pointer transition-colors"
                            >
                              {copiedId === msg.id ? (
                                <>
                                  <Check className="w-3.5 h-3.5 text-[#60d480]" />
                                  <span className="text-[#60d480]">
                                    {isMn ? 'Хуулсан' : 'Copied'}
                                  </span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3.5 h-3.5" />
                                  <span>{isMn ? 'Хуулах' : 'Copy'}</span>
                                </>
                              )}
                            </button>

                            {isLastAssistant && (
                              <button
                                type="button"
                                disabled={chatLockStreaming}
                                onClick={() => void regenerateLastChatLockReply(activeMatch?.id)}
                                className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#94a3b8] hover:text-[#ff8a4c] cursor-pointer transition-colors disabled:opacity-50"
                              >
                                <RefreshCw className="w-3.5 h-3.5" />
                                <span>{isMn ? 'Дахин хариулах' : 'Regenerate'}</span>
                              </button>
                            )}
                          </div>

                          {isLastAssistant && !msg.isError && (
                            <div className="flex flex-wrap items-center gap-1.5">
                              {quickFollowUps.map((fLabel) => (
                                <button
                                  key={fLabel}
                                  type="button"
                                  disabled={chatLockStreaming}
                                  onClick={() =>
                                    void sendChatLockMessage(fLabel, {
                                      matchId: activeMatch?.id,
                                      mode: chatLockMode,
                                    })
                                  }
                                  className="px-2.5 py-1 rounded-lg bg-[#14141a] hover:bg-[#1b1b24] border border-[#252530] hover:border-[#ff5500]/50 text-[11px] text-[#cbd5e1] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                                >
                                  {fLabel}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        {/* Scroll-to-Bottom Button */}
        {showScrollBottom && chatLockMessages.length > 0 && (
          <button
            type="button"
            onClick={scrollToBottom}
            aria-label={isMn ? 'Доош гүйлгэх' : 'Scroll to bottom'}
            className="absolute bottom-28 right-6 w-9 h-9 rounded-full bg-[#18181f] hover:bg-[#23232c] border border-[#2d2d36] text-[#f8fafc] shadow-lg flex items-center justify-center cursor-pointer transition-colors"
          >
            <ArrowDown className="w-4 h-4" />
          </button>
        )}

        {/* Sticky Composer with Attachments & Voice */}
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="px-4 sm:px-6 pt-2.5 pb-4 border-t border-[#202026] bg-[#0e0e12] shrink-0"
        >
          <div className="max-w-3xl mx-auto space-y-2">
            {pendingAttachments.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 px-1">
                {pendingAttachments.map((att) => (
                  <div
                    key={att.id}
                    className="relative flex items-center gap-2 p-1.5 pr-7 rounded-xl bg-[#15151c] border border-[#2b2b36] text-xs text-[#f8fafc]"
                  >
                    {att.kind === 'image' && att.previewUrl ? (
                      <img
                        src={att.previewUrl}
                        alt={att.name}
                        className="w-9 h-9 rounded-lg object-cover shrink-0"
                      />
                    ) : att.kind === 'pdf' ? (
                      <div className="w-9 h-9 rounded-lg bg-[#ff5500]/15 border border-[#ff5500]/30 flex items-center justify-center shrink-0">
                        <FileText className="w-4 h-4 text-[#ff5500]" />
                      </div>
                    ) : (
                      <div className="w-9 h-9 rounded-lg bg-[#38bdf8]/15 border border-[#38bdf8]/30 flex items-center justify-center shrink-0">
                        <FileCode2 className="w-4 h-4 text-[#38bdf8]" />
                      </div>
                    )}
                    <div className="min-w-0 max-w-[140px]">
                      <div className="truncate font-medium text-[11px]">{att.name}</div>
                      <div className="text-[10px] font-mono-tabular text-[#94a3b8]">
                        {formatBytes(att.size)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setPendingAttachments((prev) => prev.filter((x) => x.id !== att.id))
                      }
                      aria-label={isMn ? 'Файл хасах' : 'Remove attachment'}
                      className="absolute right-1.5 top-1.5 p-1 rounded-md text-[#94a3b8] hover:text-white hover:bg-[#24242e] cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-end gap-2 rounded-2xl bg-[#141419] border border-[#292932] focus-within:border-[#ff5500]/75 px-3 py-2.5 transition-colors">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                title={isMn ? 'Зураг эсвэл файл хавсаргах' : 'Attach image or file'}
                aria-label={isMn ? 'Зураг эсвэл файл хавсаргах' : 'Attach image or file'}
                className="w-9 h-9 rounded-xl bg-[#1b1b22] hover:bg-[#25252f] border border-[#2b2b36] text-[#cbd5e1] hover:text-white flex items-center justify-center cursor-pointer shrink-0 transition-colors"
              >
                <Paperclip className="w-4 h-4" />
              </button>

              {speechSupported && (
                <button
                  type="button"
                  onClick={toggleVoiceInput}
                  title={
                    isListening
                      ? isMn
                        ? 'Дуу бичих зогсоох'
                        : 'Stop voice input'
                      : isMn
                      ? 'Дуугаар бичих'
                      : 'Voice input'
                  }
                  aria-label={isMn ? 'Дуугаар бичих' : 'Voice input'}
                  className={`w-9 h-9 rounded-xl border flex items-center justify-center cursor-pointer shrink-0 transition-colors ${
                    isListening
                      ? 'bg-[#ef4444]/20 border-[#ef4444]/60 text-[#fca5a5]'
                      : 'bg-[#1b1b22] hover:bg-[#25252f] border-[#2b2b36] text-[#cbd5e1] hover:text-white'
                  }`}
                >
                  {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </button>
              )}

              <textarea
                ref={textareaRef}
                rows={1}
                value={input}
                onPaste={handlePaste}
                onChange={(e) => {
                  setInput(e.target.value);
                  e.target.style.height = 'auto';
                  e.target.style.height = `${Math.min(160, e.target.scrollHeight)}px`;
                }}
                onKeyDown={handleKeyDown}
                placeholder={
                  isMn
                    ? 'ChatLock руу бичих, зураг paste хийх, эсвэл файл чирч оруулах...'
                    : 'Message ChatLock, paste screenshots, or drop files...'
                }
                className="flex-1 min-w-0 bg-transparent text-sm text-[#f8fafc] placeholder-[#64748b] resize-none focus:outline-none max-h-40 py-1.5 px-1"
              />

              {chatLockStreaming ? (
                <button
                  type="button"
                  onClick={stopChatLockStream}
                  className="h-9 px-3.5 rounded-xl bg-[#ef4444] hover:bg-[#dc2626] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span>{isMn ? 'Зогсоох' : 'Stop'}</span>
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!input.trim() && pendingAttachments.length === 0}
                  className="h-9 px-4 rounded-xl bg-[#ff5500] hover:bg-[#ff6a1f] disabled:bg-[#222229] disabled:text-[#64748b] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap transition-colors"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{isMn ? 'Илгээх' : 'Send'}</span>
                </button>
              )}
            </div>

            <div className="text-[11px] text-[#64748b] text-center">
              {isMn
                ? 'Зураг (PNG/JPG/WebP), PDF, TXT/CSV/JSON/Код дэмжинэ · Ctrl+V эсвэл чирж оруулна'
                : 'Supports Images (PNG/JPG/WebP), PDF, TXT/CSV/JSON/Code · Paste or Drag & Drop'}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
