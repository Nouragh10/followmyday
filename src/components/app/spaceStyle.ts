import { BookOpen, Briefcase, Dumbbell, Folder, Heart, Home, Moon, Plane, Sparkles } from "lucide-react";

export const SPACE_ICON: Record<string, React.ElementType> = {
  folder: Folder, "book-open": BookOpen, dumbbell: Dumbbell, heart: Heart, briefcase: Briefcase, plane: Plane, sparkles: Sparkles, home: Home, moon: Moon,
};
export const SPACE_BG: Record<string, string> = {
  peach: "bg-peach text-terracotta-dark", lavender: "bg-lavender text-lavender-ink", sage: "bg-sage text-sage-ink",
  blush: "bg-blush text-blush-ink", sand: "bg-sand text-sand-ink",
};
