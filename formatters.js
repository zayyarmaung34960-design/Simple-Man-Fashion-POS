/**
 * Strict integer conversion for MMK currency precision (no floating point drift).
 */
export function toInt(val) {
  const num = Number(String(val ?? 0).replace(/,/g, '').trim());
  if (!Number.isFinite(num)) return 0;
  return Math.round(num);
}

export function formatMMK(amount) {
  const safe = toInt(amount);
  return `${safe.toLocaleString('en-US')} Ks`;
}

export function formatNumber(num) {
  return toInt(num).toLocaleString('en-US');
}

export function getTodayStr(dateObj = new Date()) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getMonthStr(dateObj = new Date()) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function formatDateTime(ts) {
  if (!ts) return '-';
  const d = ts?.toDate ? ts.toDate() : new Date(ts);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDateShort(ts) {
  if (!ts) return '-';
  const d = ts?.toDate ? ts.toDate() : new Date(ts);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function generateInvoiceNo(shopCode = 'MF') {
  const now = new Date();
  const ymd = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
  const rnd = Math.floor(1000 + Math.random() * 9000);
  const code = String(shopCode || 'MF').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
  return `${code}-${ymd}-${rnd}`;
}

export function generateIdempotencyKey(prefix = 'TX') {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

export function generateBarcode(prefix = '885') {
  const rnd = String(Math.floor(100000000 + Math.random() * 900000000));
  return `${prefix}${rnd}`;
}

/**
 * Hashes a 4-6 digit Security PIN for protected Stock Edits.
 */
export async function hashPin(pin) {
  const str = `SMF_PIN_V1::${String(pin || '').trim()}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const data = new TextEncoder().encode(str);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  // Fallback deterministic hash for non-HTTPS local preview
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fb_${(h >>> 0).toString(16)}`;
}
