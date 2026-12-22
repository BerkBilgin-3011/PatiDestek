export type Role = "volunteer" | "moderator" | "admin" | "super_admin";

export type PermissionKey =
  | "can_view_users"
  | "can_assign_tasks"
  | "can_review_tasks"
  | "can_manage_levels"
  | "can_manage_users"
  | "can_manage_feeding_points"
  | "can_review_reports";

export type Permissions = Record<PermissionKey, boolean>;

export type CurrentUser = {
  id: number;
  full_name: string;
  email: string;
  role: Role;
  trust_level: number;
  is_verified: boolean;
  avatar: string;
};

export type FeedingPoint = {
  id: number;
  animal_type: string;
  need_type: string;
  status: string;
  approximate_latitude: number;
  approximate_longitude: number;
  exact_latitude?: number | null;
  exact_longitude?: number | null;
  description?: string | null;
  photo_url?: string | null;
  claimed_by_me?: boolean;
  is_mine?: boolean;
  can_reopen?: boolean;
  nest_count?: number;
  distance_km?: number | null;
  created_at?: string | null;
};

export type AssignedTask = {
  id: number;
  title: string;
  description: string;
  task_type: string;
  location_name: string | null;
  latitude: number | null;
  longitude: number | null;
  priority: string;
  status: string;
  due_date: string | null;
  assigned_to: number;
  assigned_to_name: string | null;
  assigned_by_name: string | null;
  completion_note: string | null;
  review_note: string | null;
  created_at: string;
  completed_at: string | null;
};

export type EarnedBadge = { code: string; title: string; icon: string; tier: number; earned_at: string };

export type Campaign = {
  id: number; title: string; description: string; task_type: string; location_name: string | null;
  latitude: number | null; longitude: number | null; priority: string; due_date: string | null; capacity: number | null;
  status: "draft" | "published" | "closed"; created_by_name: string | null; created_at: string; published_at: string | null;
  participants: number; is_full: boolean; is_expired: boolean; my_status: string | null; can_join: boolean;
};

export type Emergency = {
  id: number; incident_type: string; animal_type: string; description: string; urgency: string; status: string;
  location_name: string | null; latitude: number; longitude: number; is_exact: boolean; has_photo: boolean;
  reporter_name: string | null; responder_id: number | null; responder_name: string | null;
  is_mine: boolean; is_responder: boolean; created_at: string;
};

export type EmergencyDetail = Emergency & {
  can_manage: boolean;
  history: { id: number; action: string; note: string; actor_name: string; created_at: string }[];
};

export type AppUser = {
  id: number;
  full_name: string;
  email: string;
  role: Role;
  trust_level: number;
  is_verified: boolean;
  is_active: boolean;
  avatar: string;
  created_at: string;
  completed_feedings: number;
  points: number;
  volunteer_level: string;
  badges: EarnedBadge[];
  pending_assigned_tasks: number;
  completed_assigned_tasks: number;
};

export type RouteName =
  | "home" | "map" | "tasks" | "notifications" | "profile" | "management"
  | "createPoint" | "createTask" | "manageTasks" | "users" | "userDetail"
  | "reports" | "managePoints" | "stats" | "permissions"
  | "emergency" | "emergencyForm" | "emergencyDetail" | "manageEmergencies"
  | "campaign" | "manageCampaigns" | "rewards" | "support" | "manageSupport" | "account";

export type Navigate = (name: RouteName, params?: { id?: number }, options?: { replace?: boolean }) => void;
