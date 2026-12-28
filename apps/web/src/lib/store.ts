import 'server-only';
import { AwsClient } from 'aws4fetch';
import { env } from './env';

// Film goes straight from the browser to storage and back. It never passes through our own servers.
// Joining a long film is asked for once: asking again while it is being joined only makes it slower.
const client = (method = 'GET') => new AwsClient({ retries: method === 'POST' ? 0 : 5, accessKeyId: env('FILM_KEY_ID'), secretAccessKey: env('FILM_SECRET'), region: env('FILM_REGION'), service: 's3' });
const address = (key: string, query: Record<string, string> = {}) => {
  const url = new URL(`${env('FILM_ENDPOINT')}/${env('FILM_BUCKET')}/${key}`);
  for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v);
  return url;
};

export class GoneError extends Error {}
export class SlowError extends Error {}

async function call(method: string, url: URL, init: RequestInit = {}) {
  const res = await client(method).fetch(url, { ...init, method });
  const body = await res.text();
  // Storage can answer 200 and still report an error in the body when it joins the parts.
  if (res.ok && !body.includes('<Error>')) return body;
  if (body.includes('NoSuchUpload')) throw new GoneError('That upload no longer exists');
  if (res.status === 504) throw new SlowError('Storage is still working on it');
  throw new Error(`Film storage answered ${res.status} to ${method}: ${tag(body, 'Code') ?? 'no reason given'}`);
}

const tag = (xml: string, name: string) => xml.match(new RegExp(`<${name}>([^<]*)</${name}>`))?.[1];
const plain = (s: string) => s.replace(/&quot;/g, '"').replace(/&#34;/g, '"').replace(/&amp;/g, '&');

export async function openUpload(key: string, mime: string) {
  const id = tag(await call('POST', address(key, { uploads: '' }), { headers: { 'content-type': mime } }), 'UploadId');
  if (!id) throw new Error('Film storage gave no upload id');
  return plain(id);
}

async function sign(method: string, url: URL, seconds: number) {
  url.searchParams.set('X-Amz-Expires', String(seconds));
  return (await client().sign(url, { method, aws: { signQuery: true } })).url;
}
export const partLink = (key: string, upload: string, n: number) => sign('PUT', address(key, { partNumber: String(n), uploadId: upload }), 3600);
export const watchLink = (key: string) => sign('GET', address(key), 4 * 3600);

export async function partsSent(key: string, upload: string) {
  const parts: { n: number; bytes: number; tag: string }[] = [];
  for (let after = ''; ;) {
    const xml = await call('GET', address(key, { uploadId: upload, ...(after && { 'part-number-marker': after }) }));
    for (const [, part = ''] of xml.matchAll(/<Part>([\s\S]*?)<\/Part>/g))
      parts.push({ n: Number(tag(part, 'PartNumber')), bytes: Number(tag(part, 'Size')), tag: plain(tag(part, 'ETag') ?? '') });
    const next = tag(xml, 'NextPartNumberMarker');
    if (tag(xml, 'IsTruncated') !== 'true' || !next || next === after) return parts;
    after = next;
  }
}

export async function joinParts(key: string, upload: string, parts: { n: number; tag: string }[]) {
  const body = `<CompleteMultipartUpload>${parts.map(p => `<Part><PartNumber>${p.n}</PartNumber><ETag>${p.tag}</ETag></Part>`).join('')}</CompleteMultipartUpload>`;
  await call('POST', address(key, { uploadId: upload }), { body, headers: { 'content-type': 'application/xml' } });
}

export async function sizeOf(key: string) {
  const res = await client().fetch(address(key), { method: 'HEAD' });
  return res.ok ? Number(res.headers.get('content-length')) : null;
}

export async function dropUpload(key: string, upload: string) {
  try { await call('DELETE', address(key, { uploadId: upload })); } catch (e) { if (!(e instanceof GoneError)) throw e; }
}
export const dropFile = (key: string) => call('DELETE', address(key));
