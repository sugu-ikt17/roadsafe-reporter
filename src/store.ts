import { User, Report, AppNotification, ReportStatus } from './types';
import { supabase } from './supabaseClient';

const CURRENT_USER_KEY = 'roadsafe_current_user';

// ─── Users ───────────────────────────────────────────────
export async function getUsers(): Promise<User[]> {
  const { data, error } = await supabase
    .from('users')
    .select('*');
  
  if (error) throw error;
  return data || [];
}

export async function registerUser(data: { name: string; email: string; phone: string; password: string }): Promise<User> {
  const { data: existingUser } = await supabase
    .from('users')
    .select('email')
    .eq('email', data.email)
    .single();

  if (existingUser) {
    throw new Error('An account with this email already exists');
  }

  const { data: newUser, error } = await supabase
    .from('users')
    .insert([{ ...data, created_at: new Date().toISOString() }])
    .select()
    .single();

  if (error) throw error;
  return newUser;
}

export async function loginUser(email: string, password: string): Promise<User> {
  const { data: user, error } = await supabase
    .from('users')
    .select('*')
    .eq('email', email)
    .eq('password', password)
    .single();

  if (error || !user) throw new Error('Invalid email or password');
  
  setCurrentUser(user);
  return user;
}

export async function updateUser(userId: string, updates: Partial<Pick<User, 'name' | 'phone'>>): Promise<User> {
  const { data: user, error } = await supabase
    .from('users')
    .update(updates)
    .eq('user_id', userId)
    .select()
    .single();

  if (error) throw error;
  setCurrentUser(user);
  return user;
}

export function setCurrentUser(user: User | null): void {
  if (user) {
    localStorage.setItem(CURRENT_USER_KEY, JSON.stringify(user));
  } else {
    localStorage.removeItem(CURRENT_USER_KEY);
  }
}

export function getCurrentUser(): User | null {
  const data = localStorage.getItem(CURRENT_USER_KEY);
  return data ? JSON.parse(data) : null;
}

// ─── Reports ─────────────────────────────────────────────
export async function getReports(): Promise<Report[]> {
  const { data, error } = await supabase
    .from('pothole_reports')
    .select('*')
    .order('created_at', { ascending: false });
  
  if (error) throw error;
  return data || [];
}

export async function uploadImage(file: File): Promise<string> {
  const fileExt = file.name.split('.').pop();
  const fileName = `${Math.random().toString(36).substring(2)}_${Date.now()}.${fileExt}`;
  const filePath = `reports/${fileName}`;

  const { error: uploadError } = await supabase.storage
    .from('potholes') // Assuming bucket name is 'potholes'
    .upload(filePath, file);

  if (uploadError) throw uploadError;

  const { data } = supabase.storage
    .from('potholes')
    .getPublicUrl(filePath);

  return data.publicUrl;
}

export async function addReport(report: Omit<Report, 'id' | 'status' | 'created_at'> & { ai_detected?: string; ai_severity?: string; ai_confidence?: number }): Promise<Report> {
  const { data: newReport, error } = await supabase
    .from('pothole_reports')
    .insert([{
      user_id: report.user_id,
      image_url: report.image_url,
      hazard_type: report.hazard_type,
      description: report.description,
      latitude: report.latitude,
      longitude: report.longitude,
      status: 'Pending',
      created_at: new Date().toISOString(),
      ai_detected: report.ai_detected || null,
      ai_severity: report.ai_severity || null,
      ai_confidence: report.ai_confidence || null,
    }])
    .select()
    .single();

  if (error) throw error;
  return newReport;
}

export async function getUserReports(userId: string): Promise<Report[]> {
  const { data, error } = await supabase
    .from('pothole_reports')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) throw error;
  return data || [];
}

export async function updateReportStatus(reportId: string, status: ReportStatus, userId: string): Promise<void> {
  const { data: report, error: fetchError } = await supabase
    .from('pothole_reports')
    .select('*')
    .eq('id', reportId)
    .single();

  if (fetchError || !report) return;

  const oldStatus = report.status;
  
  const { error: updateError } = await supabase
    .from('pothole_reports')
    .update({ status })
    .eq('id', reportId);

  if (updateError) throw updateError;

  if (oldStatus !== status) {
    await addNotification({
      user_id: userId,
      report_id: reportId,
      message: `Your ${report.hazard_type.replace('_', ' ')} report status changed from "${oldStatus}" to "${status}"`,
    });
  }
}

export async function deleteReport(reportId: string): Promise<void> {
  const { error } = await supabase
    .from('pothole_reports')
    .delete()
    .eq('id', reportId);
  
  if (error) throw error;
}

// ─── Notifications ───────────────────────────────────────
export async function getNotifications(userId: string): Promise<AppNotification[]> {
  const { data, error } = await supabase
    .from('notifications')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) throw error;
  return data || [];
}

export async function getUnreadCount(userId: string): Promise<number> {
  const { count, error } = await supabase
    .from('notifications')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('read', false);

  if (error) throw error;
  return count || 0;
}

export async function addNotification(data: { user_id: string; report_id: string; message: string }): Promise<void> {
  const { error } = await supabase
    .from('notifications')
    .insert([{
      ...data,
      read: false,
      created_at: new Date().toISOString(),
    }]);

  if (error) throw error;
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  const { error } = await supabase
    .from('notifications')
    .update({ read: true })
    .eq('id', notificationId);

  if (error) throw error;
}

export async function markAllNotificationsRead(userId: string): Promise<void> {
  const { error } = await supabase
    .from('notifications')
    .update({ read: true })
    .eq('user_id', userId);

  if (error) throw error;
}

// ─── Seed Data ───────────────────────────────────────────
export async function seedData(): Promise<void> {
  try {
    const reports = await getReports();
    if (reports.length > 0) return;

    const sampleReports = [
      {
        user_id: '__demo__',
        image_url: null,
        hazard_type: 'pothole',
        description: 'Large pothole approximately 2 feet wide on the main road near central park. Very dangerous for two-wheelers.',
        latitude: 28.6139,
        longitude: 77.2090,
        status: 'Pending',
        created_at: new Date(Date.now() - 86400000).toISOString(),
      },
      {
        user_id: '__demo__',
        image_url: null,
        hazard_type: 'waterlogging',
        description: 'Severe waterlogging after recent rains. Water level is knee-deep, blocking entire road.',
        latitude: 28.6200,
        longitude: 77.2150,
        status: 'In Progress',
        created_at: new Date(Date.now() - 172800000).toISOString(),
      },
    ];

    const { error } = await supabase.from('pothole_reports').insert(sampleReports);
    if (error) console.warn('Seed data skipped:', error.message);
  } catch (err) {
    console.warn('seedData failed (non-fatal):', err);
  }
}
