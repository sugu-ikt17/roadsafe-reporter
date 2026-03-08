import { useState, useEffect, useCallback } from 'react';
import { Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom';
import { Header, BottomNav, PageWrapper } from './components/Layout';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import HomePage from './pages/HomePage';
import ReportPage from './pages/ReportPage';
import MapPage from './pages/MapPage';
import MyReportsPage from './pages/MyReportsPage';
import ProfilePage from './pages/ProfilePage';
import NotificationsPage from './pages/NotificationsPage';
import { User, Report } from './types';
import {
  getCurrentUser,
  setCurrentUser,
  getUserReports,
  getUnreadCount,
  seedData,
} from './store';
import { supabase } from './supabaseClient';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [userReports, setUserReports] = useState<Report[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [authLoading, setAuthLoading] = useState(true);

  const navigate = useNavigate();
  const location = useLocation();
  const page = location.pathname.substring(1) || 'home';

  // Initialize auth
  useEffect(() => {
    const init = async () => {
      try {
        await seedData();
      } catch (err) {
        console.warn('seedData failed, continuing:', err);
      }
      const savedUser = getCurrentUser();
      if (savedUser) setUser(savedUser);
      setAuthLoading(false);
    };
    init();
  }, []);

  // Fetch user-specific data (reports for profile, unread count for bell badge)
  const refreshUserData = useCallback(async () => {
    if (!user) return;
    try {
      const [uReports, uCount] = await Promise.all([
        getUserReports(user.user_id),
        getUnreadCount(user.user_id),
      ]);
      setUserReports(uReports);
      setUnreadCount(uCount);
    } catch (err) {
      console.error('Error refreshing user data:', err);
    }
  }, [user]);

  useEffect(() => {
    refreshUserData();
  }, [refreshUserData]);

  // Real-time: refresh notification badge when notifications table changes
  useEffect(() => {
    if (!user) return;
    const channel = supabase
      .channel(`app_notifications_${user.user_id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${user.user_id}`,
        },
        async () => {
          const count = await getUnreadCount(user.user_id);
          setUnreadCount(count);
        }
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [user]);

  const handleLogin = (loggedInUser: User) => {
    setUser(loggedInUser);
    setCurrentUser(loggedInUser);
    navigate('/');
  };

  const handleLogout = () => {
    setCurrentUser(null);
    setUser(null);
    navigate('/login');
  };

  if (authLoading) {
    return (
      <div className="h-full flex items-center justify-center bg-gradient-to-br from-primary-500 to-primary-700">
        <div className="text-center text-white">
          <div className="w-16 h-16 border-4 border-white/30 border-t-white rounded-full animate-spin mx-auto mb-4" />
          <p className="font-medium">Loading...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="h-full flex flex-col overflow-hidden">
        <Routes>
          <Route path="/register" element={<RegisterPage onRegister={handleLogin} />} />
          <Route path="*" element={<LoginPage onLogin={handleLogin} />} />
        </Routes>
      </div>
    );
  }

  const pageTitles: Record<string, string> = {
    home: 'RoadSafe Reporter',
    report: 'Report Hazard',
    map: 'Hazard Map',
    'my-reports': 'My Reports',
    profile: 'Profile',
    notifications: 'Notifications',
  };

  const showBack = ['report', 'notifications'].includes(page);

  return (
    <div className="h-full flex flex-col overflow-hidden bg-gray-50 max-w-lg mx-auto shadow-2xl">
      <Header
        title={pageTitles[page] || 'RoadSafe Reporter'}
        showBack={showBack}
        onBack={() => navigate(-1)}
        rightAction={
          page === 'home' ? (
            <button
              onClick={() => navigate('/notifications')}
              className="relative p-2 rounded-lg hover:bg-white/20 transition-colors"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
                <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
              </svg>
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 bg-red-500 text-white text-[10px] font-bold rounded-full min-w-[18px] h-[18px] flex items-center justify-center px-1 shadow-md">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>
          ) : undefined
        }
      />

      <main className="flex-1 flex flex-col overflow-hidden">
        <Routes>
          <Route path="/" element={<PageWrapper><HomePage userName={user.name} userId={user.user_id} /></PageWrapper>} />
          <Route path="/report" element={<PageWrapper><ReportPage userId={user.user_id} onReportSubmitted={refreshUserData} /></PageWrapper>} />
          <Route path="/map" element={<MapPage />} />
          <Route path="/my-reports" element={<PageWrapper><MyReportsPage userId={user.user_id} onRefresh={refreshUserData} /></PageWrapper>} />
          <Route path="/profile" element={<PageWrapper><ProfilePage user={user} reports={userReports} onLogout={handleLogout} onUserUpdate={(updatedUser) => setUser(updatedUser)} /></PageWrapper>} />
          <Route path="/notifications" element={<PageWrapper><NotificationsPage userId={user.user_id} onUnreadCountChange={setUnreadCount} /></PageWrapper>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>

      <BottomNav notificationCount={unreadCount} />
    </div>
  );
}
