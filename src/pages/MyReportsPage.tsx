import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Clock,
  Loader2,
  CheckCircle2,
  MapPin,
  Trash2,
  FileX,
  Camera,
  AlertTriangle,
  ImageIcon,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { Report, ReportStatus, HazardType, getHazardConfig, STATUS_CONFIG } from '../types';
import { getUserReports, deleteReport } from '../store';
import { supabase } from '../supabaseClient';

interface Props {
  userId: string;
  onRefresh: () => void;
}

const hazardColors: Record<HazardType, string> = {
  pothole: '#ef4444',
  broken_road: '#f97316',
  waterlogging: '#3b82f6',
  debris: '#a855f7',
  accident: '#dc2626',
};

export default function MyReportsPage({ userId, onRefresh }: Props) {
  const navigate = useNavigate();
  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<ReportStatus | 'All'>('All');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const fetchUserReports = useCallback(async () => {
    try {
      const data = await getUserReports(userId);
      setReports(data);
    } catch (err) {
      console.error('Error fetching user reports:', err);
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    fetchUserReports();

    // Real-time: refresh list when any pothole_report for this user changes
    const channel = supabase
      .channel(`my_reports_${userId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'pothole_reports' },
        () => {
          fetchUserReports();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [fetchUserReports]);

  const filtered = statusFilter === 'All' ? reports : reports.filter(r => r.status === statusFilter);

  const statusIcon = (status: ReportStatus) => {
    switch (status) {
      case 'Pending': return <Clock size={13} className="text-yellow-600" />;
      case 'In Progress': return <Loader2 size={13} className="text-blue-600" />;
      case 'Fixed': return <CheckCircle2 size={13} className="text-green-600" />;
    }
  };

  const formatDate = (ts: string) =>
    new Date(ts).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

  const handleDelete = async (reportId: string) => {
    if (!confirm('Delete this report? This action cannot be undone.')) return;
    setDeletingId(reportId);
    try {
      await deleteReport(reportId);
      await fetchUserReports();
      onRefresh();
    } catch (err) {
      console.error('Delete failed:', err);
    } finally {
      setDeletingId(null);
    }
  };

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="text-center">
          <Loader2 size={32} className="animate-spin text-primary-500 mx-auto mb-2" />
          <p className="text-sm text-gray-500">Loading your reports...</p>
        </div>
      </div>
    );
  }

  if (reports.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
        <div className="w-20 h-20 bg-gray-100 rounded-full flex items-center justify-center mb-4">
          <FileX size={36} className="text-gray-400" />
        </div>
        <h2 className="text-lg font-bold text-gray-800 mb-1">No Reports Yet</h2>
        <p className="text-gray-500 text-sm mb-6 max-w-xs">
          You haven't submitted any road hazard reports. Start by reporting a hazard near you.
        </p>
        <button
          onClick={() => navigate('/report')}
          className="px-6 py-3 bg-primary-600 text-white rounded-xl font-semibold shadow-lg flex items-center gap-2"
        >
          <Camera size={18} />
          Report a Hazard
        </button>
      </div>
    );
  }

  return (
    <div className="p-4 pb-6">
      {/* Filter Tabs */}
      <div className="flex gap-2 mb-4 overflow-x-auto pb-1">
        {(['All', 'Pending', 'In Progress', 'Fixed'] as const).map(status => {
          const count = status === 'All' ? reports.length : reports.filter(r => r.status === status).length;
          return (
            <button
              key={status}
              onClick={() => setStatusFilter(status)}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${
                statusFilter === status
                  ? 'bg-primary-600 text-white shadow-md'
                  : 'bg-white text-gray-600 border border-gray-200'
              }`}
            >
              {status}
              <span className={`min-w-[18px] h-[18px] rounded-full flex items-center justify-center text-[10px] ${
                statusFilter === status ? 'bg-white/20' : 'bg-gray-100'
              }`}>
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Reports List */}
      <div className="space-y-3">
        {filtered.map(report => {
          const config = getHazardConfig(report.hazard_type);
          const sConfig = STATUS_CONFIG[report.status];
          const accentColor = hazardColors[report.hazard_type];
          const expanded = expandedId === report.id;
          const isDeleting = deletingId === report.id;

          return (
            <div
              key={report.id}
              className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden"
            >
              {/* Image banner */}
              {report.image_url ? (
                <div className="relative">
                  <img
                    src={report.image_url}
                    alt="Hazard"
                    className="w-full h-36 object-cover"
                  />
                  <div
                    className="absolute top-2 left-2 flex items-center gap-1.5 px-2.5 py-1 rounded-full text-white text-xs font-bold shadow-md"
                    style={{ background: accentColor }}
                  >
                    <span>{config.emoji}</span>
                    <span className="capitalize">{report.hazard_type.replace('_', ' ')}</span>
                  </div>
                </div>
              ) : (
                <div
                  className="w-full h-14 flex items-center gap-3 px-4"
                  style={{ background: `${accentColor}15` }}
                >
                  <div
                    className="w-8 h-8 rounded-full flex items-center justify-center text-lg border-2 border-white shadow"
                    style={{ background: accentColor }}
                  >
                    {config.emoji}
                  </div>
                  <span className="font-semibold text-sm capitalize" style={{ color: accentColor }}>
                    {report.hazard_type.replace('_', ' ')}
                  </span>
                  <div className="ml-auto flex items-center gap-1 text-gray-400 text-xs">
                    <ImageIcon size={12} />
                    <span>No photo</span>
                  </div>
                </div>
              )}

              {/* Card Body */}
              <div className="p-4">
                {/* Status + Date row */}
                <div className="flex items-center justify-between mb-2">
                  <span className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${sConfig.bg} ${sConfig.text}`}>
                    {statusIcon(report.status)}
                    {report.status}
                  </span>
                  <span className="text-[11px] text-gray-400">{formatDate(report.created_at)}</span>
                </div>

                {/* Description */}
                <p className="text-sm text-gray-700 leading-relaxed line-clamp-2">{report.description}</p>

                {/* Location */}
                <div className="flex items-center gap-1.5 mt-2 text-xs text-gray-400">
                  <MapPin size={13} />
                  <span>{report.latitude.toFixed(5)}, {report.longitude.toFixed(5)}</span>
                </div>

                {/* Expand toggle & delete row */}
                <div className="flex items-center justify-between mt-3 pt-3 border-t border-gray-100">
                  <button
                    onClick={() => setExpandedId(expanded ? null : report.id)}
                    className="flex items-center gap-1 text-xs font-medium text-primary-600"
                  >
                    {expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                    {expanded ? 'Hide details' : 'View details'}
                  </button>

                  {/* Delete only if Pending */}
                  {report.status === 'Pending' && (
                    <button
                      onClick={() => handleDelete(report.id)}
                      disabled={isDeleting}
                      className="flex items-center gap-1.5 text-xs font-medium text-red-500 hover:text-red-700 disabled:opacity-50 transition-colors"
                    >
                      {isDeleting ? (
                        <Loader2 size={13} className="animate-spin" />
                      ) : (
                        <Trash2 size={13} />
                      )}
                      {isDeleting ? 'Deleting...' : 'Delete'}
                    </button>
                  )}
                </div>

                {/* Expanded details */}
                {expanded && (
                  <div className="mt-3 pt-3 border-t border-gray-100 space-y-2">
                    <div className="flex items-start gap-2">
                      <AlertTriangle size={14} className="text-gray-400 mt-0.5 shrink-0" />
                      <p className="text-xs text-gray-600 leading-relaxed">{report.description}</p>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-gray-500 bg-gray-50 p-2 rounded-lg">
                      <MapPin size={13} className="text-primary-500 shrink-0" />
                      <span>
                        <strong>Lat:</strong> {report.latitude.toFixed(6)} &nbsp;
                        <strong>Lon:</strong> {report.longitude.toFixed(6)}
                      </span>
                    </div>
                    <div className="text-xs text-gray-400">
                      <strong>Report ID:</strong> <span className="font-mono">{report.id}</span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {filtered.length === 0 && (
        <div className="text-center py-12">
          <p className="text-gray-400 text-sm">No {statusFilter.toLowerCase()} reports found</p>
        </div>
      )}
    </div>
  );
}
