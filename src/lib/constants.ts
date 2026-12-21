import type { Visibility } from "./types";

/** Category → pastel styling. Study = lavender, fitness = sage, personal = pink. */
export const CATEGORIES = [
  { id: "study", label: "Study", bg: "bg-lavender", ink: "text-lavender-ink", dot: "bg-lavender-ink", border: "border-[#D9D0EC]" },
  { id: "fitness", label: "Fitness", bg: "bg-sage", ink: "text-sage-ink", dot: "bg-sage-ink", border: "border-[#CCDDC3]" },
  { id: "personal", label: "Personal", bg: "bg-blush", ink: "text-blush-ink", dot: "bg-blush-ink", border: "border-[#F0CCD2]" },
  { id: "work", label: "Work", bg: "bg-peach", ink: "text-terracotta-dark", dot: "bg-terracotta", border: "border-[#EBC7B2]" },
  { id: "wellness", label: "Wellness", bg: "bg-sand", ink: "text-sand-ink", dot: "bg-sand-ink", border: "border-[#E6D5B5]" },
  { id: "travel", label: "Travel", bg: "bg-[#E3EEF0]", ink: "text-[#4E7480]", dot: "bg-[#4E7480]", border: "border-[#CADEE2]" },
] as const;
export type CategoryId = (typeof CATEGORIES)[number]["id"];
export const categoryStyle = (id?: string | null) => CATEGORIES.find((c) => c.id === id) ?? CATEGORIES[2];

export const VISIBILITY_OPTIONS: { id: Visibility; label: string; hint: string }[] = [
  { id: "only_me", label: "Only me", hint: "Private to you" },
  { id: "selected_friends", label: "Selected friends", hint: "People you choose" },
  { id: "all_friends", label: "All friends", hint: "Your friends can see this" },
  { id: "public", label: "Public", hint: "Anyone, including Discover" },
];

export const SPACE_COLORS = ["peach", "lavender", "sage", "blush", "sand"] as const;
export const SPACE_ICONS = ["folder", "book-open", "dumbbell", "heart", "briefcase", "plane", "sparkles", "home", "moon"] as const;

export const INTERESTS = ["Productivity", "University", "Career", "Fitness", "Wellness", "Personal Development",
  "Travel", "Finance", "Morning Routines", "Weekly Resets", "Ramadan Planning", "Reading", "Creativity", "Mindfulness"];

export const PRODUCTIVITY_GOALS = ["Build consistent habits", "Study more effectively", "Get fit", "Land a job",
  "Manage my time better", "Reduce stress", "Read more", "Save money", "Plan trips", "Stay accountable with friends"];

export const ENCOURAGEMENTS = ["👏", "🔥", "💪", "🌱", "✨", "❤️"];
