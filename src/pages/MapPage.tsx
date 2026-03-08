import { useEffect, useRef, useState, useCallback } from 'react';
import L from 'leaflet';
import { Layers, Filter, X, Loader2 } from 'lucide-react';
import { Report, HAZARD_TYPES, HazardType, STATUS_CONFIG, getHazardConfig } from '../types';
import { getReports } from '../store';
import { supabase } from '../supabaseClient';

const hazardColors: Record<HazardType, string> = {
  pothole: '#ef4444',
  broken_road: '#f97316',
  waterlogging: '#3b82f6',
  debris: '#a855f7',
  accident: '#dc2626',
};

export default function MapPage() {
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstance = useRef<L.Map | null>(null);
  const markersRef = useRef<L.LayerGroup | null>(null);
  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<HazardType | 'all'>('all');
  const [showFilter, setShowFilter] = useState(false);

  const fetchReports = useCallback(async () => {
    try {
      const data = await getReports();
      setReports(data);
    } catch (error) {
      console.error('Error fetching reports:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchReports();

    // Set up real-time subscription
    const channel = supabase
      .channel('pothole_reports_changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'pothole_reports',
        },
        () => {
          fetchReports();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [fetchReports]);

  useEffect(() => {
    if (!mapRef.current || mapInstance.current) return;

    const map = L.map(mapRef.current, {
      center: [28.6139, 77.2090],
      zoom: 13,
      zoomControl: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    L.control.zoom({ position: 'bottomright' }).addTo(map);

    markersRef.current = L.layerGroup().addTo(map);
    mapInstance.current = map;

    // Try to center on user location
    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          map.setView([pos.coords.latitude, pos.coords.longitude], 14);
        },
        () => {
          // Use default center
        },
        { enableHighAccuracy: true, timeout: 5000 }
      );
    }

    return () => {
      map.remove();
      mapInstance.current = null;
    };
  }, []);

  useEffect(() => {
    if (!markersRef.current || !mapInstance.current) return;

    markersRef.current.clearLayers();

    const filtered = filter === 'all' ? reports : reports.filter(r => r.hazard_type === filter);

    filtered.forEach(report => {
      const config = getHazardConfig(report.hazard_type);
      const color = hazardColors[report.hazard_type];
      const statusConf = STATUS_CONFIG[report.status];

      const icon = L.divIcon({
        className: 'custom-marker',
        html: `
          <div style="
            width: 36px;
            height: 36px;
            border-radius: 50%;
            background: ${color};
            border: 3px solid white;
            box-shadow: 0 2px 8px rgba(0,0,0,0.3);
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 16px;
            cursor: pointer;
          ">${config.emoji}</div>
        `,
        iconSize: [36, 36],
        iconAnchor: [18, 18],
      });

      const marker = L.marker([report.latitude, report.longitude], { icon });

      const date = new Date(report.created_at).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });

      const popup = L.popup({ maxWidth: 280, className: 'custom-popup' }).setContent(`
        <div style="font-family: 'Inter', sans-serif;">
          ${report.image_url ? `<img src="${report.image_url}" style="width:100%;height:120px;object-fit:cover;border-radius:8px;margin-bottom:8px;" />` : ''}
          <div style="display:flex;align-items:center;gap:6px;margin-bottom:4px;">
            <span style="font-size:18px;">${config.emoji}</span>
            <strong style="font-size:14px;color:#1f2937;text-transform:capitalize;">
              ${report.hazard_type.replace('_', ' ')}
            </strong>
          </div>
          <p style="font-size:12px;color:#6b7280;margin:4px 0 8px;">${report.description}</p>
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span style="
              font-size:11px;
              font-weight:600;
              padding:2px 8px;
              border-radius:999px;
              background:${statusConf.color}20;
              color:${statusConf.color};
            ">${report.status}</span>
            <span style="font-size:11px;color:#9ca3af;">${date}</span>
          </div>
        </div>
      `);

      marker.bindPopup(popup);
      markersRef.current!.addLayer(marker);
    });

    // Fit bounds if we have markers and it's the first load
    if (filtered.length > 0) {
      const bounds = L.latLngBounds(filtered.map(r => [r.latitude, r.longitude]));
      mapInstance.current.fitBounds(bounds, { padding: [50, 50], maxZoom: 15 });
    }
  }, [reports, filter]);

  return (
    <div className="flex-1 relative flex flex-col" style={{ height: '100%' }}>
      {/* Map Container */}
      <div ref={mapRef} className="flex-1" style={{ minHeight: 0 }} />

      {/* Loading Overlay */}
      {loading && (
        <div className="absolute inset-0 z-[2000] bg-white/50 backdrop-blur-sm flex items-center justify-center">
          <div className="bg-white p-4 rounded-2xl shadow-xl flex items-center gap-3">
            <Loader2 className="animate-spin text-primary-600" size={24} />
            <span className="font-semibold text-gray-700">Loading Map Data...</span>
          </div>
        </div>
      )}

      {/* Filter Button */}
      <button
        onClick={() => setShowFilter(!showFilter)}
        className="absolute top-3 left-3 z-[1000] bg-white shadow-lg rounded-xl px-3 py-2 flex items-center gap-2 text-sm font-medium text-gray-700 border border-gray-200"
      >
        <Filter size={16} />
        {filter === 'all' ? 'All Hazards' : HAZARD_TYPES.find(h => h.value === filter)?.label}
      </button>

      {/* Stats Badge */}
      <div className="absolute top-3 right-3 z-[1000] bg-white shadow-lg rounded-xl px-3 py-2 flex items-center gap-2 text-sm font-semibold text-gray-700 border border-gray-200">
        <Layers size={16} className="text-primary-500" />
        {(filter === 'all' ? reports : reports.filter(r => r.hazard_type === filter)).length} reports
      </div>

      {/* Filter Panel */}
      {showFilter && (
        <div className="absolute top-14 left-3 z-[1000] bg-white shadow-xl rounded-xl border border-gray-200 p-3 w-56">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-semibold text-gray-700">Filter by Type</span>
            <button onClick={() => setShowFilter(false)} className="text-gray-400">
              <X size={16} />
            </button>
          </div>
          <div className="space-y-1">
            <button
              onClick={() => { setFilter('all'); setShowFilter(false); }}
              className={`w-full text-left px-3 py-2 rounded-lg text-sm font-medium transition ${
                filter === 'all' ? 'bg-primary-100 text-primary-700' : 'text-gray-600 hover:bg-gray-100'
              }`}
            >
              🗺️ All Hazards
            </button>
            {HAZARD_TYPES.map(type => (
              <button
                key={type.value}
                onClick={() => { setFilter(type.value); setShowFilter(false); }}
                className={`w-full text-left px-3 py-2 rounded-lg text-sm font-medium transition flex items-center gap-2 ${
                  filter === type.value ? 'bg-primary-100 text-primary-700' : 'text-gray-600 hover:bg-gray-100'
                }`}
              >
                <span>{type.emoji}</span> {type.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Legend */}
      <div className="absolute bottom-4 left-3 z-[1000] bg-white/95 backdrop-blur-sm shadow-lg rounded-xl p-3 border border-gray-200">
        <div className="text-[10px] font-semibold text-gray-500 uppercase mb-1.5">Legend</div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-1">
          {HAZARD_TYPES.map(type => (
            <div key={type.value} className="flex items-center gap-1.5">
              <div
                className="w-3 h-3 rounded-full border border-white shadow-sm"
                style={{ backgroundColor: hazardColors[type.value] }}
              />
              <span className="text-[10px] text-gray-600">{type.label}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
