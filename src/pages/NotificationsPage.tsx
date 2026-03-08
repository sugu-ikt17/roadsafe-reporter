import { useState, useEffect, useCallback } from 'react';
import {
  Bell,
  BellOff,
  CheckCheck,
  Clock,
  ChevronRight,
  Loader2,
} from 'lucide-react';
import { AppNotification } from '../types';
import {
  getNotifications,
  getUnreadCount,
  markNotificationRead,
  markAllNotificationsRead,
} from '../store';
import { supabase } from '../supabaseClient';

interface Props {
  userId: string;
  onUnreadCountChange: (count: number) => void;
}

export default function NotificationsPage({ userId, onUnreadCountChange }: Props) {
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [markingAll, setMarkingAll] = useState(false);

  const unreadCount = notifications.filter(n => !n.read).length;

  const fetchNotifications = useCallback(async () => {
    try {
      const data = await getNotifications(userId);
      setNotifications(data);
      const count = await getUnreadCount(userId);
      onUnreadCountChange(count);
    } catch (err) {
      console.error('Error fetching notifications:', err);
    } finally {
      setLoading(false);
    }
  }, [userId, onUnreadCountChange]);

  useEffect(() => {
    fetchNotifications();

    // Real-time subscription for notifications table
    const channel = supabase
      .channel(`notifications_${userId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${userId}`,
        },
        () => {
          fetchNotifications();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [fetchNotifications, userId]);

  const handleReadOne = async (id: string) => {
    // Optimistic update
    setNotifications(prev =>
      prev.map(n => (n.id === id ? { ...n, read: true } : n))
    );
    onUnreadCountChange(Math.max(0, unreadCount - 1));
    await markNotificationRead(id);
  };

  const handleReadAll = async () => {
    setMarkingAll(true);
    try {
      // Optimistic update
      setNotifications(prev => prev.map(n => ({ ...n, read: true })));
      onUnreadCountChange(0);
      await markAllNotificationsRead(userId);
    } finally {
      setMarkingAll(false);
    }
  };

  const getTimeAgo = (ts: string) => {
    const diff = Date.now() - new Date(ts).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'Just now';
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    const days = Math.floor(hrs / 24);
    return `${days}d ago`;
  };

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="text-center">
          <Loader2 size={32} className="animate-spin text-primary-500 mx-auto mb-2" />
          <p className="text-sm text-gray-500">Loading notifications...</p>
        </div>
      </div>
    );
  }

  if (notifications.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
        <div className="w-20 h-20 bg-gray-100 rounded-full flex items-center justify-center mb-4">
          <BellOff size={36} className="text-gray-400" />
        </div>
        <h2 className="text-lg font-bold text-gray-800 mb-1">No Notifications</h2>
        <p className="text-gray-500 text-sm max-w-xs">
          You'll receive notifications here when your report status changes.
        </p>
      </div>
    );
  }

  return (
    <div className="p-4 pb-6">
      {/* Header Actions */}
      {unreadCount > 0 && (
        <div className="flex items-center justify-between mb-4 px-1">
          <span className="text-sm text-gray-500">
            <span className="font-semibold text-primary-600">{unreadCount}</span> unread
          </span>
          <button
            onClick={handleReadAll}
            disabled={markingAll}
            className="text-xs text-primary-600 font-semibold flex items-center gap-1.5 px-3 py-1.5 bg-primary-50 rounded-lg hover:bg-primary-100 transition disabled:opacity-50"
          >
            {markingAll ? <Loader2 size={12} className="animate-spin" /> : <CheckCheck size={14} />}
            Mark all read
          </button>
        </div>
      )}

      {/* Notification List */}
      <div className="space-y-2.5">
        {notifications.map(notification => (
          <button
            key={notification.id}
            onClick={() => !notification.read && handleReadOne(notification.id)}
            className={`w-full text-left p-4 rounded-2xl transition-all flex items-start gap-3 ${
              notification.read
                ? 'bg-white border border-gray-100'
                : 'bg-primary-50 border border-primary-200 shadow-sm'
            }`}
          >
            {/* Icon */}
            <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
              notification.read ? 'bg-gray-100' : 'bg-primary-100'
            }`}>
              <Bell size={18} className={notification.read ? 'text-gray-400' : 'text-primary-600'} />
            </div>

            {/* Content */}
            <div className="flex-1 min-w-0">
              <p className={`text-sm leading-snug ${
                notification.read ? 'text-gray-600' : 'text-gray-800 font-medium'
              }`}>
                {notification.message}
              </p>
              <div className="flex items-center gap-1 mt-1.5">
                <Clock size={11} className="text-gray-400" />
                <span className="text-xs text-gray-400">{getTimeAgo(notification.created_at)}</span>
              </div>
            </div>

            {/* Unread dot / read chevron */}
            {!notification.read ? (
              <div className="w-2.5 h-2.5 bg-primary-500 rounded-full shrink-0 mt-2 animate-pulse" />
            ) : (
              <ChevronRight size={16} className="text-gray-300 shrink-0 mt-1" />
            )}
          </button>
        ))}
      </div>
    </div>
  );
}
