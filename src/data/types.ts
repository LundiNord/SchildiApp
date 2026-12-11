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
  /** Order within the plan (server mode) */
  sort?: number;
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
  /** Shown to Erstis, who can't look up tutor accounts */
  authorName?: string;
  pinned?: boolean;
};

/** Something Erstis pay for up front, e.g. the O-Phase fee or bouldering. */
export type TicketOffer = {
  id: Id;
  title: string;
  /** Price in euro cents */
  priceCents: number;
  eventId?: Id;
  /** Optional maximum number of tickets */
  capacity?: number;
  createdAt: number;
};

/** One person's ticket for an offer. Money is collected in cash by a tutor. */
export type Ticket = {
  id: Id;
  offerId: Id;
  /** Linked Ersti account, when the ticket was sold through the app */
  userId?: Id;
  holderName: string;
  /** Short code shown on the Ersti's ticket and in its QR code */
  code: string;
  paid: boolean;
  /** Tutor who took the cash, for settling up afterwards */
  collectedBy?: Id;
  paidAt?: number;
  checkedIn: boolean;
  createdAt: number;
};

export type Role = 'ersti' | 'tutor';

export type ChatMessage = {
  id: Id;
  text: string;
  authorId: Id;
  authorName: string;
  authorIsTutor: boolean;
  createdAt: number;
};

/** Logged-in account (server mode only) */
export type AuthUser = { id: Id; name: string; email: string; role: Role };

/** A registered Ersti, visible to tutors so they can link tickets */
export type Ersti = { id: Id; name: string };

export type OPhaseState = {
  version: 1;
  tutors: Tutor[];
  events: OEvent[];
  tasks: Task[];
  announcements: Announcement[];
  ticketOffers: TicketOffer[];
  tickets: Ticket[];
  messages: ChatMessage[];
  erstis: Ersti[];
  /** Device-only settings: keep these local when a shared backend is added */
  role?: Role;
  /** The tutor using this device, for "Meine Aufgaben" */
  meId?: Id;
};

export const DAY_NAMES = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'] as const;
