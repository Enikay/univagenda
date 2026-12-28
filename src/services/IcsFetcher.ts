import type { IcsSource } from '../models/AppSettings.js';

export interface SingleSourceFetchResult {
  readonly source: IcsSource;
  readonly rawIcs: string | null;
  readonly fromCache: boolean;
  readonly error: string | null;
}

const REQUEST_TIMEOUT_MS = 12_000;

export class IcsFetcher {
  public async fetchAllActive(
    sources: readonly IcsSource[],
    proxyBaseUrl: string,
    cachedRawById: ReadonlyMap<string, string>,
  ): Promise<readonly SingleSourceFetchResult[]> {
    const activeSources = sources.filter((source) => source.enabled);
    const tasks = activeSources.map((source) =>
      this.fetchSingle(source, proxyBaseUrl, cachedRawById.get(source.id) ?? null),
    );
    return Promise.all(tasks);
  }

  public async fetchSingle(
    source: IcsSource,
    proxyBaseUrl: string,
    cachedRaw: string | null,
  ): Promise<SingleSourceFetchResult> {
    const targetUrl = this.buildRequestUrl(source.url, proxyBaseUrl);
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const response = await fetch(targetUrl, {
        method: 'GET',
        signal: controller.signal,
      });

      if (!response.ok) {
        return {
          source,
          rawIcs: cachedRaw,
          fromCache: cachedRaw !== null,
          error: `${source.label} : HTTP ${response.status}`,
        };
      }

      const text = await response.text();
      if (!text.trimStart().startsWith('BEGIN:VCALENDAR')) {
        return {
          source,
          rawIcs: cachedRaw,
          fromCache: cachedRaw !== null,
          error: `${source.label} : format iCalendar invalide`,
        };
      }

      return {
        source,
        rawIcs: text,
        fromCache: false,
        error: null,
      };
    } catch {
      return {
        source,
        rawIcs: cachedRaw,
        fromCache: cachedRaw !== null,
        error: `${source.label} : inaccessible (CORS ou réseau)`,
      };
    } finally {
      window.clearTimeout(timeoutId);
    }
  }

  private buildRequestUrl(icsUrl: string, proxyBaseUrl: string): string {
    const trimmedProxy = proxyBaseUrl.trim();
    if (trimmedProxy.length === 0) {
      return icsUrl;
    }
    const separator = trimmedProxy.includes('?') ? '&' : '?';
    return `${trimmedProxy}${separator}url=${encodeURIComponent(icsUrl)}`;
  }
}