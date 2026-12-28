import { IcsFetcher } from './services/IcsFetcher.js';
import { IcsParser } from './services/IcsParser.js';
import { StorageRepository } from './services/StorageRepository.js';
import { ThemeManager } from './services/ThemeManager.js';
import { AgendaStore } from './state/AgendaStore.js';
import { AgendaListView } from './ui/AgendaListView.js';
import { AppShellView } from './ui/AppShellView.js';
import { CustomEventDialog } from './ui/CustomEventDialog.js';
import { EventDetailDialog } from './ui/EventDetailDialog.js';
import { SettingsDialog } from './ui/SettingsDialog.js';

function bootstrap(): void {
  const repository = new StorageRepository();
  const fetcher = new IcsFetcher();
  const parser = new IcsParser();
  const themeManager = new ThemeManager();
  const store = new AgendaStore(repository, fetcher, parser, themeManager);

  const customEventDialog = new CustomEventDialog({
    onSave: (draft) => store.saveCustomEvent(draft),
  });

  const eventDetailDialog = new EventDetailDialog({
    onAddNote: (eventUid, content) => store.addNote(eventUid, content),
    onDeleteNote: (noteId) => store.deleteNote(noteId),
    onEditCustomEvent: (event) => customEventDialog.open(event, store.getState().settings.palette.secondary),
    onDeleteCustomEvent: (uid) => store.deleteCustomEvent(uid),
  });

  const settingsDialog = new SettingsDialog({
    onAddSource: (label, url, color) => {
      void store.addIcsSource(label, url, color);
    },
    onToggleSource: (sourceId, enabled) => {
      void store.toggleIcsSource(sourceId, enabled);
    },
    onRemoveSource: (sourceId) => store.removeIcsSource(sourceId),
    onSaveGeneral: (proxyBaseUrl, weeksToDisplay, palette) => {
      const previousProxy = store.getState().settings.proxyBaseUrl;
      store.updateGeneralSettings(proxyBaseUrl, weeksToDisplay, palette);
      if (previousProxy !== proxyBaseUrl.trim()) {
        void store.syncAllActiveSources();
      }
    },
  });

  const appShellView = new AppShellView({
    onSync: () => {
      void store.syncAllActiveSources();
    },
    onOpenSettings: () => settingsDialog.open(store.getState().settings),
    onAddCustomEvent: () => customEventDialog.open(null, store.getState().settings.palette.secondary),
  });

  const agendaListView = new AgendaListView({
    onSelectEvent: (event) => eventDetailDialog.open(event, store.getState()),
    onOpenSettings: () => settingsDialog.open(store.getState().settings),
  });

  store.subscribe((state) => {
    appShellView.render(state);
    agendaListView.render(state);
    eventDetailDialog.syncWithState(state);
    settingsDialog.syncIfOpen(state.settings);
  });

  void store.syncAllActiveSources();
}

bootstrap();