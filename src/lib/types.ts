export type Visibility = "only_me" | "selected_friends" | "all_friends" | "public";
export type TaskStatus = "todo" | "done" | "archived";
export type Priority = "low" | "medium" | "high";

export interface Recurrence {
  freq: "daily" | "weekly" | "monthly";
  interval?: number;
  byweekday?: number[]; // 0 = Sunday
  until?: string | null; // yyyy-mm-dd
  exdates?: string[]; // single days removed from the series (yyyy-mm-dd)
}

export interface Profile {
  id: string;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
  cover_url: string | null;
  bio: string | null;
  interests: string[];
  productivity_goals: string[];
  planner_layout: "timeline" | "list" | "board";
  default_visibility: Visibility;
  section_visibility: Record<string, Visibility>;
  theme: string;
  language: string;
  plan: "free" | "plus";
  onboarded_at: string | null;
  created_at: string;
}

export type MiniProfile = Pick<Profile, "id" | "username" | "display_name" | "avatar_url">;

export interface Space {
  id: string;
  owner_id: string;
  name: string;
  icon: string;
  color: string;
  cover_url: string | null;
  visibility: Visibility;
  position: number;
}

export interface Subtask { id: string; task_id: string; title: string; done: boolean; position: number }

export interface Task {
  id: string;
  owner_id: string;
  space_id: string | null;
  goal_id: string | null;
  title: string;
  description: string | null;
  date: string | null;
  start_time: string | null;
  end_time: string | null;
  priority: Priority;
  category: string;
  color: string | null;
  recurrence: Recurrence | null;
  reminders: { minutes_before: number }[];
  visibility: Visibility;
  status: TaskStatus;
  completed_at: string | null;
  position: number;
  shared_activity_id: string | null;
  created_at: string;
  subtasks?: Subtask[];
}

export interface EventItem {
  id: string;
  owner_id: string;
  space_id: string | null;
  title: string;
  description: string | null;
  location: string | null;
  starts_at: string;
  ends_at: string;
  all_day: boolean;
  category: string;
  color: string | null;
  recurrence: Recurrence | null;
  reminders: { minutes_before: number }[];
  visibility: Visibility;
  shared_activity_id: string | null;
}

export interface Note {
  id: string; owner_id: string; space_id: string | null; date: string | null;
  title: string | null; body: string; pinned: boolean; visibility: Visibility; updated_at: string;
}

export interface Habit {
  id: string; owner_id: string; space_id: string | null; goal_id: string | null; name: string; icon: string;
  color: string; frequency: "daily" | "weekly"; target_per_week: number; reminder_time: string | null;
  visibility: Visibility; archived: boolean; position: number;
}
export interface HabitLog { habit_id: string; date: string }

export interface Milestone { id: string; goal_id: string; title: string; done: boolean; position: number }
export interface Goal {
  id: string; owner_id: string; space_id: string | null; title: string; description: string | null;
  category: string; target_date: string | null; cover_url: string | null; icon: string;
  goal_type: "milestone" | "numeric" | "recurring"; target_value: number | null; current_value: number;
  unit: string | null; visibility: Visibility; completed_at: string | null; archived: boolean;
  milestones?: Milestone[];
}

export interface Friendship {
  id: string; requester_id: string; addressee_id: string; status: "pending" | "accepted" | "declined"; created_at: string;
}

export interface FeedItem {
  id: string; actor_id: string; verb: string; object_type: string; object_id: string; summary: string;
  visibility: Visibility; created_at: string; actor?: MiniProfile;
}

export interface NotificationItem {
  id: string; user_id: string; type: string; actor_id: string | null; object_type: string | null;
  object_id: string | null; title: string; body: string | null; read_at: string | null; created_at: string;
  actor?: MiniProfile | null;
}
