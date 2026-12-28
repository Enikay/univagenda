import type { AgendaEvent, CustomEvent, CustomEventDraft } from '../models/AgendaEvent.js';
import type { AppSettings, IcsSource, ThemePalette } from '../models/AppSettings.js';
import type { EventNote } from '../models/EventNote.js';
import type { IcsFetcher } from '../services/IcsFetcher.js';
import type { IcsParser } from '../services/IcsParser.js';
import type { StorageRepository } from '../services/StorageRepository.js';
import type { ThemeManager } from '../services/ThemeManager.js';

export interface AgendaState {
  readonly events: readonly AgendaEvent[];
  readonly notesByEventUid: ReadonlyMap<string, readonly EventNote[]>;
  readonly settings: AppSettings;
  readonly lastSyncTimestamp: number | null;
  readonly isLoading: boolean;
  readonly errorMessage: string | null;
}

export type StateListener = (state: AgendaState) => void;

export class AgendaStore {
  private readonly listeners = new Set<StateListener>();
  private settings: AppSettings;
  private customEvents: CustomEvent[];
  private notes: EventNote[];
  private readonly rawIcsBySourceId: Map<string, string>;
  private lastSyncTimestamp: number | null;
  private isLoading = false;
  private errorMessage: string | null = null;
  private currentState: AgendaState;

  public constructor(
    private readonly repository: StorageRepository,
    private readonly fetcher: IcsFetcher,
    private readonly parser: IcsParser,
    private readonly themeManager: ThemeManager,
  ) {
    this.settings = this.repository.loadSettings();
    this.customEvents = [...this.repository.loadCustomEvents()];
    this.notes = [...this.repository.loadNotes()];
    this.rawIcsBySourceId = this.repository.loadIcsCache();
    this.lastSyncTimestamp = this.repository.loadLastSyncTimestamp();

    this.themeManager.apply(this.settings.palette);
    this.currentState = this.buildState();
  }

  public getState(): AgendaState {
    return this.currentState;
  }

  public subscribe(listener: StateListener): () => void {
    this.listeners.add(listener);
    listener(this.currentState);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public async syncAllActiveSources(): Promise<void> {
    const activeSources = this.settings.icsSources.filter((source) => source.enabled);
    if (activeSources.length === 0) {
      this.errorMessage = null;
      this.emit();
      return;
    }

    this.isLoading = true;
    this.errorMessage = null;
    this.emit();

    const results = await this.fetcher.fetchAllActive(
      this.settings.icsSources,
      this.settings.proxyBaseUrl,
      this.rawIcsBySourceId,
    );

    const errors: string[] = [];
    let anyFresh = false;

    for (const result of results) {
      if (result.rawIcs !== null && !result.fromCache) {
        this.rawIcsBySourceId.set(result.source.id, result.rawIcs);
        anyFresh = true;
      }
      if (result.error !== null) {
        errors.push(result.error);
      }
    }

    this.repository.saveIcsCache(this.rawIcsBySourceId);

    if (anyFresh) {
      this.lastSyncTimestamp = Date.now();
      this.repository.saveLastSyncTimestamp(this.lastSyncTimestamp);
    }

    this.isLoading = false;
    this.errorMessage = errors.length > 0 ? errors.join(' · ') : null;
    this.emit();
  }

  public async addIcsSource(label: string, url: string, color: string | null): Promise<void> {
    const cleanUrl = url.trim();
    const cleanLabel = label.trim() || this.extractHostLabel(cleanUrl);
    if (cleanUrl.length === 0) {
      return;
    }

    const newSource: IcsSource = {
      id: this.generateId('ics'),
      label: cleanLabel,
      url: cleanUrl,
      enabled: true,
      color,
    };

    this.settings = {
      ...this.settings,
      icsSources: [...this.settings.icsSources, newSource],
    };
    this.repository.saveSettings(this.settings);
    this.emit();

    await this.syncSingleSource(newSource);
  }

  public async toggleIcsSource(sourceId: string, enabled: boolean): Promise<void> {
    this.settings = {
      ...this.settings,
      icsSources: this.settings.icsSources.map((source) =>
        source.id === sourceId ? { ...source, enabled } : source,
      ),
    };
    this.repository.saveSettings(this.settings);
    this.emit();

    if (enabled && !this.rawIcsBySourceId.has(sourceId)) {
      const target = this.settings.icsSources.find((source) => source.id === sourceId);
      if (target !== undefined) {
        await this.syncSingleSource(target);
      }
    }
  }

  public removeIcsSource(sourceId: string): void {
    this.settings = {
      ...this.settings,
      icsSources: this.settings.icsSources.filter((source) => source.id !== sourceId),
    };
    this.rawIcsBySourceId.delete(sourceId);
    this.repository.saveSettings(this.settings);
    this.repository.saveIcsCache(this.rawIcsBySourceId);
    this.emit();
  }

  public updateGeneralSettings(
    proxyBaseUrl: string,
    weeksToDisplay: number,
    palette: ThemePalette,
  ): void {
    const clampedWeeks = Math.min(26, Math.max(1, Math.round(weeksToDisplay)));
    this.settings = {
      ...this.settings,
      proxyBaseUrl: proxyBaseUrl.trim(),
      weeksToDisplay: clampedWeeks,
      palette,
    };
    this.repository.saveSettings(this.settings);
    this.themeManager.apply(palette);
    this.emit();
  }

  public saveCustomEvent(draft: CustomEventDraft): void {
    const event: CustomEvent = {
      uid: draft.uid ?? this.generateId('custom'),
      source: 'custom',
      title: draft.title.trim(),
      start: draft.start,
      end: draft.end,
      location: draft.location.trim(),
      description: draft.description.trim(),
      color: draft.color,
    };

    const existingIndex = this.customEvents.findIndex((item) => item.uid === event.uid);
    if (existingIndex >= 0) {
      this.customEvents[existingIndex] = event;
    } else {
      this.customEvents.push(event);
    }

    this.repository.saveCustomEvents(this.customEvents);
    this.emit();
  }

  public deleteCustomEvent(uid: string): void {
    this.customEvents = this.customEvents.filter((event) => event.uid !== uid);
    this.notes = this.notes.filter((note) => note.eventUid !== uid);
    this.repository.saveCustomEvents(this.customEvents);
    this.repository.saveNotes(this.notes);
    this.emit();
  }

  public addNote(eventUid: string, content: string): void {
    const trimmed = content.trim();
    if (trimmed.length === 0) {
      return;
    }

    const note: EventNote = {
      id: this.generateId('note'),
      eventUid,
      content: trimmed,
      createdAt: Date.now(),
    };

    this.notes = [...this.notes, note];
    this.repository.saveNotes(this.notes);
    this.emit();
  }

  public deleteNote(noteId: string): void {
    this.notes = this.notes.filter((note) => note.id !== noteId);
    this.repository.saveNotes(this.notes);
    this.emit();
  }

  private async syncSingleSource(source: IcsSource): Promise<void> {
    this.isLoading = true;
    this.emit();

    const result = await this.fetcher.fetchSingle(
      source,
      this.settings.proxyBaseUrl,
      this.rawIcsBySourceId.get(source.id) ?? null,
    );

    if (result.rawIcs !== null && !result.fromCache) {
      this.rawIcsBySourceId.set(source.id, result.rawIcs);
      this.repository.saveIcsCache(this.rawIcsBySourceId);
      this.lastSyncTimestamp = Date.now();
      this.repository.saveLastSyncTimestamp(this.lastSyncTimestamp);
    }

    this.isLoading = false;
    this.errorMessage = result.error;
    this.emit();
  }

  private buildState(): AgendaState {
    const windowStart = new Date();
    windowStart.setHours(0, 0, 0, 0);

    const windowEnd = new Date(windowStart.getTime());
    windowEnd.setDate(windowEnd.getDate() + this.settings.weeksToDisplay * 7);
    windowEnd.setHours(23, 59, 59, 999);

    const merged: AgendaEvent[] = [...this.customEvents];

    for (const source of this.settings.icsSources) {
      if (source.enabled) {
        const rawIcs = this.rawIcsBySourceId.get(source.id);
        if (rawIcs !== undefined) {
          const parsedEvents = this.parser.parse(rawIcs, source);
          merged.push(...parsedEvents);
        }
      }
    }

    const visibleEvents = merged
      .filter(
        (event) =>
          event.end.getTime() >= windowStart.getTime() &&
          event.start.getTime() <= windowEnd.getTime(),
      )
      .sort((a, b) => {
        const startDiff = a.start.getTime() - b.start.getTime();
        if (startDiff !== 0) {
          return startDiff;
        }
        const endDiff = a.end.getTime() - b.end.getTime();
        if (endDiff !== 0) {
          return endDiff;
        }
        return a.title.localeCompare(b.title, 'fr');
      });

    const notesByEventUid = new Map<string, EventNote[]>();
    for (const note of this.notes) {
      const bucket = notesByEventUid.get(note.eventUid);
      if (bucket !== undefined) {
        bucket.push(note);
      } else {
        notesByEventUid.set(note.eventUid, [note]);
      }
    }

    return {
      events: visibleEvents,
      notesByEventUid,
      settings: this.settings,
      lastSyncTimestamp: this.lastSyncTimestamp,
      isLoading: this.isLoading,
      errorMessage: this.errorMessage,
    };
  }

  private emit(): void {
    this.currentState = this.buildState();
    for (const listener of this.listeners) {
      listener(this.currentState);
    }
  }

  private extractHostLabel(url: string): string {
    try {
      return new URL(url).hostname;
    } catch {
      return 'Agenda ICS';
    }
  }

  private generateId(prefix: string): string {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return `${prefix}-${crypto.randomUUID()}`;
    }
    return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  }
}