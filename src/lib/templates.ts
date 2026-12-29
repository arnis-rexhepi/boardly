import type { BoardBackground, LabelColor } from "./constants";

export const TEMPLATE_KEYS = ["blank", "sprint", "content", "hiring"] as const;
export type TemplateKey = (typeof TEMPLATE_KEYS)[number];

type TemplateCard = {
  title: string;
  labels?: string[];
  /** Days from today; negative means overdue. */
  dueInDays?: number;
  checklist?: { title: string; items: string[] };
};

export type BoardTemplate = {
  key: TemplateKey;
  name: string;
  description: string;
  background: BoardBackground;
  labels: { name: string; color: LabelColor }[];
  lists: { title: string; cards: TemplateCard[] }[];
};

/** Starting points offered when creating a board. Everything here is editable afterwards. */
export const TEMPLATES: Record<TemplateKey, BoardTemplate> = {
  blank: {
    key: "blank",
    name: "Blank board",
    description: "Three empty lists. Shape it however you like.",
    background: "slate",
    labels: [
      { name: "", color: "green" },
      { name: "", color: "yellow" },
      { name: "", color: "orange" },
      { name: "", color: "red" },
      { name: "", color: "purple" },
      { name: "", color: "blue" },
    ],
    lists: [
      { title: "To do", cards: [] },
      { title: "Doing", cards: [] },
      { title: "Done", cards: [] },
    ],
  },
  sprint: {
    key: "sprint",
    name: "Sprint",
    description: "Plan a two-week sprint from backlog to shipped.",
    background: "ocean",
    labels: [
      { name: "Bug", color: "red" },
      { name: "Feature", color: "blue" },
      { name: "Chore", color: "gray" },
      { name: "Design", color: "purple" },
      { name: "Blocked", color: "orange" },
    ],
    lists: [
      {
        title: "Backlog",
        cards: [
          { title: "Audit slow database queries on the reports page", labels: ["Chore"] },
          { title: "Dark mode for the settings screens", labels: ["Feature", "Design"] },
        ],
      },
      {
        title: "To do",
        cards: [
          {
            title: "Password reset email links expire too early",
            labels: ["Bug"],
            dueInDays: 3,
          },
          {
            title: "Export reports as CSV",
            labels: ["Feature"],
            dueInDays: 6,
            checklist: {
              title: "Definition of done",
              items: ["API endpoint", "Download button", "Tests", "Docs updated"],
            },
          },
        ],
      },
      {
        title: "In progress",
        cards: [{ title: "Onboarding checklist redesign", labels: ["Design"], dueInDays: 2 }],
      },
      { title: "In review", cards: [] },
      { title: "Done", cards: [{ title: "Upgrade the CI runners", labels: ["Chore"] }] },
    ],
  },
  content: {
    key: "content",
    name: "Content calendar",
    description: "Move posts from idea to published across channels.",
    background: "clay",
    labels: [
      { name: "Blog", color: "green" },
      { name: "Newsletter", color: "yellow" },
      { name: "Social", color: "sky" },
      { name: "Video", color: "pink" },
    ],
    lists: [
      {
        title: "Ideas",
        cards: [
          { title: "Customer story: how a 4-person team plans launches", labels: ["Blog"] },
          { title: "Behind the scenes of our release week", labels: ["Video"] },
        ],
      },
      {
        title: "Drafting",
        cards: [{ title: "Monthly product update", labels: ["Newsletter"], dueInDays: 5 }],
      },
      {
        title: "Editing",
        cards: [
          {
            title: "Ten keyboard shortcuts worth learning",
            labels: ["Blog", "Social"],
            dueInDays: 2,
            checklist: { title: "Before publishing", items: ["Proofread", "Cover image", "SEO title"] },
          },
        ],
      },
      { title: "Scheduled", cards: [] },
      { title: "Published", cards: [] },
    ],
  },
  hiring: {
    key: "hiring",
    name: "Hiring",
    description: "Track candidates from application to offer.",
    background: "moss",
    labels: [
      { name: "Engineering", color: "blue" },
      { name: "Design", color: "purple" },
      { name: "Sales", color: "green" },
      { name: "Referral", color: "yellow" },
    ],
    lists: [
      {
        title: "Applied",
        cards: [
          { title: "Senior frontend engineer — candidate A", labels: ["Engineering"] },
          { title: "Product designer — candidate B", labels: ["Design", "Referral"] },
        ],
      },
      {
        title: "Phone screen",
        cards: [
          {
            title: "Account executive — candidate C",
            labels: ["Sales"],
            dueInDays: 1,
            checklist: { title: "Screen", items: ["Send calendar invite", "Share role brief", "Write notes"] },
          },
        ],
      },
      { title: "Interviews", cards: [] },
      { title: "Offer", cards: [] },
      { title: "Hired", cards: [] },
    ],
  },
};
