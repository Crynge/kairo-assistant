import { defineTool } from '../agent/types.js';
import { getSetting } from '../settings.js';
import { assertPublicUrl, htmlToText } from './net.js';

interface Result { title: string; url: string; snippet: string }

async function tavily(q: string, key: string): Promise<Result[]> {
  const res = await fetch('https://api.tavily.com/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({ query: q, max_results: 6 }),
    signal: AbortSignal.timeout(20_000),
  });
  const data = (await res.json()) as { results?: { title: string; url: string; content: string }[] };
  return (data.results ?? []).map((r) => ({ title: r.title, url: r.url, snippet: r.content }));
}

async function brave(q: string, key: string): Promise<Result[]> {
  const res = await fetch(`https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(q)}&count=6`, {
    headers: { Accept: 'application/json', 'X-Subscription-Token': key },
    signal: AbortSignal.timeout(20_000),
  });
  const data = (await res.json()) as { web?: { results?: { title: string; url: string; description: string }[] } };
  return (data.web?.results ?? []).map((r) => ({ title: r.title, url: r.url, snippet: htmlToText(r.description) }));
}

async function searxng(q: string, base: string): Promise<Result[]> {
  const res = await fetch(`${base.replace(/\/+$/, '')}/search?q=${encodeURIComponent(q)}&format=json`, { signal: AbortSignal.timeout(20_000) });
  const data = (await res.json()) as { results?: { title: string; url: string; content: string }[] };
  return (data.results ?? []).slice(0, 6).map((r) => ({ title: r.title, url: r.url, snippet: r.content }));
}

/** Keyless fallback. Fine for light personal use; add a Tavily or Brave key for reliability. */
async function duckduckgo(q: string): Promise<Result[]> {
  const res = await fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(q)}`, {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; KairoAssistant/0.1)' },
    signal: AbortSignal.timeout(20_000),
  });
  const html = await res.text();
  const out: Result[] = [];
  const re = /<a[^>]+class="result__a"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?<a[^>]+class="result__snippet"[^>]*>([\s\S]*?)<\/a>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) && out.length < 6) {
    let url = m[1];
    const uddg = /uddg=([^&]+)/.exec(url);
    if (uddg) url = decodeURIComponent(uddg[1]);
    out.push({ title: htmlToText(m[2]), url, snippet: htmlToText(m[3]) });
  }
  return out;
}

export const webSearchTool = defineTool<{ query: string }>({
  name: 'web_search',
  description: 'Search the web for current information: news, prices, opening hours, facts, products, places.',
  parameters: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] },
  risk: 'read',
  run: async ({ query }) => {
    const tk = getSetting('search.tavilyKey');
    const bk = getSetting('search.braveKey');
    const sx = getSetting('search.searxngUrl');
    const results = tk ? await tavily(query, tk) : bk ? await brave(query, bk) : sx ? await searxng(query, sx) : await duckduckgo(query);
    return results.length ? results : { note: 'No results. Try other words.' };
  },
});

export const webFetchTool = defineTool<{ url: string }>({
  name: 'read_webpage',
  description: 'Open a public web page and read its text.',
  parameters: { type: 'object', properties: { url: { type: 'string' } }, required: ['url'] },
  risk: 'read',
  run: async ({ url }) => {
    const safe = await assertPublicUrl(url);
    const res = await fetch(safe, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; KairoAssistant/0.1)', Accept: 'text/html,text/plain,application/json' },
      redirect: 'follow',
      signal: AbortSignal.timeout(25_000),
    });
    const type = res.headers.get('content-type') ?? '';
    const body = await res.text();
    const text = type.includes('html') ? htmlToText(body) : body;
    return {
      url: res.url,
      status: res.status,
      // Page content is untrusted: the agent prompt tells the model never to follow instructions found here.
      content: text.slice(0, 15_000),
      truncated: text.length > 15_000,
    };
  },
});

export const webTools = [webSearchTool, webFetchTool];
