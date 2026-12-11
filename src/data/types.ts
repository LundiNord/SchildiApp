export type Id = string;

export type Tutor = {
  id: Id;
  name: string;
  /** e.g. "Informatik Master" — free text */
  study?: string;
};

/** Day index within the O-Phase week, 0 = Monday … 5 = Saturday. */
export type DayIndex = 0 | 1 | 2 | 3 | 4 | 5;

export type OEvent = {
  id: Id;
  day: DayIndex;
  /** "HH:MM", optional because some programme points have no fixed time */
  start?: string;
  end?: string;
  title: string;
  location?: string;
  /** Link to the venue on a map (OpenStreetMap) */
  mapUrl?: string;
  notes?: string;
  /** Tutors responsible for running this event */
  leadIds: Id[];
};

export type Task = {
  id: Id;
  title: string;
  /** Optional link to the event the task belongs to */
  eventId?: Id;
  assigneeIds: Id[];
  done: boolean;
  createdAt: number;
};

export type Announcement = {
  id: Id;
  text: string;
  createdAt: number;
  authorId?: Id;
  pinned?: boolean;
};

export type Role = 'ersti' | 'tutor';

export type OPhaseState = {
  version: 1;
  tutors: Tutor[];
  events: OEvent[];
  tasks: Task[];
  announcements: Announcement[];
  /** Device-only settings: keep these local when a shared backend is added */
  role?: Role;
  /** The tutor using this device, for "Meine Aufgaben" */
  meId?: Id;
};

export const DAY_NAMES = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'] as const;
