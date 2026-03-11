export interface User {
  user_id: string;
  name: string;
  email: string;
  phone: string;
  password: string;
  created_at: string;
}

export type HazardType = 'pothole' | 'broken_road' | 'waterlogging' | 'debris' | 'accident';

export type ReportStatus = 'Pending' | 'In Progress' | 'Fixed';

export interface Report {
  id: string;
  user_id: string;
  image_url: string | null;
  hazard_type: HazardType;
  description: string;
  latitude: number;
  longitude: number;
  status: ReportStatus;
  created_at: string;
  ai_detected?: string;
  ai_severity?: string;
  ai_confidence?: number;
}

export interface AppNotification {
  id: string;
  user_id: string;
  report_id: string;
  message: string;
  read: boolean;
  created_at: string;
}

export type Page =
  | 'home'
  | 'report'
  | 'map'
  | 'my-reports'
  | 'profile'
  | 'login'
  | 'register'
  | 'notifications'
  | 'report-detail';

export const HAZARD_TYPES: { value: HazardType; label: string; color: string; emoji: string }[] = [
  { value: 'pothole', label: 'Pothole', color: '#ef4444', emoji: '🕳️' },
  { value: 'broken_road', label: 'Broken Road', color: '#f97316', emoji: '🚧' },
  { value: 'waterlogging', label: 'Waterlogging', color: '#3b82f6', emoji: '🌊' },
  { value: 'debris', label: 'Debris', color: '#a855f7', emoji: '🪨' },
  { value: 'accident', label: 'Accident', color: '#dc2626', emoji: '⚠️' },
];

export const STATUS_CONFIG: Record<ReportStatus, { color: string; bg: string; text: string }> = {
  'Pending': { color: '#eab308', bg: 'bg-yellow-100', text: 'text-yellow-800' },
  'In Progress': { color: '#3b82f6', bg: 'bg-blue-100', text: 'text-blue-800' },
  'Fixed': { color: '#22c55e', bg: 'bg-green-100', text: 'text-green-800' },
};

export function getHazardConfig(type: HazardType) {
  return HAZARD_TYPES.find(h => h.value === type) || HAZARD_TYPES[0];
}
