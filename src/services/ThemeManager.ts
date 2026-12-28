import type { ThemePalette } from '../models/AppSettings.js';

export class ThemeManager {
  public apply(palette: ThemePalette): void {
    const root = document.documentElement;
    root.dataset['theme'] = palette.darkMode ? 'dark' : 'light';

    root.style.setProperty('--color-primary', palette.primary);
    root.style.setProperty('--color-on-primary', this.computeContrastColor(palette.primary));
    root.style.setProperty('--color-secondary', palette.secondary);
    root.style.setProperty('--color-on-secondary', this.computeContrastColor(palette.secondary));
    root.style.setProperty('--color-note-indicator', palette.noteIndicator);

    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta instanceof HTMLMetaElement) {
      themeMeta.content = palette.primary;
    }
  }

  private computeContrastColor(hex: string): string {
    const clean = hex.replace('#', '');
    const red = this.linearizeChannel(parseInt(clean.slice(0, 2), 16) / 255);
    const green = this.linearizeChannel(parseInt(clean.slice(2, 4), 16) / 255);
    const blue = this.linearizeChannel(parseInt(clean.slice(4, 6), 16) / 255);
    const luminance = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
    return luminance > 0.42 ? '#111827' : '#ffffff';
  }

  private linearizeChannel(channel: number): number {
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  }
}