import type { CustomEvent } from '../models/AgendaEvent.js';
import type { AppSettings, IcsSource, ThemePalette } from '../models/AppSettings.js';
import { DEFAULT_PALETTE, DEFAULT_SETTINGS } from '../models/AppSettings.js';
import type { EventNote } from '../models/EventNote.js';

interface SerializedCustomEvent {
  readonly uid: string;
  readonly title: string;
  readonly startIso: string;
  readonly endIso: string;
  readonly location: string;
  readonly description: string;
  readonly color: string;
}

const STORAGE_KEYS = {
  settings: 'univagenda.settings.v1',
  customEvents: 'univagenda.custom_events.v1',
  notes: 'univagenda.notes.v1',
  icsCache: 'univagenda.ics_cache.v1',
  lastSync: 'univagenda.last_sync.v1',
} as const;

export class StorageRepository {
  public loadSettings(): AppSettings {
    const raw = this.readJson(STORAGE_KEYS.settings);
    if (!this.isRecord(raw)) {
      return DEFAULT_SETTINGS;
    }

    const proxyBaseUrl = typeof raw['proxyBaseUrl'] === 'string' ? raw['proxyBaseUrl'] : '';
    const weeksCandidate = typeof raw['weeksToDisplay'] === 'number' ? raw['weeksToDisplay'] : DEFAULT_SETTINGS.weeksToDisplay;
    const weeksToDisplay = Math.min(26, Math.max(1, Math.round(weeksCandidate)));
    const palette = this.parsePalette(raw['palette']);
    const icsSources = this.parseSources(raw['icsSources']);

    return {
      icsSources,
      proxyBaseUrl,
      weeksToDisplay,
      palette,
    };
  }

  public saveSettings(settings: AppSettings): void {
    this.writeJson(STORAGE_KEYS.settings, settings);
  }

  public loadCustomEvents(): readonly CustomEvent[] {
    const raw = this.readJson(STORAGE_KEYS.customEvents);
    if (!Array.isArray(raw)) {
      return [];
    }

    const events: CustomEvent[] = [];
    for (const item of raw) {
      const parsed = this.parseCustomEvent(item);
      if (parsed !== null) {
        events.push(parsed);
      }
    }
    return events;
  }

  public saveCustomEvents(events: readonly CustomEvent[]): void {
    const serialized: SerializedCustomEvent[] = events.map((event) => ({
      uid: event.uid,
      title: event.title,
      startIso: event.start.toISOString(),
      endIso: event.end.toISOString(),
      location: event.location,
      description: event.description,
      color: event.color,
    }));
    this.writeJson(STORAGE_KEYS.customEvents, serialized);
  }

  public loadNotes(): readonly EventNote[] {
    const raw = this.readJson(STORAGE_KEYS.notes);
    if (!Array.isArray(raw)) {
      return [];
    }

    const notes: EventNote[] = [];
    for (const item of raw) {
      if (
        this.isRecord(item) &&
        typeof item['id'] === 'string' &&
        typeof item['eventUid'] === 'string' &&
        typeof item['content'] === 'string' &&
        typeof item['createdAt'] === 'number'
      ) {
        notes.push({
          id: item['id'],
          eventUid: item['eventUid'],
          content: item['content'],
          createdAt: item['createdAt'],
        });
      }
    }
    return notes;
  }

  public saveNotes(notes: readonly EventNote[]): void {
    this.writeJson(STORAGE_KEYS.notes, notes);
  }

  public loadIcsCache(): Map<string, string> {
    const raw = this.readJson(STORAGE_KEYS.icsCache);
    const cache = new Map<string, string>();
    if (!this.isRecord(raw)) {
      return cache;
    }

    for (const [sourceId, content] of Object.entries(raw)) {
      if (typeof content === 'string') {
        cache.set(sourceId, content);
      }
    }
    return cache;
  }

  public saveIcsCache(cache: ReadonlyMap<string, string>): void {
    const serialized: Record<string, string> = {};
    for (const [sourceId, content] of cache.entries()) {
      serialized[sourceId] = content;
    }
    this.writeJson(STORAGE_KEYS.icsCache, serialized);
  }

  public loadLastSyncTimestamp(): number | null {
    const raw = this.readJson(STORAGE_KEYS.lastSync);
    return typeof raw === 'number' && Number.isFinite(raw) ? raw : null;
  }

  public saveLastSyncTimestamp(timestamp: number): void {
    this.writeJson(STORAGE_KEYS.lastSync, timestamp);
  }

  private parsePalette(raw: unknown): ThemePalette {
    if (!this.isRecord(raw)) {
      return DEFAULT_PALETTE;
    }

    return {
      primary: this.isHexColor(raw['primary']) ? raw['primary'] : DEFAULT_PALETTE.primary,
      secondary: this.isHexColor(raw['secondary']) ? raw['secondary'] : DEFAULT_PALETTE.secondary,
      noteIndicator: this.isHexColor(raw['noteIndicator']) ? raw['noteIndicator'] : DEFAULT_PALETTE.noteIndicator,
      darkMode: typeof raw['darkMode'] === 'boolean' ? raw['darkMode'] : DEFAULT_PALETTE.darkMode,
    };
  }

  private parseSources(raw: unknown): readonly IcsSource[] {
    if (!Array.isArray(raw)) {
      return [];
    }

    const sources: IcsSource[] = [];
    for (const item of raw) {
      if (
        this.isRecord(item) &&
        typeof item['id'] === 'string' &&
        typeof item['label'] === 'string' &&
        typeof item['url'] === 'string'
      ) {
        const enabled = typeof item['enabled'] === 'boolean' ? item['enabled'] : true;
        const color = this.isHexColor(item['color']) ? item['color'] : null;
        sources.push({
          id: item['id'],
          label: item['label'],
          url: item['url'],
          enabled,
          color,
        });
      }
    }
    return sources;
  }

  private parseCustomEvent(raw: unknown): CustomEvent | null {
    if (!this.isRecord(raw)) {
      return null;
    }

    if (
      typeof raw['uid'] !== 'string' ||
      typeof raw['title'] !== 'string' ||
      typeof raw['startIso'] !== 'string' ||
      typeof raw['endIso'] !== 'string' ||
      typeof raw['location'] !== 'string' ||
      typeof raw['description'] !== 'string' ||
      !this.isHexColor(raw['color'])
    ) {
      return null;
    }

    const start = new Date(raw['startIso']);
    const end = new Date(raw['endIso']);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      return null;
    }

    return {
      uid: raw['uid'],
      source: 'custom',
      title: raw['title'],
      start,
      end,
      location: raw['location'],
      description: raw['description'],
      color: raw['color'],
    };
  }

  private isHexColor(value: unknown): value is string {
    return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value);
  }

  private isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  }

  private readJson(key: string): unknown {
    try {
      const raw = window.localStorage.getItem(key);
      return raw === null ? null : (JSON.parse(raw) as unknown);
    } catch {
      return null;
    }
  }

  private writeJson(key: string, value: unknown): void {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
      return;
    }
  }
}