import { useNavigate } from 'react-router-dom';
import { useEffect, useState, useCallback } from 'react';
import {
  Camera,
  MapPin,
  FileText,
  User as UserIcon,
  AlertTriangle,
  TrendingUp,
  Clock,
  CheckCircle2,
  Loader2,
  ChevronRight,
} from 'lucide-react';
import { Report, ReportStatus } from '../types';
import { getReports, getUserReports } from '../store';
import { supabase } from '../supabaseClient';

interface Props {
  userName: string;
  userId: string;
}

export default function HomePage({ userName, userId }: Props) {
  const navigate = useNavigate();
  const [reports, setReports] = useState<Report[]>([]);
  const [userReports, setUserReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(async () => {
    try {
      const [all, mine] = await Promise.all([getReports(), getUserReports(userId)]);
      setReports(all);
      setUserReports(mine);
    } catch (err) {
      console.error('Error fetching home data:', err);
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    fetchData();

    // Real-time: refresh stats and recent reports when pothole_reports changes
    const channel = supabase
      .channel('home_realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'pothole_reports' },
        () => {
          fetchData();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [fetchData]);

  const totalReports = reports.length;
  const pendingCount = reports.filter(r => r.status === 'Pending').length;
  const inProgressCount = reports.filter(r => r.status === 'In Progress').length;
  const fixedCount = reports.filter(r => r.status === 'Fixed').length;
  const myCount = userReports.length;
  const recentReports = reports.slice(0, 3);

  const getTimeAgo = (timestamp: string) => {
    const diff = Date.now() - new Date(timestamp).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    const days = Math.floor(hrs / 24);
    return `${days}d ago`;
  };

  const statusIcon = (status: ReportStatus) => {
    switch (status) {
      case 'Pending': return <Clock size={14} className="text-yellow-600" />;
      case 'In Progress': return <Loader2 size={14} className="text-blue-600" />;
      case 'Fixed': return <CheckCircle2 size={14} className="text-green-600" />;
    }
  };

  return (
    <div className="p-4 pb-6 space-y-5">
      {/* Greeting */}
      <div className="bg-gradient-to-r from-primary-500 to-primary-600 rounded-2xl p-5 text-white shadow-lg shadow-primary-500/20">
        <p className="text-primary-100 text-sm font-medium">Welcome back,</p>
        <h2 className="text-2xl font-bold mt-0.5">{userName} 👋</h2>
        <p className="text-primary-100 text-sm mt-2">Help make our roads safer for everyone</p>
      </div>

      {/* Quick Actions */}
      <div>
        <h3 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-3">Quick Actions</h3>
        <div className="grid grid-cols-2 gap-3">
          <button
            onClick={() => navigate('/report')}
            className="bg-gradient-to-br from-red-500 to-red-600 text-white rounded-2xl p-4 flex flex-col items-center gap-2.5 shadow-lg shadow-red-500/20 active:scale-95 transition-transform"
          >
            <div className="w-12 h-12 bg-white/20 rounded-xl flex items-center justify-center">
              <Camera size={24} />
            </div>
            <span className="font-semibold text-sm">Report Hazard</span>
          </button>

          <button
            onClick={() => navigate('/map')}
            className="bg-gradient-to-br from-blue-500 to-blue-600 text-white rounded-2xl p-4 flex flex-col items-center gap-2.5 shadow-lg shadow-blue-500/20 active:scale-95 transition-transform"
          >
            <div className="w-12 h-12 bg-white/20 rounded-xl flex items-center justify-center">
              <MapPin size={24} />
            </div>
            <span className="font-semibold text-sm">View Map</span>
          </button>

          <button
            onClick={() => navigate('/my-reports')}
            className="bg-gradient-to-br from-purple-500 to-purple-600 text-white rounded-2xl p-4 flex flex-col items-center gap-2.5 shadow-lg shadow-purple-500/20 active:scale-95 transition-transform"
          >
            <div className="w-12 h-12 bg-white/20 rounded-xl flex items-center justify-center">
              <FileText size={24} />
            </div>
            <span className="font-semibold text-sm">My Reports</span>
          </button>

          <button
            onClick={() => navigate('/profile')}
            className="bg-gradient-to-br from-emerald-500 to-emerald-600 text-white rounded-2xl p-4 flex flex-col items-center gap-2.5 shadow-lg shadow-emerald-500/20 active:scale-95 transition-transform"
          >
            <div className="w-12 h-12 bg-white/20 rounded-xl flex items-center justify-center">
              <UserIcon size={24} />
            </div>
            <span className="font-semibold text-sm">Profile</span>
          </button>
        </div>
      </div>

      {/* Statistics */}
      <div>
        <h3 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-3 flex items-center gap-2">
          <TrendingUp size={14} />
          {loading ? 'Loading Stats...' : 'Statistics'}
        </h3>
        <div className="grid grid-cols-4 gap-2">
          <div className="bg-white rounded-xl p-3 text-center shadow-sm border border-gray-100">
            <div className={`text-2xl font-bold text-gray-800 ${loading ? 'animate-pulse' : ''}`}>
              {loading ? '—' : totalReports}
            </div>
            <div className="text-[10px] text-gray-500 font-medium mt-0.5">Total</div>
          </div>
          <div className="bg-white rounded-xl p-3 text-center shadow-sm border border-gray-100">
            <div className={`text-2xl font-bold text-yellow-600 ${loading ? 'animate-pulse' : ''}`}>
              {loading ? '—' : pendingCount}
            </div>
            <div className="text-[10px] text-gray-500 font-medium mt-0.5">Pending</div>
          </div>
          <div className="bg-white rounded-xl p-3 text-center shadow-sm border border-gray-100">
            <div className={`text-2xl font-bold text-blue-600 ${loading ? 'animate-pulse' : ''}`}>
              {loading ? '—' : inProgressCount}
            </div>
            <div className="text-[10px] text-gray-500 font-medium mt-0.5">Active</div>
          </div>
          <div className="bg-white rounded-xl p-3 text-center shadow-sm border border-gray-100">
            <div className={`text-2xl font-bold text-green-600 ${loading ? 'animate-pulse' : ''}`}>
              {loading ? '—' : fixedCount}
            </div>
            <div className="text-[10px] text-gray-500 font-medium mt-0.5">Fixed</div>
          </div>
        </div>
      </div>

      {/* My Contribution */}
      <div className="bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-200 rounded-2xl p-4 flex items-center gap-4">
        <div className="w-14 h-14 bg-amber-100 rounded-xl flex items-center justify-center shrink-0">
          <AlertTriangle size={24} className="text-amber-600" />
        </div>
        <div className="flex-1">
          <div className="text-sm font-semibold text-amber-900">Your Contributions</div>
          <div className="text-2xl font-bold text-amber-700">{myCount} Reports</div>
          <div className="text-xs text-amber-600 mt-0.5">Thank you for helping!</div>
        </div>
      </div>

      {/* Recent Reports */}
      {recentReports.length > 0 && (
        <div>
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-gray-500 uppercase tracking-wider">Recent Reports</h3>
            <button
              onClick={() => navigate('/map')}
              className="text-primary-600 text-xs font-semibold flex items-center gap-0.5"
            >
              View All <ChevronRight size={14} />
            </button>
          </div>
          <div className="space-y-2.5">
            {recentReports.map(report => (
              <div
                key={report.id}
                className="bg-white rounded-xl p-3.5 shadow-sm border border-gray-100 flex items-center gap-3"
              >
                <div className="w-10 h-10 rounded-lg flex items-center justify-center text-lg bg-gray-100 shrink-0">
                  {report.hazard_type === 'pothole' && '🕳️'}
                  {report.hazard_type === 'broken_road' && '🚧'}
                  {report.hazard_type === 'waterlogging' && '🌊'}
                  {report.hazard_type === 'debris' && '🪨'}
                  {report.hazard_type === 'accident' && '⚠️'}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-semibold text-sm text-gray-800 capitalize">
                    {report.hazard_type.replace('_', ' ')}
                  </div>
                  <div className="text-xs text-gray-500 truncate">{report.description}</div>
                </div>
                <div className="text-right shrink-0">
                  <div className="flex items-center gap-1">
                    {statusIcon(report.status)}
                    <span className="text-xs font-medium text-gray-600">{report.status}</span>
                  </div>
                  <div className="text-[10px] text-gray-400 mt-0.5">{getTimeAgo(report.created_at)}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* AI Badge */}
      <div className="bg-gradient-to-r from-violet-50 to-indigo-50 border border-violet-200 rounded-2xl p-4 flex items-center gap-3">
        <div className="text-2xl">🤖</div>
        <div className="flex-1">
          <div className="text-sm font-semibold text-violet-900">AI Detection Coming Soon</div>
          <div className="text-xs text-violet-600 mt-0.5">
            Automatic pothole detection using your camera feed
          </div>
        </div>
      </div>
    </div>
  );
}
