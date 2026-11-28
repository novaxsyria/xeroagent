import { W22_MAX_OFFSET, type W22Audit } from './w22Types';

const key = 'amberframe.xero.w22.v1';
export type W22Feedback = {
  audit: W22Audit;
  accepted: boolean;
  savedAt: string;
};
export type W22Session = { offset: number; feedback: W22Feedback[] };

export function loadW22Session(): W22Session {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (saved && typeof saved.offset === 'number' &&
        Number.isFinite(saved.offset) && Math.abs(saved.offset) <= W22_MAX_OFFSET &&
        Array.isArray(saved.feedback)) {
      return saved;
    }
  } catch {
    // Missing or corrupt storage starts a fresh local session.
  }
  return { offset: 0, feedback: [] };
}

export function saveW22Feedback(audit: W22Audit, accepted: boolean): W22Session {
  const current = loadW22Session();
  if (accepted && audit.scenario === 'episode' && current.offset !== audit.beforeOffset) {
    throw new Error('تغيّرت المعاينة بعد الفحص. افحص W22 مرة ثانية.');
  }
  const offset = accepted && audit.scenario === 'episode' ? audit.afterOffset ?? current.offset : current.offset;
  const next = {
    offset,
    feedback: [...current.feedback, { audit, accepted, savedAt: new Date().toISOString() }],
  };
  localStorage.setItem(key, JSON.stringify(next));
  return next;
}

export function resetW22Preview(): W22Session {
  const next = { ...loadW22Session(), offset: 0 };
  localStorage.setItem(key, JSON.stringify(next));
  return next;
}
