import type { AppSettings, IcsSource, ThemePalette } from '../models/AppSettings.js';

export interface SettingsDialogHandlers {
  readonly onAddSource: (label: string, url: string, color: string | null) => void;
  readonly onToggleSource: (sourceId: string, enabled: boolean) => void;
  readonly onRemoveSource: (sourceId: string) => void;
  readonly onSaveGeneral: (proxyBaseUrl: string, weeksToDisplay: number, palette: ThemePalette) => void;
}

export class SettingsDialog {
  private readonly dialog: HTMLDialogElement;

  public constructor(private readonly handlers: SettingsDialogHandlers) {
    const element = document.querySelector('#settings-dialog');
    if (!(element instanceof HTMLDialogElement)) {
      throw new Error('Missing required element: #settings-dialog');
    }
    this.dialog = element;
    this.dialog.addEventListener('click', (event) => {
      if (event.target === this.dialog) {
        this.close();
      }
    });
  }

  public open(settings: AppSettings): void {
    this.render(settings);
    if (!this.dialog.open) {
      this.dialog.showModal();
    }
  }

  public syncIfOpen(settings: AppSettings): void {
    if (this.dialog.open) {
      this.render(settings);
    }
  }

  public close(): void {
    if (this.dialog.open) {
      this.dialog.close();
    }
  }

  private render(settings: AppSettings): void {
    this.dialog.replaceChildren();

    const header = document.createElement('div');
    header.className = 'modal__header';

    const title = document.createElement('h2');
    title.id = 'settings-title';
    title.className = 'modal__title';
    title.textContent = 'Paramètres';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'icon-btn';
    closeBtn.setAttribute('aria-label', 'Fermer');
    closeBtn.textContent = '✕';
    closeBtn.addEventListener('click', () => this.close());

    header.append(title, closeBtn);

    const body = document.createElement('div');
    body.className = 'modal__body';

    body.appendChild(this.renderSourcesSection(settings.icsSources, settings.palette.primary));
    body.appendChild(this.renderGeneralForm(settings));

    this.dialog.append(header, body);
  }

  private renderSourcesSection(
    sources: readonly IcsSource[],
    defaultPrimaryColor: string,
  ): HTMLElement {
    const section = document.createElement('section');
    section.className = 'form-grid';

    const heading = document.createElement('h3');
    heading.className = 'section-heading';
    heading.textContent = `Agendas .ics (${sources.length})`;
    section.appendChild(heading);

    if (sources.length > 0) {
      const list = document.createElement('ul');
      list.className = 'sources-list';

      for (const source of sources) {
        list.appendChild(this.renderSourceItem(source, defaultPrimaryColor));
      }
      section.appendChild(list);
    }

    const addForm = document.createElement('form');
    addForm.className = 'inline-add-box';

    const row = document.createElement('div');
    row.className = 'form-row';

    const labelField = document.createElement('div');
    labelField.className = 'field';
    const labelLbl = document.createElement('label');
    labelLbl.className = 'field__label';
    labelLbl.htmlFor = 'new-ics-label';
    labelLbl.textContent = 'Nom de l’agenda';
    const labelInput = document.createElement('input');
    labelInput.id = 'new-ics-label';
    labelInput.type = 'text';
    labelInput.className = 'field__input';
    labelInput.placeholder = 'Ex. L3 Info · Groupe 2';
    labelField.append(labelLbl, labelInput);

    const colorField = document.createElement('div');
    colorField.className = 'field';
    const colorLbl = document.createElement('label');
    colorLbl.className = 'field__label';
    colorLbl.htmlFor = 'new-ics-color';
    colorLbl.textContent = 'Couleur du flux';
    const colorInput = document.createElement('input');
    colorInput.id = 'new-ics-color';
    colorInput.type = 'color';
    colorInput.className = 'field__color';
    colorInput.value = defaultPrimaryColor;
    colorField.append(colorLbl, colorInput);

    row.append(labelField, colorField);

    const urlField = document.createElement('div');
    urlField.className = 'field';
    const urlLbl = document.createElement('label');
    urlLbl.className = 'field__label';
    urlLbl.htmlFor = 'new-ics-url';
    urlLbl.textContent = 'URL du fichier .ics';
    const urlInput = document.createElement('input');
    urlInput.id = 'new-ics-url';
    urlInput.type = 'url';
    urlInput.className = 'field__input';
    urlInput.placeholder = 'https://ent.univ.fr/.../export.ics';
    urlInput.required = true;
    urlField.append(urlLbl, urlInput);

    const addBtn = document.createElement('button');
    addBtn.type = 'submit';
    addBtn.className = 'btn btn--primary';
    addBtn.textContent = 'Ajouter ce flux .ics';

    addForm.append(row, urlField, addBtn);
    addForm.addEventListener('submit', (event) => {
      event.preventDefault();
      if (urlInput.value.trim().length > 0) {
        this.handlers.onAddSource(labelInput.value, urlInput.value, colorInput.value);
      }
    });

    section.appendChild(addForm);
    return section;
  }

  private renderSourceItem(source: IcsSource, defaultPrimaryColor: string): HTMLLIElement {
    const item = document.createElement('li');
    item.className = 'source-item';

    const toggleLabel = document.createElement('label');
    toggleLabel.className = 'switch';
    toggleLabel.title = source.enabled ? 'Désactiver ce flux' : 'Activer ce flux';

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.className = 'switch__input';
    checkbox.checked = source.enabled;
    checkbox.setAttribute('aria-label', `Activer ${source.label}`);
    checkbox.addEventListener('change', () => {
      this.handlers.onToggleSource(source.id, checkbox.checked);
    });

    const track = document.createElement('span');
    track.className = 'switch__track';
    toggleLabel.append(checkbox, track);

    const info = document.createElement('div');
    info.className = 'source-item__info';

    const labelRow = document.createElement('span');
    labelRow.className = 'source-item__label';

    const dot = document.createElement('span');
    dot.className = 'source-item__dot';
    dot.style.backgroundColor = source.color ?? defaultPrimaryColor;

    const labelText = document.createElement('span');
    labelText.textContent = source.label;

    labelRow.append(dot, labelText);

    const urlSpan = document.createElement('span');
    urlSpan.className = 'source-item__url';
    urlSpan.textContent = source.url;

    info.append(labelRow, urlSpan);

    const controls = document.createElement('div');
    controls.className = 'source-item__controls';

    const deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.className = 'btn btn--ghost btn--sm';
    deleteBtn.setAttribute('aria-label', `Supprimer ${source.label}`);
    deleteBtn.textContent = 'Supprimer';
    deleteBtn.addEventListener('click', () => this.handlers.onRemoveSource(source.id));

    controls.appendChild(deleteBtn);
    item.append(toggleLabel, info, controls);
    return item;
  }

  private renderGeneralForm(settings: AppSettings): HTMLFormElement {
    const form = document.createElement('form');
    form.className = 'form-grid';

    const networkHeading = document.createElement('h3');
    networkHeading.className = 'section-heading';
    networkHeading.textContent = 'Réseau & affichage';

    const proxyField = document.createElement('div');
    proxyField.className = 'field';
    const proxyLabel = document.createElement('label');
    proxyLabel.className = 'field__label';
    proxyLabel.htmlFor = 'settings-proxy';
    proxyLabel.textContent = 'URL du proxy CORS (Cloudflare Worker)';
    const proxyInput = document.createElement('input');
    proxyInput.id = 'settings-proxy';
    proxyInput.type = 'url';
    proxyInput.className = 'field__input';
    proxyInput.placeholder = 'https://ics-proxy.ton-domaine.workers.dev';
    proxyInput.value = settings.proxyBaseUrl;
    proxyField.append(proxyLabel, proxyInput);

    const weeksField = document.createElement('div');
    weeksField.className = 'field';
    const weeksLabel = document.createElement('label');
    weeksLabel.className = 'field__label';
    weeksLabel.htmlFor = 'settings-weeks';
    weeksLabel.textContent = 'Nombre de semaines à afficher';
    const weeksInput = document.createElement('input');
    weeksInput.id = 'settings-weeks';
    weeksInput.type = 'number';
    weeksInput.min = '1';
    weeksInput.max = '26';
    weeksInput.className = 'field__input';
    weeksInput.value = String(settings.weeksToDisplay);
    weeksField.append(weeksLabel, weeksInput);

    const themeHeading = document.createElement('h3');
    themeHeading.className = 'section-heading';
    themeHeading.textContent = 'Apparence';

    const colorsRow = document.createElement('div');
    colorsRow.className = 'form-row';

    const primaryPicker = this.createColorField('theme-primary', 'Principale', settings.palette.primary);
    const secondaryPicker = this.createColorField('theme-secondary', 'Secondaire', settings.palette.secondary);
    const notePicker = this.createColorField('theme-note', 'Indicateur note', settings.palette.noteIndicator);
    colorsRow.append(primaryPicker.field, secondaryPicker.field, notePicker.field);

    const darkModeLabel = document.createElement('label');
    darkModeLabel.className = 'switch';

    const darkModeInput = document.createElement('input');
    darkModeInput.type = 'checkbox';
    darkModeInput.className = 'switch__input';
    darkModeInput.checked = settings.palette.darkMode;

    const darkModeTrack = document.createElement('span');
    darkModeTrack.className = 'switch__track';

    const darkModeText = document.createElement('span');
    darkModeText.textContent = 'Mode sombre';
    darkModeLabel.append(darkModeInput, darkModeTrack, darkModeText);

    const footer = document.createElement('div');
    footer.className = 'modal__footer';

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'btn btn--ghost';
    cancelBtn.textContent = 'Fermer';
    cancelBtn.addEventListener('click', () => this.close());

    const saveBtn = document.createElement('button');
    saveBtn.type = 'submit';
    saveBtn.className = 'btn btn--primary';
    saveBtn.textContent = 'Appliquer';

    footer.append(cancelBtn, saveBtn);
    form.append(
      networkHeading,
      proxyField,
      weeksField,
      themeHeading,
      colorsRow,
      darkModeLabel,
      footer,
    );

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const parsedWeeks = Number(weeksInput.value);
      const weeks = Number.isFinite(parsedWeeks) ? parsedWeeks : settings.weeksToDisplay;
      this.handlers.onSaveGeneral(proxyInput.value, weeks, {
        primary: primaryPicker.input.value,
        secondary: secondaryPicker.input.value,
        noteIndicator: notePicker.input.value,
        darkMode: darkModeInput.checked,
      });
      this.close();
    });

    return form;
  }

  private createColorField(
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

    const wrap = document.createElement('div');
    wrap.className = 'field__color-wrap';

    const input = document.createElement('input');
    input.id = id;
    input.type = 'color';
    input.className = 'field__color';
    input.value = value;

    const hexDisplay = document.createElement('span');
    hexDisplay.textContent = value;
    input.addEventListener('input', () => {
      hexDisplay.textContent = input.value;
    });

    wrap.append(input, hexDisplay);
    field.append(label, wrap);
    return { field, input };
  }
}