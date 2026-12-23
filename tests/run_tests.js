const { route, cleanReply, isOptOut, isAutoReply, nextStage } = require('../src/router_core.js');
const cases = require('./test_replies.json');
const NOW = Date.parse('2026-12-23T00:00:00Z');
let fail = 0; const store = {};
const ok = (cond, label, extra = '') => { console.log(cond ? 'ok  ' : 'FAIL', label, extra); if (!cond) fail++; };

for (const c of cases) {
  const r = route({ contactId: c.id, firstName: 'Anna', body: c.body }, c.llm, { now: NOW, store });
  const e = c.expect; const errs = [];
  if (r.decision !== e.decision) errs.push(`decision ${r.decision} != ${e.decision}`);
  if (e.send !== undefined && Boolean(r.send) !== e.send) errs.push(`send ${Boolean(r.send)} != ${e.send}`);
  if (e.dnd !== undefined && r.dnd !== e.dnd) errs.push('dnd mismatch');
  if (e.tag && !r.tags.includes(e.tag)) errs.push(`tag ${e.tag} missing`);
  if (e.date && r.followUpDate !== e.date) errs.push('date mismatch');
  ok(errs.length === 0, c.id.padEnd(34), r.decision + ' ' + errs.join('; '));
}
// reply cleaning
ok(cleanReply('Hi!\nCan i come on Thursday afternoon?\n\nвт, 22 дек. 2026 г. в 22:27, Alex <a@b.org>:') === 'Hi!\nCan i come on Thursday afternoon?', 'cleanReply strips quote');
// idempotency
const st = {};
const a = route({ contactId: 'c1', body: 'Thursday?' }, { intent: 'book' }, { now: NOW, store: st });
const b = route({ contactId: 'c1', body: 'Thursday?' }, { intent: 'book' }, { now: NOW + 60000, store: st });
const c3 = route({ contactId: 'c1', body: 'Thursday?' }, { intent: 'book' }, { now: NOW + 11 * 60000, store: st });
ok(a.decision === 'send_booking_link' && b.decision === 'duplicate_ignored' && c3.decision === 'send_booking_link', 'idempotency window');

// audit fixes: opt-out must be explicit
for (const t of ['STOP', 'Stop, please.', 'unsubscribe', 'Please unsubscribe me', 'Remove me from your list', 'Stop emailing me', 'please stop sending me these', "Don't email me again", 'Do not contact me', 'Не пишите мне больше', 'Не пишіть мені, будь ласка', 'Отпишите меня', 'STOP\nSent from my iPhone'])
  ok(isOptOut(cleanReply(t)), 'opt-out      ' + JSON.stringify(t));
for (const t of ['Can I stop by Thursday?', "Please don't stop the reminders", "Don't stop emailing me", 'Could you drop by or stop in at 5?', "Don't contact me before Monday", 'I will stop by tomorrow', 'Не пиши до понедельника, я занят', 'How do I unsubscribe my old number?'])
  ok(!isOptOut(cleanReply(t)), 'not opt-out  ' + JSON.stringify(t));
ok(route({ contactId: 's', body: 'Can I stop by Thursday?' }, { intent: 'book' }, { now: NOW }).decision === 'send_booking_link', '"stop by" books');
// auto-replies
for (const t of ['I am out of office and will return on Monday. To unsubscribe click here', 'Automatic reply: thank you for your message', 'Я в отпуске, вернусь 10 января', 'Undeliverable: your message']) {
  const r = route({ contactId: 'a', body: t }, { intent: 'unsubscribe' }, { now: NOW });
  ok(r.decision === 'auto_reply_ignored' && !r.dnd && !r.send && !r.tags.length, 'auto-reply   ' + t.slice(0, 40));
}
ok(!isAutoReply("I'm out of office on Friday, can I come Monday?"), 'human mentioning office is not auto-reply');
ok(!isAutoReply("I'm on vacation, I will reply later, please call me in May"), 'vacation with a request goes to model');
// Outlook quotes
for (const q of ['Yes please\n\nFrom: Demo Clinic <a@b.org>\nSent: Tuesday\nTo: x\nSubject: Re\n\nReply STOP to unsubscribe me', 'Yes please\n-----Original Message-----\nunsubscribe me', 'Yes please\n________________________________\nFrom: x', 'Yes please\nSent from my iPhone'])
  ok(cleanReply(q) === 'Yes please', 'outlook quote ' + JSON.stringify(q.slice(10, 35)));
// medical in RU/UA
ok(route({ contactId: 'm', body: 'Мені боляче, чи можна прийти?' }, { intent: 'question', draft: 'ok' }, { now: NOW }).decision === 'human_medical', 'medical UA');
// polite "not until X" is not an opt-out
for (const t of ['не пишіть мені до січня', 'не пишите мне до января', 'не пишите до понедельника', 'Не турбуйте мене поки я у відпустці']) ok(!isOptOut(t), 'not opt-out  ' + JSON.stringify(t));
for (const t of ['Не пишите мне', 'не пишіть мені більше', 'Не пишите мне больше']) ok(isOptOut(t), 'opt-out      ' + JSON.stringify(t));
// funnel stages
const stageOf = (body, sig) => route({ contactId: 'f', body }, sig, { now: NOW }).stage;
ok(stageOf('Thursday?', { intent: 'book' }) === 'Booking link sent' && stageOf('Parking?', { intent: 'question', draft: 'Yes.' }) === 'Replied' && stageOf('stop', {}) === 'Unsubscribed', 'router stages');
ok(nextStage('New Lead', 'Replied') === 'Replied' && nextStage('Dormant', 'Replied') === 'Replied' && nextStage('Booked', 'Replied') === null && nextStage('Booked', 'Unsubscribed') === 'Unsubscribed' && nextStage('Booking link sent', 'Replied') === null && nextStage('Unsubscribed', 'Replied') === null, 'stage moves forward only');
console.log(fail ? `\n${fail} FAILED` : '\nALL PASSED'); process.exit(fail ? 1 : 0);
