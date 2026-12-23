// Single place for everything that changes per client (name, links, delays, texts).
module.exports = {
  business: { name: 'Demo Clinic', sender: 'Demo Clinic Team' }, // fictional demo business
  bookingLink: 'https://example.com/book-demo-clinic',            // placeholder, replaced at setup
  followUp: { maxDaysAhead: 90 },                                  // "later" dates beyond this go to a human
  dedupeWindowMs: 10 * 60 * 1000,
  bookTemplate: (name, link) =>
    `Hi ${name || 'there'}, thanks for your reply! You can pick a time that suits you here: ${link}`,
  intents: ['book', 'later', 'question', 'unsubscribe', 'medical', 'review'],
  // Opt-out: a short reply that is only a command, or an unambiguous phrase.
  optOutShort: /^(stop|stop it|unsubscribe|opt[- ]?out|remove me|стоп|отписаться|отпишите|отпишите меня|відписатися|відпишіть|відпишіть мене)$/,
  optOutPhrases: [
    /\bunsubscribe me\b/, /\bplease unsubscribe\b/, /\bi (want|would like|wish) to (unsubscribe|opt[- ]?out)\b/,
    /\bremove me from\b/, /\btake me off\b/, /\bopt me out\b/,
    /(?<!don't |do not |never |not )\bstop (e-?mailing|contacting|messaging|texting)\b/,
    /(?<!don't |do not |never |not )\bstop (sending|writing)( to)? (me|us|these|those|emails?)\b/,
    /\b(do not|don't) (e-?mail|contact|message|text|write to|write) me\b(?! (before|after|on|at|in|during|until|till))/,
    /не (пишите|пиши|присылайте|шлите|беспокойте)( мне| меня)? больше|(^|[.!\n] *)не (пишите|присылайте|шлите|беспокойте)(?!( мне| меня)? *(до|пока))( мне| меня)?/,
    /не (пишіть|пиши|надсилайте|турбуйте)( мені| мене)? більше|(^|[.!\n] *)не (пишіть|надсилайте|турбуйте)(?!( мені| мене)? *(до|поки))( мені| мене)?/,
    /(отпишите меня|відпишіть мене)/,
  ],
  autoReplyStrong: /automatic reply|auto(matic)?[- ]?reply|auto[- ]?response|autoresponder|undeliverable|delivery (has )?failed|mail delivery (subsystem|failed)|автоответ|автоматический ответ|автовідповідь|автоматична відповідь/,
  autoReplyAway: /out of (the )?office|(i am|i'm) (currently )?(away|on (annual )?leave|on vacation|on holiday)|я в отпуске|я у відпустці/,
  autoReplyReturn: /will (be back|return|reply|respond)|limited access to (my )?e-?mail|вернусь|повернусь/,
  autoReplyHuman: /\?|call me|\bbook|appointment/,
  medicalWords: /\b(pain|symptom|diagnos|medication|dose|dosage|prescri|pregnan|allerg|side effect|treatment for)\b|болит|боль|боляче|болить|біль|симптом|лекарств|таблетк|дозу|дозиров|беремен|вагітн|аллерг|алерг|ліки/i,
};
