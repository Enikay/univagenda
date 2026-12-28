import type { CustomEvent, CustomEventDraft } from '../models/AgendaEvent.js';

export interface CustomEventHandlers {
  readonly onSave: (draft: CustomEventDraft) => void;
}

export class CustomEventDialog {
  private readonly dialog: HTMLDialogElement;

  public constructor(private readonly handlers: CustomEventHandlers) {
    const element = document.querySelector('#custom-event-dialog');
    if (!(element instanceof HTMLDialogElement)) {
      throw new Error('Missing required element: #custom-event-dialog');
    }
    this.dialog = element;
    this.dialog.addEventListener('click', (event) => {
      if (event.target === this.dialog) {
        this.close();
      }
    });
  }

  public open(existingEvent: CustomEvent | null, defaultColor: string): void {
    this.renderForm(existingEvent, defaultColor);
    if (!this.dialog.open) {
      this.dialog.showModal();
    }
  }

  public close(): void {
    if (this.dialog.open) {
      this.dialog.close();
    }
  }

  private renderForm(existing: CustomEvent | null, defaultColor: string): void {
    this.dialog.replaceChildren();

    const header = document.createElement('div');
    header.className = 'modal__header';

    const title = document.createElement('h2');
    title.id = 'custom-event-title';
    title.className = 'modal__title';
    title.textContent = existing === null ? 'Nouvel événement personnel' : 'Modifier l’événement';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'icon-btn';
    closeBtn.setAttribute('aria-label', 'Fermer');
    closeBtn.textContent = '✕';
    closeBtn.addEventListener('click', () => this.close());

    header.append(title, closeBtn);

    const form = document.createElement('form');
    const body = document.createElement('div');
    body.className = 'modal__body';

    const defaultStart = existing?.start ?? this.roundNextHour(new Date());
    const defaultEnd = existing?.end ?? new Date(defaultStart.getTime() + 60 * 60 * 1000);

    const titleInput = this.createTextInput('custom-title', 'Titre', existing?.title ?? '', true);
    const locationInput = this.createTextInput('custom-location', 'Lieu', existing?.location ?? '', false);

    const dateRow = document.createElement('div');
    dateRow.className = 'form-row';

    const startInput = this.createDateTimeInput('custom-start', 'Début', this.toLocalInputValue(defaultStart));
    const endInput = this.createDateTimeInput('custom-end', 'Fin', this.toLocalInputValue(defaultEnd));
    dateRow.append(startInput.field, endInput.field);

    const colorField = document.createElement('div');
    colorField.className = 'field';

    const colorLabel = document.createElement('label');
    colorLabel.className = 'field__label';
    colorLabel.htmlFor = 'custom-color';
    colorLabel.textContent = 'Couleur';

    const colorInput = document.createElement('input');
    colorInput.id = 'custom-color';
    colorInput.type = 'color';
    colorInput.className = 'field__color';
    colorInput.value = existing?.color ?? defaultColor;

    colorField.append(colorLabel, colorInput);

    const descField = document.createElement('div');
    descField.className = 'field';

    const descLabel = document.createElement('label');
    descLabel.className = 'field__label';
    descLabel.htmlFor = 'custom-desc';
    descLabel.textContent = 'Description';

    const descTextarea = document.createElement('textarea');
    descTextarea.id = 'custom-desc';
    descTextarea.className = 'field__textarea';
    descTextarea.value = existing?.description ?? '';

    descField.append(descLabel, descTextarea);

    body.append(titleInput.field, dateRow, locationInput.field, colorField, descField);

    const footer = document.createElement('div');
    footer.className = 'modal__footer';

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'btn btn--ghost';
    cancelBtn.textContent = 'Annuler';
    cancelBtn.addEventListener('click', () => this.close());

    const submitBtn = document.createElement('button');
    submitBtn.type = 'submit';
    submitBtn.className = 'btn btn--primary';
    submitBtn.textContent = 'Enregistrer';

    footer.append(cancelBtn, submitBtn);
    form.append(body, footer);

    form.addEventListener('submit', (submitEvent) => {
      submitEvent.preventDefault();
      const start = new Date(startInput.input.value);
      const end = new Date(endInput.input.value);
      if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
        return;
      }

      const safeEnd = end.getTime() >= start.getTime()
        ? end
        : new Date(start.getTime() + 60 * 60 * 1000);

      const baseDraft = {
        title: titleInput.input.value,
        start,
        end: safeEnd,
        location: locationInput.input.value,
        description: descTextarea.value,
        color: colorInput.value,
      };

      const draft: CustomEventDraft = existing !== null
        ? { ...baseDraft, uid: existing.uid }
        : baseDraft;

      this.handlers.onSave(draft);
      this.close();
    });

    this.dialog.append(header, form);
  }

  private createTextInput(
    id: string,
    labelText: string,
    value: string,
    required: boolean,
  ): { readonly field: HTMLDivElement; readonly input: HTMLInputElement } {
    const field = document.createElement('div');
    field.className = 'field';

    const label = document.createElement('label');
    label.className = 'field__label';
    label.htmlFor = id;
    label.textContent = labelText;

    const input = document.createElement('input');
    input.id = id;
    input.type = 'text';
    input.className = 'field__input';
    input.value = value;
    input.required = required;

    field.append(label, input);
    return { field, input };
  }

  private createDateTimeInput(
    id: string,
    labelText: string,
    value: string,
  ): { readonly field: HTMLDivElement; readonly input: HTMLInputElement } {
    const field = document.createElement('div');
    field.className = 'field';

    const label = document.createElement('label');
    label.className = 'field__label';
    label.htmlFor = id;
    label.textContent = labelText;

    const input = document.createElement('input');
    input.id = id;
    input.type = 'datetime-local';
    input.className = 'field__input';
    input.value = value;
    input.required = true;

    field.append(label, input);
    return { field, input };
  }

  private roundNextHour(date: Date): Date {
    const rounded = new Date(date.getTime());
    rounded.setMinutes(0, 0, 0);
    rounded.setHours(rounded.getHours() + 1);
    return rounded;
  }

  private toLocalInputValue(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    return `${year}-${month}-${day}T${hours}:${minutes}`;
  }
}