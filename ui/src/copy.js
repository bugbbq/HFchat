// How well text was received. Each character has a mark from the decoder: '?' if it may be wrong, '.' if not.

/** Received text without line-end variants and codes that stand for no letter, and its marks, still in step. */
export function clean(text, marks = '') {
  if (marks.length !== text.length) marks = '.'.repeat(text.length);
  let t = '', d = '';
  for (let i = 0; i < text.length; i++) {
    let c = text[i]; if (c === '\r') { if (text[i + 1] === '\n') continue; c = '\n'; }
    if (/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\ufffd]/.test(c)) continue;
    t += c; d += marks[i];
  }
  return [t, d];
}
/** Part of a message, without the spaces around it. */
export function cut({ text, doubt }, at = 0, end = text.length) {
  while (at < end && !text[at].trim()) at++; while (end > at && !text[end - 1].trim()) end--;
  return { text: text.slice(at, end), doubt: doubt?.length === text.length ? doubt.slice(at, end) : null };
}
/** The text in runs of sure and doubtful characters. A space between two doubtful ones belongs to them. */
export function runs(text, doubt) {
  if (doubt?.length !== text.length || !doubt.includes('?')) return [{ text, unsure: false }];
  const out = [];
  for (let i = 0; i < text.length; i++) {
    const space = !text[i].trim(), unsure = space ? doubt[i - 1] === '?' && doubt[i + 1] === '?' && text[i] === ' ' : doubt[i] === '?', last = out.at(-1);
    if (last && last.unsure === unsure) last.text += text[i]; else out.push({ text: text[i], unsure });
  }
  return out;
}
const RECENT = 200, ENOUGH = 60;                               // letters
/** What part of the last letters from a station is doubtful, 0 to 1; null if there is too little to say. */
export function doubtful(messages, enough = ENOUGH) {
  let marks = ''; for (const m of messages) if (!m.me) for (let i = 0; i < m.text.length; i++) if (m.text[i].trim()) marks += m.doubt?.length === m.text.length ? m.doubt[i] : '.';   // saved without marks: nothing in it was doubtful
  marks = marks.slice(-RECENT); return marks.length < enough ? null : (marks.split('?').length - 1) / marks.length;
}
/** Is this only noise the decoder made letters of: a bit or two, or a short piece that is nearly all doubtful? */
export function noise({ text, doubt }) {
  const at = [...text].flatMap((c, i) => (c.trim() ? [i] : [])); if (at.filter(i => /[a-z0-9]/i.test(text[i])).length < 2) return true;
  return doubt?.length === text.length && at.length <= 24 && at.filter(i => doubt[i] === '?').length >= at.length * .7;
}
/** Without the noise that was read after the sign that a message is over: "de W4XAB kP_<v/8" ends at the k. */
export function trimEnd({ text, doubt }) {
  if (doubt?.length !== text.length) return { text, doubt };
  let end = text.length; while (end && (doubt[end - 1] === '?' || !text[end - 1].trim())) end--;
  const tail = text.slice(end).replace(/\s/g, '');
  return tail.length >= 3 && /(^|\s)(k|kn|btu|sk|bk)$/i.test(text.slice(0, end)) ? { text: text.slice(0, end), doubt: doubt.slice(0, end) } : { text, doubt };
}
