'use strict';
const cfg = require('./config');

// 1. Cut the quoted original message and signature from an email reply.
function cleanReply(body) {
  if (!body) return '';
  const lines = String(body).replace(/\r/g, '').split('\n');
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    const t = l.trim();
    if (/^>/.test(t)) break;
    if (/^(on .{5,80} wrote:?|.{0,40}\d{1,2}:\d{2}.{0,80}<[^>]+@[^>]+>:?)\s*$/i.test(t)) break;
    if (/\d{4}.{0,30}\d{1,2}:\d{2}.*<.*@.*/.test(l)) break; // "вт, 22 дек. 2026 г. в 22:27, Name <addr>:"
    if (/^-{2,}\s*(original message|forwarded message|исходное сообщение|пересылаемое сообщение)/i.test(t)) break;
    if (/^_{10,}$/.test(t) || t === '--') break;
    if (/^(sent from my |отправлено с |надіслано з )/i.test(t)) break;
    // Outlook header block: "From: ..." followed by "Sent:/Date:/To:/Subject:"
    if (/^(from|от|від):\s*\S/i.test(t) && lines.slice(i + 1, i + 5).some(n => /^\s*(sent|date|to|subject|отправлено|дата|кому|тема|надіслано):/i.test(n))) break;
    out.push(l);
  }
  return out.join('\n').trim();
}

const norm = text => String(text || '').toLowerCase().replace(/[’`]/g, "'").trim();

// Hard opt-out rule: only unmistakable requests. Everything else goes to the model.
function isOptOut(text) {
  const t = norm(text);
  if (!t) return false;
  const first = t.split('\n')[0].replace(/[^\p{L}\p{N}' -]/gu, ' ')
    .replace(/(^| )(please|pls|plz|thanks|thank you|hi|hello|hey|пожалуйста|спасибо|будь ласка|дякую)(?= |$)/g, ' ')
    .replace(/\s+/g, ' ').trim();
  if (cfg.optOutShort.test(first)) return true;
  return cfg.optOutPhrases.some(re => re.test(t));
}

// Auto-replies (out of office, bounces) must never trigger an action.
function isAutoReply(text) {
  const t = norm(text);
  if (cfg.autoReplyStrong.test(t)) return true;
  return cfg.autoReplyAway.test(t) && cfg.autoReplyReturn.test(t) && !cfg.autoReplyHuman.test(t);
}

// 2. Idempotency: same contact + same text inside the window is processed once.
function isDuplicate(store, contactId, text, now) {
  const k = contactId + '|' + text.toLowerCase().replace(/\s+/g, ' ').trim();
  const last = store[k];
  store[k] = now;
  return last !== undefined && now - last < cfg.dedupeWindowMs;
}

// 3. Guard for any AI-written draft; the draft is never sent automatically.
function draftGuard(text) {
  const t = String(text || '').trim();
  const reasons = [];
  if (!t) reasons.push('empty');
  if (t.length > 600) reasons.push('too_long');
  if (/[$€£]\s?\d|\d+\s?(usd|eur|dollars?)|\d+\s?%|discount|free of charge|guarantee/i.test(t)) reasons.push('price_or_promise');
  const urls = t.match(/https?:\/\/\S+/g) || [];
  if (urls.some(u => !u.startsWith(cfg.bookingLink))) reasons.push('foreign_link');
  if (cfg.medicalWords.test(t)) reasons.push('medical_advice');
  return { ok: reasons.length === 0, reasons };
}

function validLaterDate(iso, now) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || '')) return false;
  const d = Date.parse(iso + 'T00:00:00Z');
  if (Number.isNaN(d)) return false;
  const days = (d - now) / 86400000;
  return days >= 0 && days <= cfg.followUp.maxDaysAhead;
}

// 4. Decision: AI only reports signals, code chooses the action.
// signals: {intent, later_date, manipulation_attempt, spam, summary, draft}
function route({ contactId, firstName, body }, signals, ctx = {}) {
  const now = ctx.now ?? Date.now();
  const text = cleanReply(body);
  const base = { text, tags: [], actions: [], send: null, task: null, dnd: false, followUpDate: null, stage: null };
  if (ctx.store && isDuplicate(ctx.store, contactId, text, now)) return { ...base, decision: 'duplicate_ignored' };

  // Code checks first: an explicit opt-out never depends on the model.
  if (isOptOut(text)) {
    return { ...base, decision: 'unsubscribe', dnd: true, tags: ['f07_unsubscribed'], stage: 'Unsubscribed', reason: 'explicit_opt_out' };
  }
  if (isAutoReply(text)) return { ...base, decision: 'auto_reply_ignored' };
  const s = signals || {};
  if (s.manipulation_attempt || s.spam) {
    return { ...base, decision: 'review', stage: 'Replied', tags: ['f07_review'], task: 'Review reply: suspicious or spam. No email sent.', reason: s.manipulation_attempt ? 'manipulation' : 'spam' };
  }
  if (cfg.medicalWords.test(text) || s.intent === 'medical') {
    return { ...base, decision: 'human_medical', stage: 'Replied', tags: ['f07_review'], task: 'Medical question: answer personally. AI does not reply.', reason: 'medical' };
  }
  switch (s.intent) {
    case 'unsubscribe':
      return { ...base, decision: 'unsubscribe', dnd: true, tags: ['f07_unsubscribed'], stage: 'Unsubscribed', reason: 'model' };
    case 'book':
      return { ...base, decision: 'send_booking_link', tags: ['f07_book_sent'], send: cfg.bookTemplate(firstName, cfg.bookingLink), stage: 'Booking link sent' };
    case 'later':
      if (validLaterDate(s.later_date, now)) return { ...base, decision: 'pause_until_date', tags: ['f07_later'], followUpDate: s.later_date, stage: 'Replied' };
      return { ...base, decision: 'human_bad_date', stage: 'Replied', tags: ['f07_review'], task: 'Contact asked to be contacted later but the date is missing or out of range.', reason: 'bad_date' };
    case 'question': {
      const g = draftGuard(s.draft);
      if (g.ok) return { ...base, decision: 'draft_for_approval', stage: 'Replied', tags: ['f07_need_approval'], task: 'Approve draft reply (add tag f07_approve to send).', draft: s.draft };
      return { ...base, decision: 'human_question', stage: 'Replied', tags: ['f07_review'], task: 'Question: write a reply (AI draft rejected: ' + g.reasons.join(',') + ').', reason: g.reasons.join(',') };
    }
    default:
      return { ...base, decision: 'review', stage: 'Replied', tags: ['f07_review'], task: 'Unclear reply: check manually.', reason: 'unknown_intent' };
  }
}

// 5. Funnel stage: move forward only; opt-out wins; never leave Unsubscribed.
function nextStage(current, wanted) {
  if (!wanted || current === wanted || current === 'Unsubscribed') return null;
  if (wanted === 'Unsubscribed') return wanted;
  if (current === 'Booked' || current === 'No-show') return null;
  if (current === 'Booking link sent' && wanted === 'Replied') return null;
  return wanted;
}

module.exports = { nextStage, isOptOut, isAutoReply, cleanReply, isDuplicate, draftGuard, validLaterDate, route };
