export function cleanEnv(raw: string | undefined): string {
  const val = (raw ?? '').trim();
  if (!val || /^MY_|^YOUR_|^REPLACE_/i.test(val)) return '';
  return val;
}

export function validateStandoff2Uid(raw: unknown):
  | { ok: true; value: string }
  | { ok: false; error: string } {
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Standoff 2 UID must be a numeric string.' };
  }
  const clean = raw.trim();
  if (!/^\d{5,15}$/.test(clean)) {
    return {
      ok: false,
      error: 'Invalid Standoff 2 UID format. Enter 5 to 15 digits (numbers only).',
    };
  }
  return { ok: true, value: clean };
}

export function finiteNumberOrUndefined(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

export function nonEmptyStringOrUndefined(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const clean = value.trim();
  return clean.length > 0 ? clean : undefined;
}

export function safeHttpsAvatarOrNull(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (/^https:\/\/[^\s"'<>]{4,500}$/i.test(trimmed)) {
    return trimmed;
  }
  return null;
}
