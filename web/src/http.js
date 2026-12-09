const ORIGINS = {
  crossref: 'https://api.crossref.org',
  openalex: 'https://api.openalex.org',
  semantic: 'https://api.semanticscholar.org',
};

export class ApiError extends Error {
  constructor(service, status) {
    const cause = status === 429 ? '已達額度或遭限流，請稍後重試'
      : status === 401 || status === 403 ? '授權失敗，請檢查自己的 API Key'
      : status === 404 ? '沒有找到這篇文獻'
      : status ? `服務回應 HTTP ${status}` : '連線失敗或逾時，請檢查網路與瀏覽器跨來源限制';
    super(`${service}：${cause}。`);
    this.status = status;
  }
}

export function pause(ms, signal) {
  return new Promise((resolve, reject) => {
    signal?.throwIfAborted();
    const abort = () => { clearTimeout(timer); reject(signal.reason); };
    const timer = setTimeout(() => { signal?.removeEventListener('abort', abort); resolve(); }, ms);
    signal?.addEventListener('abort', abort, { once: true });
  });
}

export class ApiClient {
  constructor(keys = {}, signal, fetcher = (...args) => fetch(...args)) {
    this.keys = keys;
    this.signal = signal;
    this.fetcher = fetcher;
    this.cache = new Map();
    this.blocked = new Map();
    this.last = {};
  }
  async get(service, path, params = {}) {
    this.signal?.throwIfAborted();
    if (!ORIGINS[service]) throw new Error('不支援的資料服務。');
    const url = new URL(path, ORIGINS[service]);
    if (url.origin !== ORIGINS[service] || url.username || url.password) throw new Error('拒絕將請求傳送到未知網站。');
    Object.entries(params).forEach(([key, value]) => url.searchParams.set(key, value));
    const cacheKey = url.href; // Keys are headers, never cache identifiers or URLs.
    if (this.cache.has(cacheKey)) return this.cache.get(cacheKey);
    if (this.blocked.has(service)) throw this.blocked.get(service);
    const headers = { Accept: 'application/json' };
    if (service === 'openalex' && this.keys.openalex) headers.Authorization = `Bearer ${this.keys.openalex}`;
    if (service === 'semantic' && this.keys.semantic) headers['x-api-key'] = this.keys.semantic;
    const spacing = service === 'semantic' ? 1100 : 120;
    for (let attempt = 0; attempt < 2; attempt++) {
      await pause(Math.max(0, spacing - (Date.now() - (this.last[service] || 0))), this.signal);
      this.last[service] = Date.now();
      const controller = new AbortController();
      const abort = () => controller.abort();
      this.signal?.addEventListener('abort', abort, { once: true });
      const timer = setTimeout(() => controller.abort(), 25000);
      try {
        const response = await this.fetcher(url.href, {
          headers, signal: controller.signal, credentials: 'omit', redirect: 'error',
          cache: 'no-store', referrerPolicy: 'no-referrer',
        });
        if (!response.ok) {
          const error = new ApiError(service, response.status);
          if (response.status === 429 && attempt === 0) {
            const retry = Number(response.headers.get('Retry-After') || 2);
            if (Number.isFinite(retry) && retry <= 10) {
              await pause(Math.max(1, retry) * 1000, this.signal);
              continue;
            }
          }
          if ([401, 403, 429].includes(response.status)) this.blocked.set(service, error);
          throw error;
        }
        const data = await response.json();
        this.cache.set(cacheKey, data);
        return data;
      } catch (error) {
        this.signal?.throwIfAborted();
        // Do not expose request URLs, response bodies, headers, or credentials.
        if (error instanceof ApiError) throw error;
        const safe = new ApiError(service, 0);
        this.blocked.set(service, safe);
        throw safe;
      } finally {
        clearTimeout(timer);
        this.signal?.removeEventListener('abort', abort);
      }
    }
  }
  clear() { this.keys = {}; this.cache.clear(); this.blocked.clear(); }
}
