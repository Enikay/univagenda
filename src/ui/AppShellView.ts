import type { AgendaState } from '../state/AgendaStore.js';

export interface AppShellHandlers {
  readonly onSync: () => void;
  readonly onOpenSettings: () => void;
  readonly onAddCustomEvent: () => void;
}

export class AppShellView {
  private readonly syncButton: HTMLButtonElement;
  private readonly settingsButton: HTMLButtonElement;
  private readonly fabButton: HTMLButtonElement;
  private readonly statusBanner: HTMLDivElement;

  public constructor(handlers: AppShellHandlers) {
    this.syncButton = this.requireElement('#app-bar-sync-btn', HTMLButtonElement);
    this.settingsButton = this.requireElement('#app-bar-settings-btn', HTMLButtonElement);
    this.fabButton = this.requireElement('#fab-add-event', HTMLButtonElement);
    this.statusBanner = this.requireElement('#app-status-banner', HTMLDivElement);

    this.syncButton.addEventListener('click', handlers.onSync);
    this.settingsButton.addEventListener('click', handlers.onOpenSettings);
    this.fabButton.addEventListener('click', handlers.onAddCustomEvent);
  }

  public render(state: AgendaState): void {
    this.syncButton.disabled = state.isLoading;
    this.syncButton.classList.toggle('icon-btn--spinning', state.isLoading);

    if (state.errorMessage !== null) {
      this.statusBanner.hidden = false;
      this.statusBanner.classList.add('status-banner--error');
      this.statusBanner.textContent = state.errorMessage;
    } else if (state.isLoading) {
      this.statusBanner.hidden = false;
      this.statusBanner.classList.remove('status-banner--error');
      this.statusBanner.textContent = 'Synchronisation des agendas en cours…';
    } else {
      this.statusBanner.hidden = true;
      this.statusBanner.textContent = '';
    }
  }

  private requireElement<T extends Element>(selector: string, ctor: new () => T): T {
    const element = document.querySelector(selector);
    if (!(element instanceof ctor)) {
      throw new Error(`Missing required element: ${selector}`);
    }
    return element;
  }
}