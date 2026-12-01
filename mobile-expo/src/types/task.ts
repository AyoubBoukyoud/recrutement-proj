export type TaskCategory = 'language' | 'documents' | 'culture' | 'admin' | 'other';
export type TaskAssignmentStatus = 'assigned' | 'completed' | 'skipped';

/** One preparation activity, as described in the catalogue. */
export type Task = {
  id: number;
  title: string;
  description: string | null;
  category: TaskCategory;
  estimated_minutes: number;
};

export type TaskAssignment = {
  id: number;
  task_id: number;
  assigned_for: string;
  status: TaskAssignmentStatus;
  completed_at: string | null;
  minutes_spent: number | null;
  candidate_note: string | null;
  /** Feedback an administrator left on this piece of work. */
  admin_feedback: string | null;
  /** Still open, and its day has passed. */
  is_overdue: boolean;
  task: Task | null;
};

/**
 * "Am I keeping up?" — `completion_rate` is null when nothing has ever been
 * assigned, which is not the same as having done none of it.
 */
export type Engagement = {
  assigned: number;
  completed: number;
  completion_rate: number | null;
  overdue: number;
  minutes_last_7_days: number;
  daily_target_minutes: number;
  streak_days: number;
  active_today: boolean;
  last_activity_on: string | null;
};

export type DailyTasks = {
  today: TaskAssignment[];
  overdue: TaskAssignment[];
  upcoming: TaskAssignment[];
  recently_completed: TaskAssignment[];
  engagement: Engagement;
};
