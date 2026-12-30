// The callsigns and sign-offs around what someone actually says: "W4XAB de K7XDE" in front, "W4XAB de K7XDE k" or "sk" behind.
import { TOKEN, alike, baseCall } from './calls.js';

const GAP = '[\\s,.:;]', END = '(?![A-Z0-9/])', CALLS = `${TOKEN}(?:${GAP}+${TOKEN})*${END}`;
const HEAD = new RegExp(`^\\W*(?:${CALLS}${GAP}+)?DE\\s+(${TOKEN})${END}${GAP}*`, 'i'), AGAIN = new RegExp(`^(${TOKEN})${END}${GAP}*`, 'i');
const FSQ = new RegExp(`^\\s*[A-Z0-9/]{3,20}:[0-9a-f]{2}\\s*(?:(?:allcall|${TOKEN})${END}${GAP}*)?`, 'i');
const TAIL = new RegExp(`(?:^|\\s+)(?:(?:${CALLS}${GAP}+)?DE\\s+${CALLS}(?:${GAP}+(?:pse\\s+)?(?:kn?|btu|sk|bk|ar|cl))?|(?:pse\\s+)?(?:kn?|btu|sk|bk|ar|cl))\\W*$`, 'i');
const ARRIVING = new RegExp(`^\\W*(?:${TOKEN}${GAP}+)+(?:D|DE|DE\\s+[A-Z0-9/]*)$`, 'i');

/**
 * [from, to]: where the message itself is in the text. Both are 0 if there is nothing but callsigns. A CQ is all message. `live` text
 * is still coming in, so its callsigns may not be complete.
 */
export function framed(text, live = false) {
  if (/^\W*(CQ|QRZ|TEST)(?![A-Z0-9])|:[0-9a-f]{2}\s*cqcqcq/i.test(text)) return [0, text.length];
  let from = 0; const fsq = text.match(FSQ), head = fsq ? null : text.match(HEAD);
  if (fsq) from = fsq[0].length;
  else if (head) { from = head[0].length; const call = baseCall(head[1]); for (let m; (m = text.slice(from).match(AGAIN)) && (baseCall(m[1]) === call || alike(baseCall(m[1]), call));) from += m[0].length; }
  else if (live && ARRIVING.test(text)) return [0, 0];
  const rest = text.slice(from), tail = rest.match(TAIL), to = from + (tail ? tail.index : rest.trimEnd().length);
  return /[^\s,.:;]/.test(text.slice(from, to)) ? [from, to] : [0, 0];
}
/** Only the message, or the whole text if there is nothing else in it. */
export function said(text) { const [from, to] = framed(text); return to ? text.slice(from, to) : text; }
