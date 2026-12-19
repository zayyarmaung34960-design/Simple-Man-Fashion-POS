import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase/firebase.js';

/**
 * Append-only audit logger for critical shop actions.
 */
export async function logAuditEvent({
  shopId,
  userProfile,
  action,
  targetCollection,
  targetId = '',
  summary = '',
  before = null,
  after = null,
}) {
  if (!shopId || !userProfile) return;
  try {
    await addDoc(collection(db, 'shops', shopId, 'audit_logs'), {
      actorUid: userProfile.uid || '',
      actorName: userProfile.displayName || userProfile.loginId || 'Unknown',
      actorRole: userProfile.role || '',
      action,
      targetCollection,
      targetId: String(targetId || ''),
      summary,
      before: before ? JSON.parse(JSON.stringify(before)) : null,
      after: after ? JSON.parse(JSON.stringify(after)) : null,
      timestamp: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Audit log write skipped:', err?.message);
  }
}
