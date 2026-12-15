export type Id = string;

export type Tutor = {
  id: Id;
  name: string;
  /** Admins are tutors with extra rights (see AccountRole) */
  role?: AccountRole;
  /** When the account was created; known for accounts loaded from the server */
  createdAt?: number;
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
  /** German text, always there */
  text: string;
  /** Optional English version, shown when the app is in English */
  textEn?: string;
  createdAt: number;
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

/**
 * How a ticket was paid: cash to a tutor, card on the O-Phase card reader (Viva.com, to the
 * Fachschaft's bank account), or PayPal to the admins' PayPal account (confirmed by an admin)
 */
export type PaymentMethod = 'cash' | 'card' | 'paypal';

/** One person's ticket for an offer, paid in cash or by card at a tutor. */
export type Ticket = {
  id: Id;
  offerId: Id;
  /** Linked Ersti account, when the ticket was sold through the app */
  userId?: Id;
  holderName: string;
  /** Short code shown on the Ersti's ticket and in its QR code */
  code: string;
  paid: boolean;
  /** Reserved by the Ersti to pay with PayPal, with the code as the note (set by the server) */
  paypal?: boolean;
  /** Unpaid PayPal reservations: when the server cancels it (ms) */
  paypalUntil?: number;
  /** Set on paid tickets; tickets paid before card payments existed count as cash */
  method?: PaymentMethod;
  /** Amount paid, recorded by the server at payment time (the offer's price then) */
  paidCents?: number;
  /** Name of the tutor who took the money, kept even if their account is deleted */
  collectorName?: string;
  /** Tutor who took the money, for settling up afterwards */
  collectedBy?: Id;
  paidAt?: number;
  checkedIn: boolean;
  createdAt: number;
};

/**
 * An account's role, set by the sign-up code (or by a superuser). It also decides which view the
 * app shows. Admins are tutors who also manage ticket offers and prices.
 */
export type AccountRole = 'ersti' | 'tutor' | 'admin';

/** Tutors and admins: everything tutors may do */
export const isStaff = (role?: AccountRole) => role === 'tutor' || role === 'admin';

/**
 * - broadcast ("Infos"): everyone reads, only tutors and admins write
 * - open ("Alle"): everyone reads and writes
 * - group: members only, managed by whoever created it
 * - direct: two people
 * - trust ("Vertrauensperson"): an Ersti and every admin, confidential; one per Ersti
 */
export type ChatKind = 'broadcast' | 'open' | 'group' | 'direct' | 'trust';

export type Chat = {
  id: Id;
  kind: ChatKind;
  /** Empty for direct chats, which show the other person's name */
  name: string;
  /** Empty for broadcast and open chats, which everyone is in */
  memberIds: Id[];
  createdBy?: Id;
  createdAt: number;
};

export type ChatMessage = {
  id: Id;
  chatId: Id;
  text: string;
  authorId: Id;
  authorName: string;
  authorIsTutor: boolean;
  createdAt: number;
};

/**
 * An emoji reaction on a chat message: from an app account (userId) or, through the Matrix
 * bridge, from someone on Matrix, Discord or Signal (only senderName).
 */
export type Reaction = { id: Id; messageId: Id; key: string; userId?: Id; senderName: string };

/** Logged-in account */
export type AuthUser = {
  id: Id;
  name: string;
  email: string;
  role: AccountRole;
  /** Secret part of the personal QR code: proves to the server that someone scanned it in person */
  qrCode?: string;
};

/** A registered Ersti, visible to tutors so they can link tickets */
export type Ersti = {
  id: Id;
  name: string;
  createdAt?: number;
  /** Secret part of their personal QR code; only loaded for tutors/admins (ticket check) */
  qrCode?: string;
};

/** Voluntary answers an Ersti gives on first opening the app; only admins see them. */
export type AlcoholChoice = 'yes' | 'no' | 'unknown';
export type DietChoice = 'all' | 'vegetarian' | 'vegan' | 'unknown';

export type Preferences = {
  id: Id;
  userId: Id;
  alcohol: AlcoholChoice;
  diet: DietChoice;
  note: string;
  updatedAt: number;
};

/** A poll in a chat, started by a tutor or admin. Votes are anonymous: only totals are shared. */
export type Poll = {
  id: Id;
  /** The chat it was started in; empty for a news poll */
  chatId: Id;
  /** The news post it belongs to, instead of a chat */
  announcementId?: Id;
  question: string;
  options: string[];
  /** Votes per option, counted by the server */
  counts: number[];
  voters: number;
  closed: boolean;
  createdBy?: Id;
  createdAt: number;
};

/** The logged-in account's own vote; nobody else's votes can be read. */
export type PollVote = { id: Id; pollId: Id; option: number };

/**
 * Something a tutor bought for the O-Phase with their own money ("Auslage"), e.g. Brötchen for the
 * breakfast. Tutors see their own, admins see all and mark them as reimbursed.
 */
export type Expense = {
  id: Id;
  /** Who paid; empty once that account is deleted (payerName stays) */
  userId?: Id;
  payerName: string;
  title: string;
  shop?: string;
  amountCents: number;
  /** Day of purchase, as YYYY-MM-DD */
  date: string;
  eventId?: Id;
  note?: string;
  /** File name of the receipt photo on the server; open it with expenseReceiptUrl */
  receipt?: string;
  reimbursed: boolean;
  reimbursedAt?: number;
  reimbursedByName?: string;
  createdAt: number;
};

export type OPhaseState = {
  tutors: Tutor[];
  events: OEvent[];
  tasks: Task[];
  announcements: Announcement[];
  ticketOffers: TicketOffer[];
  tickets: Ticket[];
  chats: Chat[];
  messages: ChatMessage[];
  /** Erstis this account may see: all of them for tutors, people sharing a group for Erstis */
  erstis: Ersti[];
  /** The Ersti's own answers, or everyone's for admins */
  preferences: Preferences[];
  /** False until the preferences arrived, so "none yet" isn't mistaken for "not loaded" */
  preferencesLoaded: boolean;
  polls: Poll[];
  /** Own votes only */
  pollVotes: PollVote[];
  /** Staff only: own expenses, or everyone's for admins */
  expenses: Expense[];
  /** Reactions on the messages of the chats this account can see */
  reactions: Reaction[];
  /** Per chat: whether older messages than the loaded ones exist (unknown = not loaded yet) */
  messageHasMore: Record<Id, boolean>;
  /** True once the first message pages arrived */
  messagesLoaded: boolean;
};


