import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

/** Blocks requests to private, loopback and link-local addresses so the agent can't be used to probe your network. */
export async function assertPublicUrl(raw: string): Promise<URL> {
  const url = new URL(raw);
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Only http(s) URLs are allowed');
  const host = url.hostname.replace(/^\[|\]$/g, '');
  const addrs = isIP(host) ? [host] : (await lookup(host, { all: true })).map((a) => a.address);
  for (const a of addrs) {
    if (
      /^(127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(a) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(a) ||
      /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(a) ||
      a === '::1' || /^f[cd]/i.test(a) || /^fe80/i.test(a) || a === '::'
    ) {
      throw new Error('That address is on a private network and is blocked');
    }
  }
  return url;
}

export function htmlToText(html: string): string {
  return html
    .replace(/<(script|style|noscript|svg|head)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>|<\/(p|div|li|h[1-6]|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n\n')
    .trim();
}
