export type AccentColor = "red" | "blue" | "green" | "yellow";

export type SectionItem = {
  no: string;
  title: string;
  body: string;
};

export type Section = {
  id: string;
  no: string;
  label: string;
  accent: AccentColor;
  /** Short voxel headline rendered inside the 3D world */
  worldHeadline: string;
  /** Large statement shown in the reader / pinned card */
  statement: string;
  body: string;
  items?: SectionItem[];
};

export const SECTIONS: Section[] = [
  {
    id: "statement",
    no: "01",
    label: "Statement",
    accent: "red",
    worldHeadline: "OWN THE HOURS",
    statement: "Own the hours.",
    body:
      "Time isn't managed — it's played. Block Time turns your calendar into a world you control: every meeting a block, every block in its place. Share one link, and the right people land in the right slots. Dream. Book. Live.",
  },
  {
    id: "system",
    no: "02",
    label: "System",
    accent: "blue",
    worldHeadline: "BLOCKS FALL INTO PLACE",
    statement: "The system plays itself.",
    body:
      "Behind one booking link runs a machine built from small, reliable pieces — availability, buffers, timezones, reminders — each one a block that always lands where it should.",
    items: [
      {
        no: "01",
        title: "Share your link",
        body: "One URL that always knows when you're free. Embed it, send it, route it.",
      },
      {
        no: "02",
        title: "Slots become solid",
        body: "Invitees pick a time; double-bookings are impossible by construction.",
      },
      {
        no: "03",
        title: "Calendars stay in sync",
        body: "Google, Outlook, Apple — two-way and real-time, conflicts checked at the source.",
      },
      {
        no: "04",
        title: "Reminders run on rails",
        body: "Email and SMS depart on schedule, like a train timetable you never have to read.",
      },
    ],
  },
  {
    id: "principles",
    no: "03",
    label: "Principles",
    accent: "yellow",
    worldHeadline: "PLAY FAIR WITH TIME",
    statement: "Four rules of play.",
    body: "Every feature we ship is checked against four principles. If it breaks one, it doesn't ship.",
    items: [
      {
        no: "01",
        title: "The calendar is sacred",
        body: "Your time defaults to you. A scheduling tool must defend it, not auction it.",
      },
      {
        no: "02",
        title: "No double-bookings. Ever.",
        body: "A slot, once filled, is solid — like a block. Physics, not policy.",
      },
      {
        no: "03",
        title: "Every timezone is local",
        body: "9am means their 9am. The math is our job, never yours.",
      },
      {
        no: "04",
        title: "Play fair with attention",
        body: "No dark patterns, no noise. Scheduling should feel like a game you win together.",
      },
    ],
  },
  {
    id: "about",
    no: "04",
    label: "About",
    accent: "green",
    worldHeadline: "PRESS START",
    statement: "Built in the open.",
    body:
      "Block Time is scheduling infrastructure for people and teams — MIT-licensed to the core, self-hostable, and yours to shape. No license keys, no locked floors. Press start whenever you're ready.",
    items: [
      {
        no: "01",
        title: "Booking",
        body: "Links, embeds and routing forms for individuals who live by their calendar.",
      },
      {
        no: "02",
        title: "Teams",
        body: "Shared event types and fair distribution for groups that book together.",
      },
      {
        no: "03",
        title: "API",
        body: "Every block is addressable. Build scheduling into your own product.",
      },
    ],
  },
];

export const BRAND = {
  name: "Block Time",
  wordmark: ["BLOCK", "TIME"],
  tagline: "Scheduling infrastructure",
  since: "Since 2026",
  contact: "hello@blocktime.app",
};
