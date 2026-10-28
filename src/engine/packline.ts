/**
 * pkt-line codec for git's wire protocol. Each line is a 4-hex-digit length
 * prefix (including itself) followed by payload; "0000" is the flush packet
 * that ends a section. Kept byte-level because payloads can be binary.
 */

/** Encodes one pkt-line. Empty payload encodes as the flush packet. */
export function encodePkt(payload: string | Uint8Array): Uint8Array {
  const bytes = typeof payload === 'string' ? new TextEncoder().encode(payload) : payload;
  const len = bytes.length + 4;
  const head = len.toString(16).padStart(4, '0');
  const out = new Uint8Array(len);
  for (let i = 0; i < 4; i++) out[i] = head.charCodeAt(i);
  out.set(bytes, 4);
  return out;
}

export const FLUSH_PKT = new Uint8Array([0x30, 0x30, 0x30, 0x30]); // "0000"

export interface Pkt {
  flush: boolean;
  data: Uint8Array;
}

/**
 * Decodes a complete pkt-line stream. Throws on malformed lengths rather
 * than guessing: a truncated stream means the client misbehaved and the
 * request should fail loudly.
 */
export function decodePktStream(body: Uint8Array): Pkt[] {
  const pkts: Pkt[] = [];
  let pos = 0;
  const decoder = new TextDecoder();
  while (pos < body.length) {
    if (body.length - pos < 4) throw new Error('truncated pkt-line');
    const len = parseInt(decoder.decode(body.subarray(pos, pos + 4)), 16);
    if (Number.isNaN(len)) throw new Error(`bad pkt length at ${pos}`);
    if (len === 0) { pkts.push({ flush: true, data: new Uint8Array(0) }); pos += 4; continue; }
    if (len < 4 || pos + len > body.length) throw new Error(`bad pkt length ${len} at ${pos}`);
    pkts.push({ flush: false, data: body.subarray(pos + 4, pos + len) });
    pos += len;
  }
  return pkts;
}

/**
 * Decodes pkt-lines up to and including the first flush packet and reports
 * where the following bytes start. Receive-pack needs exactly this: the
 * update commands end at a flush, and everything after it is the packfile,
 * which is binary and must never see the pkt parser.
 */
export function decodeCommandSection(body: Uint8Array): { pkts: Pkt[]; restOffset: number } {
  const pkts: Pkt[] = [];
  let pos = 0;
  const decoder = new TextDecoder();
  while (pos < body.length) {
    if (body.length - pos < 4) throw new Error('truncated pkt-line');
    const len = parseInt(decoder.decode(body.subarray(pos, pos + 4)), 16);
    if (Number.isNaN(len)) throw new Error(`bad pkt length at ${pos}`);
    if (len === 0) return { pkts, restOffset: pos + 4 };
    if (len < 4 || pos + len > body.length) throw new Error(`bad pkt length ${len} at ${pos}`);
    pkts.push({ flush: false, data: body.subarray(pos + 4, pos + len) });
    pos += len;
  }
  throw new Error('command section not terminated by flush');
}

/** Splits a pkt payload into its text part and the NUL-suffixed capability block (first line only). */
export function splitCapabilities(line: Uint8Array): { text: string; caps: string } {
  const decoder = new TextDecoder();
  const nul = line.indexOf(0);
  if (nul < 0) return { text: decoder.decode(line), caps: '' };
  return { text: decoder.decode(line.subarray(0, nul)), caps: decoder.decode(line.subarray(nul + 1)) };
}
