import type { IcsEvent } from '../models/AgendaEvent.js';
import type { IcsSource } from '../models/AppSettings.js';

interface RawProperty {
  readonly name: string;
  readonly params: ReadonlyMap<string, string>;
  readonly value: string;
}

export class IcsParser {
  public parse(rawIcs: string, source: IcsSource): readonly IcsEvent[] {
    const unfoldedLines = this.unfoldLines(rawIcs);
    const events: IcsEvent[] = [];

    let insideEvent = false;
    let currentFields: Map<string, RawProperty> = new Map();

    for (const line of unfoldedLines) {
      if (line === 'BEGIN:VEVENT') {
        insideEvent = true;
        currentFields = new Map();
      } else if (line === 'END:VEVENT' && insideEvent) {
        const parsed = this.buildEvent(currentFields, source);
        if (parsed !== null) {
          events.push(parsed);
        }
        insideEvent = false;
      } else if (insideEvent && line.length > 0) {
        const prop = this.parseLine(line);
        if (prop !== null) {
          currentFields.set(prop.name, prop);
        }
      }
    }

    return events;
  }

  private unfoldLines(rawIcs: string): readonly string[] {
    const normalized = rawIcs.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    const rawLines = normalized.split('\n');
    const result: string[] = [];

    for (const rawLine of rawLines) {
      if ((rawLine.startsWith(' ') || rawLine.startsWith('\t')) && result.length > 0) {
        const lastIndex = result.length - 1;
        const previous = result[lastIndex] ?? '';
        result[lastIndex] = previous + rawLine.slice(1);
      } else {
        result.push(rawLine);
      }
    }

    return result;
  }

  private parseLine(line: string): RawProperty | null {
    const colonIndex = this.findUnquotedColon(line);
    if (colonIndex <= 0) {
      return null;
    }

    const leftPart = line.slice(0, colonIndex);
    const value = line.slice(colonIndex + 1);
    const segments = leftPart.split(';');
    const rawName = segments[0];

    if (rawName === undefined || rawName.trim().length === 0) {
      return null;
    }

    const params = new Map<string, string>();
    for (let index = 1; index < segments.length; index += 1) {
      const segment = segments[index];
      if (segment !== undefined) {
        const eqIndex = segment.indexOf('=');
        if (eqIndex > 0) {
          const key = segment.slice(0, eqIndex).trim().toUpperCase();
          const val = segment.slice(eqIndex + 1).trim().replace(/^"|"$/g, '');
          params.set(key, val);
        }
      }
    }

    return {
      name: rawName.trim().toUpperCase(),
      params,
      value,
    };
  }

  private findUnquotedColon(line: string): number {
    let inQuotes = false;
    let foundIndex = -1;

    for (let index = 0; index < line.length && foundIndex === -1; index += 1) {
      const char = line[index];
      if (char === '"') {
        inQuotes = !inQuotes;
      } else if (char === ':' && !inQuotes) {
        foundIndex = index;
      }
    }

    return foundIndex;
  }

  private buildEvent(fields: ReadonlyMap<string, RawProperty>, source: IcsSource): IcsEvent | null {
    const dtStartProp = fields.get('DTSTART');
    if (dtStartProp === undefined) {
      return null;
    }

    const start = this.parseDate(dtStartProp);
    if (start === null) {
      return null;
    }

    const dtEndProp = fields.get('DTEND');
    const parsedEnd = dtEndProp !== undefined ? this.parseDate(dtEndProp) : null;
    const isAllDay = dtStartProp.params.get('VALUE') === 'DATE' || dtStartProp.value.length === 8;
    const fallbackDurationMs = isAllDay ? 24 * 60 * 60 * 1000 : 60 * 60 * 1000;
    const end = parsedEnd !== null && parsedEnd.getTime() >= start.getTime()
      ? parsedEnd
      : new Date(start.getTime() + fallbackDurationMs);

    const title = this.unescapeText(fields.get('SUMMARY')?.value ?? 'Sans titre').trim() || 'Sans titre';
    const location = this.unescapeText(fields.get('LOCATION')?.value ?? '').trim();
    const description = this.unescapeText(fields.get('DESCRIPTION')?.value ?? '').trim();

    const rawUid = fields.get('UID')?.value.trim() ?? '';
    const stableKey = rawUid.length > 0
      ? rawUid
      : `${start.getTime()}-${end.getTime()}-${title.toLowerCase()}`;

    return {
      uid: `${source.id}::${stableKey}`,
      source: 'ics',
      sourceId: source.id,
      sourceLabel: source.label,
      title,
      start,
      end,
      location,
      description,
      color: source.color,
    };
  }

  private parseDate(prop: RawProperty): Date | null {
    const raw = prop.value.trim();
    const dateOnlyMatch = /^(\d{4})(\d{2})(\d{2})$/.exec(raw);
    if (dateOnlyMatch !== null) {
      const year = Number(dateOnlyMatch[1]);
      const month = Number(dateOnlyMatch[2]);
      const day = Number(dateOnlyMatch[3]);
      return new Date(year, month - 1, day, 0, 0, 0, 0);
    }

    const dateTimeMatch = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z)?$/.exec(raw);
    if (dateTimeMatch === null) {
      return null;
    }

    const year = Number(dateTimeMatch[1]);
    const month = Number(dateTimeMatch[2]);
    const day = Number(dateTimeMatch[3]);
    const hour = Number(dateTimeMatch[4]);
    const minute = Number(dateTimeMatch[5]);
    const second = Number(dateTimeMatch[6]);
    const isUtc = dateTimeMatch[7] === 'Z';

    if (isUtc) {
      return new Date(Date.UTC(year, month - 1, day, hour, minute, second));
    }

    const tzid = prop.params.get('TZID');
    if (tzid !== undefined && tzid.length > 0) {
      return this.parseZonedWallTime(year, month, day, hour, minute, second, tzid);
    }

    return new Date(year, month - 1, day, hour, minute, second, 0);
  }

  private parseZonedWallTime(
    year: number,
    month: number,
    day: number,
    hour: number,
    minute: number,
    second: number,
    tzid: string,
  ): Date {
    try {
      const utcGuess = Date.UTC(year, month - 1, day, hour, minute, second);
      const formatter = new Intl.DateTimeFormat('en-US', {
        timeZone: tzid,
        hourCycle: 'h23',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      const parts = formatter.formatToParts(new Date(utcGuess));
      const partMap = new Map<string, number>();
      for (const part of parts) {
        if (part.type !== 'literal') {
          partMap.set(part.type, Number(part.value));
        }
      }

      const tzYear = partMap.get('year') ?? year;
      const tzMonth = partMap.get('month') ?? month;
      const tzDay = partMap.get('day') ?? day;
      const tzHour = partMap.get('hour') ?? hour;
      const tzMinute = partMap.get('minute') ?? minute;
      const tzSecond = partMap.get('second') ?? second;

      const tzAsUtc = Date.UTC(tzYear, tzMonth - 1, tzDay, tzHour, tzMinute, tzSecond);
      const offsetMs = tzAsUtc - utcGuess;
      return new Date(utcGuess - offsetMs);
    } catch {
      return new Date(year, month - 1, day, hour, minute, second, 0);
    }
  }

  private unescapeText(text: string): string {
    return text.replace(/\\([nN,;\\])/g, (_match, escaped: string) => {
      if (escaped === 'n' || escaped === 'N') {
        return '\n';
      }
      return escaped;
    });
  }
}