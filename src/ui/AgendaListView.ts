import type { AgendaEvent } from '../models/AgendaEvent.js';
import type { AgendaState } from '../state/AgendaStore.js';

export interface AgendaListHandlers {
  readonly onSelectEvent: (event: AgendaEvent) => void;
  readonly onOpenSettings: () => void;
}

export class AgendaListView {
  private readonly container: HTMLElement;
  private readonly dayFormatter = new Intl.DateTimeFormat('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  private readonly timeFormatter = new Intl.DateTimeFormat('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
  });

  public constructor(private readonly handlers: AgendaListHandlers) {
    const element = document.querySelector('#agenda-container');
    if (!(element instanceof HTMLElement)) {
      throw new Error('Missing required element: #agenda-container');
    }
    this.container = element;
  }

  public render(state: AgendaState): void {
    this.container.replaceChildren();

    if (state.events.length === 0) {
      this.container.appendChild(this.renderEmptyState(state));
      return;
    }

    const activeIcsCount = state.settings.icsSources.filter((source) => source.enabled).length;
    const groupedByDay = this.groupEventsByDay(state.events);
    const todayKey = this.toDayKey(new Date());

    for (const [dayKey, dayEvents] of groupedByDay.entries()) {
      const firstEvent = dayEvents[0];
      if (firstEvent !== undefined) {
        const groupSection = document.createElement('section');
        groupSection.className = 'day-group';

        const heading = document.createElement('h2');
        heading.className = dayKey === todayKey
          ? 'day-group__header day-group__header--today'
          : 'day-group__header';
        heading.textContent = dayKey === todayKey
          ? `Aujourd'hui · ${this.dayFormatter.format(firstEvent.start)}`
          : this.dayFormatter.format(firstEvent.start);

        const eventsList = document.createElement('div');
        eventsList.className = 'day-group__events';

        for (const event of dayEvents) {
          const noteCount = state.notesByEventUid.get(event.uid)?.length ?? 0;
          eventsList.appendChild(this.renderEventCard(event, noteCount, activeIcsCount > 1));
        }

        groupSection.append(heading, eventsList);
        this.container.appendChild(groupSection);
      }
    }
  }

  private renderEventCard(
    event: AgendaEvent,
    noteCount: number,
    showSourceBadge: boolean,
  ): HTMLButtonElement {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'event-card';
    if (event.color !== null) {
      card.style.setProperty('--event-accent', event.color);
    }
    card.addEventListener('click', () => this.handlers.onSelectEvent(event));

    const accent = document.createElement('span');
    accent.className = 'event-card__accent';
    accent.setAttribute('aria-hidden', 'true');
    card.appendChild(accent);

    const timeColumn = document.createElement('div');
    timeColumn.className = 'event-card__time';

    const startSpan = document.createElement('span');
    startSpan.className = 'event-card__start';
    startSpan.textContent = this.timeFormatter.format(event.start);

    const endSpan = document.createElement('span');
    endSpan.className = 'event-card__end';
    endSpan.textContent = this.timeFormatter.format(event.end);

    timeColumn.append(startSpan, endSpan);

    const body = document.createElement('div');
    body.className = 'event-card__body';

    const titleRow = document.createElement('div');
    titleRow.className = 'event-card__title-row';

    const title = document.createElement('h3');
    title.className = 'event-card__title';
    title.textContent = event.title;
    titleRow.appendChild(title);

    if (noteCount > 0) {
      const noteBadge = document.createElement('span');
      noteBadge.className = 'event-card__badge event-card__badge--note';
      noteBadge.textContent = noteCount === 1 ? '1 note' : `${noteCount} notes`;
      titleRow.appendChild(noteBadge);
    }

    body.appendChild(titleRow);

    const meta = document.createElement('div');
    meta.className = 'event-card__meta';

    if (event.location.length > 0) {
      const locationSpan = document.createElement('span');
      locationSpan.textContent = event.location;
      meta.appendChild(locationSpan);
    }

    if (event.source === 'custom') {
      const customBadge = document.createElement('span');
      customBadge.className = 'event-card__badge';
      customBadge.textContent = 'Perso';
      meta.appendChild(customBadge);
    } else if (showSourceBadge) {
      const sourceBadge = document.createElement('span');
      sourceBadge.className = 'event-card__badge';
      sourceBadge.textContent = event.sourceLabel;
      meta.appendChild(sourceBadge);
    }

    if (meta.childElementCount > 0) {
      body.appendChild(meta);
    }

    card.append(timeColumn, body);

    if (noteCount > 0) {
      const noteStrip = document.createElement('span');
      noteStrip.className = 'event-card__note-strip';
      noteStrip.setAttribute('aria-hidden', 'true');
      card.appendChild(noteStrip);
    }

    return card;
  }

  private renderEmptyState(state: AgendaState): HTMLDivElement {
    const wrapper = document.createElement('div');
    wrapper.className = 'empty-state';

    const title = document.createElement('h2');
    title.className = 'empty-state__title';

    const text = document.createElement('p');
    text.className = 'empty-state__text';

    const hasSources = state.settings.icsSources.length > 0;
    const hasActiveSources = state.settings.icsSources.some((source) => source.enabled);

    if (!hasSources) {
      title.textContent = 'Aucun agenda configuré';
      text.textContent = 'Ajoute un ou plusieurs liens .ics dans les paramètres pour afficher ton emploi du temps.';
    } else if (!hasActiveSources) {
      title.textContent = 'Tous les agendas .ics sont désactivés';
      text.textContent = 'Réactive au moins une source dans les paramètres ou crée un événement personnel.';
    } else {
      title.textContent = 'Aucun événement sur cette période';
      text.textContent = `Rien de prévu sur les ${state.settings.weeksToDisplay} prochaines semaines.`;
    }

    wrapper.append(title, text);

    if (!hasSources || !hasActiveSources) {
      const actionBtn = document.createElement('button');
      actionBtn.type = 'button';
      actionBtn.className = 'btn btn--primary';
      actionBtn.textContent = 'Ouvrir les paramètres';
      actionBtn.addEventListener('click', this.handlers.onOpenSettings);
      wrapper.appendChild(actionBtn);
    }

    return wrapper;
  }

  private groupEventsByDay(events: readonly AgendaEvent[]): Map<string, AgendaEvent[]> {
    const groups = new Map<string, AgendaEvent[]>();
    for (const event of events) {
      const key = this.toDayKey(event.start);
      const existing = groups.get(key);
      if (existing !== undefined) {
        existing.push(event);
      } else {
        groups.set(key, [event]);
      }
    }
    return groups;
  }

  private toDayKey(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
}