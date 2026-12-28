import type { AgendaEvent, CustomEvent } from '../models/AgendaEvent.js';
import type { EventNote } from '../models/EventNote.js';
import type { AgendaState } from '../state/AgendaStore.js';

export interface EventDetailHandlers {
  readonly onAddNote: (eventUid: string, content: string) => void;
  readonly onDeleteNote: (noteId: string) => void;
  readonly onEditCustomEvent: (event: CustomEvent) => void;
  readonly onDeleteCustomEvent: (uid: string) => void;
}

export class EventDetailDialog {
  private readonly dialog: HTMLDialogElement;
  private activeEventUid: string | null = null;
  private readonly dateTimeFormatter = new Intl.DateTimeFormat('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
  });
  private readonly timeFormatter = new Intl.DateTimeFormat('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
  });

  public constructor(private readonly handlers: EventDetailHandlers) {
    const element = document.querySelector('#event-detail-dialog');
    if (!(element instanceof HTMLDialogElement)) {
      throw new Error('Missing required element: #event-detail-dialog');
    }
    this.dialog = element;
    this.dialog.addEventListener('click', (event) => {
      if (event.target === this.dialog) {
        this.close();
      }
    });
    this.dialog.addEventListener('close', () => {
      this.activeEventUid = null;
    });
  }

  public open(event: AgendaEvent, state: AgendaState): void {
    this.activeEventUid = event.uid;
    this.renderContent(event, state.notesByEventUid.get(event.uid) ?? []);
    if (!this.dialog.open) {
      this.dialog.showModal();
    }
  }

  public syncWithState(state: AgendaState): void {
    if (!this.dialog.open || this.activeEventUid === null) {
      return;
    }

    const updatedEvent = state.events.find((item) => item.uid === this.activeEventUid);
    if (updatedEvent === undefined) {
      this.close();
      return;
    }

    this.renderContent(updatedEvent, state.notesByEventUid.get(updatedEvent.uid) ?? []);
  }

  public close(): void {
    if (this.dialog.open) {
      this.dialog.close();
    }
  }

  private renderContent(event: AgendaEvent, notes: readonly EventNote[]): void {
    this.dialog.replaceChildren();

    const header = document.createElement('div');
    header.className = 'modal__header';
    if (event.color !== null) {
      header.style.backgroundColor = event.color;
    }

    const title = document.createElement('h2');
    title.id = 'event-detail-title';
    title.className = 'modal__title';
    title.textContent = event.title;

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'icon-btn';
    closeBtn.setAttribute('aria-label', 'Fermer');
    closeBtn.textContent = '✕';
    closeBtn.addEventListener('click', () => this.close());

    header.append(title, closeBtn);

    const body = document.createElement('div');
    body.className = 'modal__body';

    const meta = document.createElement('div');
    meta.className = 'detail-meta';

    const scheduleLine = document.createElement('div');
    scheduleLine.textContent = `${this.dateTimeFormatter.format(event.start)} → ${this.timeFormatter.format(event.end)}`;
    meta.appendChild(scheduleLine);

    if (event.location.length > 0) {
      const locationLine = document.createElement('div');
      locationLine.textContent = `Lieu : ${event.location}`;
      meta.appendChild(locationLine);
    }

    const sourceLine = document.createElement('div');
    sourceLine.textContent = event.source === 'custom'
      ? 'Source : Événement personnel'
      : `Source : ${event.sourceLabel}`;
    meta.appendChild(sourceLine);

    if (event.description.length > 0) {
      const description = document.createElement('p');
      description.className = 'detail-meta__description';
      description.textContent = event.description;
      meta.appendChild(description);
    }

    body.appendChild(meta);

    const notesHeading = document.createElement('h3');
    notesHeading.className = 'section-heading';
    notesHeading.textContent = `Notes (${notes.length})`;
    body.appendChild(notesHeading);

    if (notes.length > 0) {
      const notesList = document.createElement('ul');
      notesList.className = 'notes-list';

      for (const note of notes) {
        const item = document.createElement('li');
        item.className = 'note-item';

        const text = document.createElement('p');
        text.className = 'note-item__content';
        text.textContent = note.content;

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'btn btn--ghost btn--sm';
        delBtn.setAttribute('aria-label', 'Supprimer la note');
        delBtn.textContent = 'Supprimer';
        delBtn.addEventListener('click', () => this.handlers.onDeleteNote(note.id));

        item.append(text, delBtn);
        notesList.appendChild(item);
      }

      body.appendChild(notesList);
    }

    const noteForm = document.createElement('form');
    noteForm.className = 'form-grid';

    const noteField = document.createElement('div');
    noteField.className = 'field';

    const noteLabel = document.createElement('label');
    noteLabel.className = 'field__label';
    noteLabel.htmlFor = 'new-note-textarea';
    noteLabel.textContent = 'Ajouter une note';

    const noteTextarea = document.createElement('textarea');
    noteTextarea.id = 'new-note-textarea';
    noteTextarea.className = 'field__textarea';
    noteTextarea.placeholder = 'Ex. TP à rendre, salle déplacée…';
    noteTextarea.required = true;

    noteField.append(noteLabel, noteTextarea);

    const submitNoteBtn = document.createElement('button');
    submitNoteBtn.type = 'submit';
    submitNoteBtn.className = 'btn btn--primary';
    submitNoteBtn.textContent = 'Enregistrer la note';

    noteForm.append(noteField, submitNoteBtn);
    noteForm.addEventListener('submit', (submitEvent) => {
      submitEvent.preventDefault();
      if (noteTextarea.value.trim().length > 0) {
        this.handlers.onAddNote(event.uid, noteTextarea.value);
      }
    });

    body.appendChild(noteForm);

    const footer = document.createElement('div');
    footer.className = 'modal__footer';

    if (event.source === 'custom') {
      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn btn--ghost';
      editBtn.textContent = 'Modifier';
      editBtn.addEventListener('click', () => {
        this.close();
        this.handlers.onEditCustomEvent(event);
      });

      const deleteBtn = document.createElement('button');
      deleteBtn.type = 'button';
      deleteBtn.className = 'btn btn--danger';
      deleteBtn.textContent = 'Supprimer';
      deleteBtn.addEventListener('click', () => {
        this.handlers.onDeleteCustomEvent(event.uid);
        this.close();
      });

      footer.append(deleteBtn, editBtn);
    }

    const doneBtn = document.createElement('button');
    doneBtn.type = 'button';
    doneBtn.className = 'btn btn--ghost';
    doneBtn.textContent = 'Fermer';
    doneBtn.addEventListener('click', () => this.close());
    footer.appendChild(doneBtn);

    this.dialog.append(header, body, footer);
  }
}