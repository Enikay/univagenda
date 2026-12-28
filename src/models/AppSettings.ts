export interface IcsSource {
  readonly id: string;
  readonly label: string;
  readonly url: string;
  readonly enabled: boolean;
  readonly color: string | null;
}

export interface ThemePalette {
  readonly primary: string;
  readonly secondary: string;
  readonly noteIndicator: string;
  readonly darkMode: boolean;
}

export interface AppSettings {
  readonly icsSources: readonly IcsSource[];
  readonly proxyBaseUrl: string;
  readonly weeksToDisplay: number;
  readonly palette: ThemePalette;
}

export const DEFAULT_PALETTE: ThemePalette = {
  primary: '#1976d2',
  secondary: '#ff6f00',
  noteIndicator: '#e53935',
  darkMode: false,
};

export const DEFAULT_SETTINGS: AppSettings = {
  icsSources: [],
  proxyBaseUrl: '',
  weeksToDisplay: 4,
  palette: DEFAULT_PALETTE,
};