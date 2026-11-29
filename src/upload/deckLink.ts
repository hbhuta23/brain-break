/**
 * "Send a friend a link to try the same deck" (proposal, section 3.1).
 * The deck JSON is gzipped into the URL's #fragment, which browsers never
 * send to a server, so a shared deck still never leaves the two browsers.
 */
import { parseDeck, type Deck } from '../content/schema';

const SITE = 'https://brain-break-game.vercel.app';

function toB64Url(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromB64Url(s: string): Uint8Array<ArrayBuffer> {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function pipe(bytes: Uint8Array<ArrayBuffer>, stream: CompressionStream | DecompressionStream): Promise<Uint8Array<ArrayBuffer>> {
  const res = new Response(new Blob([bytes]).stream().pipeThrough(stream));
  return new Uint8Array(await res.arrayBuffer());
}

/** The whole deck, flags included: they're part of what the sender reviewed. */
export async function encodeDeck(raw: unknown): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(raw));
  return toB64Url(await pipe(json, new CompressionStream('gzip')));
}

export async function decodeDeck(code: string): Promise<{ raw: Record<string, unknown>; deck: Deck } | { error: string }> {
  try {
    const json = new TextDecoder().decode(await pipe(fromB64Url(code), new DecompressionStream('gzip')));
    const raw = JSON.parse(json);
    const r = parseDeck(raw);
    if ('errors' in r) return { error: `That deck has problems:\n${r.errors.slice(0, 5).join('\n')}` };
    return { raw, deck: r.deck };
  } catch {
    return { error: 'That link looks broken or incomplete. Ask for it again, or use the deck file instead.' };
  }
}

export async function deckLink(raw: unknown, origin = typeof location !== 'undefined' ? location.origin : SITE): Promise<string> {
  return `${origin}/import#d=${await encodeDeck(raw)}`;
}
