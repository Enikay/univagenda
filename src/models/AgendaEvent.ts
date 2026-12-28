export interface BaseEvent {
  readonly uid: string;
  readonly title: string;
  readonly start: Date;
  readonly end: Date;
  readonly location: string;
  readonly description: string;
}

export interface IcsEvent extends BaseEvent {
  readonly source: 'ics';
  readonly sourceId: string;
  readonly sourceLabel: string;
  readonly color: string | null;
}

export interface CustomEvent extends BaseEvent {
  readonly source: 'custom';
  readonly color: string;
}

export type AgendaEvent = IcsEvent | CustomEvent;

export interface CustomEventDraft {
  readonly uid?: string;
  readonly title: string;
  readonly start: Date;
  readonly end: Date;
  readonly location: string;
  readonly description: string;
  readonly color: string;
}