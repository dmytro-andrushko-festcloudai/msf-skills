// The address of the draft preview of a page, on a local dev server only.
export const BASE = process.env.STOREFRONT_URL ?? 'http://localhost:3100';

export async function previewUrl(site, slug) {
  const host = new URL(BASE).hostname;
  if (!['localhost', '127.0.0.1', '[::1]'].includes(host) && !host.endsWith('.localhost')) throw new Error(`Only a local dev server is allowed, not ${host}`);
  let token;
  const call = async (path, body) => {
    const response = await fetch(BASE + path, {
      method: body ? 'POST' : 'GET',
      headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: body && JSON.stringify(body),
    });
    const json = await response.json();
    if (!response.ok) throw new Error(`${path}: ${JSON.stringify(json)}`);
    return json;
  };
  ({ token } = await call('/api/dev-token', { userId: process.env.STOREFRONT_USER ?? 'user-b' }));
  const store = (await call('/api/stores')).stores.find((s) => [s.id, s.name, s.subdomain].includes(site));
  if (!store) throw new Error(`No site "${site}"`);
  const { url } = await call('/api/preview-links', { scope: 'preview', slug, storeId: store.id });
  return new URL(url, BASE).href;
}
