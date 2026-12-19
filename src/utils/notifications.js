import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase/firebase.js';

/**
 * Plays a gentle notification chime using Web Audio API (no external MP3 file needed).
 */
export function playNotiSound() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1174, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.26);
  } catch {
    // Ignore autoplay restriction
  }
}

/**
 * Plays a crisp scanner beep when a barcode is scanned.
 */
export function playScanBeep() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1400, ctx.currentTime);
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.09);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.1);
  } catch {
    // Ignore
  }
}

/**
 * Requests system notification permission where supported.
 */
export async function requestSystemNotiPermission() {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission === 'denied') return 'denied';
  try {
    return await Notification.requestPermission();
  } catch {
    return 'denied';
  }
}

/**
 * Triggers a device/browser notification popup if granted.
 */
export function showSystemNotification(title, body) {
  playNotiSound();
  if (typeof navigator !== 'undefined' && navigator.vibrate) {
    try { navigator.vibrate([120, 60, 120]); } catch {}
  }
  if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
    try {
      new Notification(title, { body, icon: './icon.svg' });
    } catch {
      // Fallback to in-app toast
    }
  }
}

/**
 * Writes a real-time notification into shops/{shopId}/notifications.
 * targetRole: 'all' | 'owner' | 'operator' | 'cashier' | 'managers'
 * targetUid: specific user UID (optional — overrides role targeting)
 */
export async function sendShopNotification({
  shopId,
  title,
  message,
  type = 'info', // 'payroll' | 'leave' | 'attendance' | 'daily_report' | 'stock' | 'bonus' | 'info'
  targetRole = 'all',
  targetUid = null,
  createdByName = '',
}) {
  if (!shopId || !title) return;
  try {
    await addDoc(collection(db, 'shops', shopId, 'notifications'), {
      title,
      message,
      type,
      targetRole,
      targetUid,
      createdByName,
      readBy: [],
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Failed to send notification:', err?.message);
  }
}
