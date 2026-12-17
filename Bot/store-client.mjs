export async function searchStore(config, query = '', offset = 0) {
  const url = new URL('/api/integrations/catalog', config.storeUrl);
  url.searchParams.set('query', query);
  url.searchParams.set('offset', String(offset));
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${config.storeSecret}` },
    signal: AbortSignal.timeout(10000), redirect: 'error', cache: 'no-store',
  });
  if (!response.ok) throw new Error('Live store information is unavailable. Refer to human support.');
  const data = await response.json();
  if (!Array.isArray(data.products) || typeof data.total !== 'number') throw new Error('Invalid store response');
  return data;
}
