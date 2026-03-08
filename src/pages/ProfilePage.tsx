import { useState } from 'react';
import {
  Mail,
  Phone,
  Calendar,
  LogOut,
  Edit3,
  Save,
  X,
  Shield,
  FileText,
  MapPin,
  CheckCircle2,
} from 'lucide-react';
import { User, Report } from '../types';
import { updateUser } from '../store';

interface Props {
  user: User;
  reports: Report[];
  onLogout: () => void;
  onUserUpdate: (user: User) => void;
}

export default function ProfilePage({ user, reports, onLogout, onUserUpdate }: Props) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(user.name);
  const [phone, setPhone] = useState(user.phone);

  const totalReports = reports.length;
  const fixedReports = reports.filter(r => r.status === 'Fixed').length;
  const pendingReports = reports.filter(r => r.status === 'Pending').length;

  const handleSave = async () => {
    if (!name.trim()) return;
    try {
      const updated = await updateUser(user.user_id, { name: name.trim(), phone: phone.trim() });
      onUserUpdate(updated);
      setEditing(false);
    } catch (err: any) {
      console.error('Failed to update profile:', err);
    }
  };

  const joinDate = new Date(user.created_at).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  return (
    <div className="p-4 pb-6 space-y-4">
      {/* Profile Card */}
      <div className="bg-gradient-to-br from-primary-500 to-primary-700 rounded-2xl p-6 text-white text-center relative shadow-lg">
        <div className="w-20 h-20 bg-white/20 backdrop-blur-sm rounded-full flex items-center justify-center mx-auto mb-3 border-4 border-white/30">
          <span className="text-3xl font-bold">{user.name.charAt(0).toUpperCase()}</span>
        </div>
        {!editing ? (
          <>
            <h2 className="text-xl font-bold">{user.name}</h2>
            <p className="text-primary-100 text-sm mt-1">Community Reporter</p>
            <button
              onClick={() => setEditing(true)}
              className="absolute top-4 right-4 p-2 bg-white/20 rounded-lg hover:bg-white/30 transition"
            >
              <Edit3 size={16} />
            </button>
          </>
        ) : (
          <div className="space-y-2 mt-2">
            <input
              type="text"
              value={name}
              onChange={e => setName(e.target.value)}
              className="w-full text-center bg-white/20 backdrop-blur-sm rounded-xl px-4 py-2 text-white placeholder-white/60 outline-none"
              placeholder="Your name"
            />
            <input
              type="tel"
              value={phone}
              onChange={e => setPhone(e.target.value)}
              className="w-full text-center bg-white/20 backdrop-blur-sm rounded-xl px-4 py-2 text-white placeholder-white/60 outline-none"
              placeholder="Phone number"
            />
            <div className="flex gap-2 justify-center mt-2">
              <button
                onClick={handleSave}
                className="px-4 py-2 bg-white text-primary-700 rounded-xl text-sm font-semibold flex items-center gap-1"
              >
                <Save size={14} /> Save
              </button>
              <button
                onClick={() => { setEditing(false); setName(user.name); setPhone(user.phone); }}
                className="px-4 py-2 bg-white/20 text-white rounded-xl text-sm font-semibold flex items-center gap-1"
              >
                <X size={14} /> Cancel
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-3">
        <div className="bg-white rounded-xl p-4 text-center shadow-sm border border-gray-100">
          <FileText size={20} className="text-primary-500 mx-auto mb-1" />
          <div className="text-xl font-bold text-gray-800">{totalReports}</div>
          <div className="text-xs text-gray-500">Reports</div>
        </div>
        <div className="bg-white rounded-xl p-4 text-center shadow-sm border border-gray-100">
          <CheckCircle2 size={20} className="text-green-500 mx-auto mb-1" />
          <div className="text-xl font-bold text-gray-800">{fixedReports}</div>
          <div className="text-xs text-gray-500">Resolved</div>
        </div>
        <div className="bg-white rounded-xl p-4 text-center shadow-sm border border-gray-100">
          <MapPin size={20} className="text-blue-500 mx-auto mb-1" />
          <div className="text-xl font-bold text-gray-800">{pendingReports}</div>
          <div className="text-xs text-gray-500">Pending</div>
        </div>
      </div>

      {/* Info Cards */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="p-4 border-b border-gray-100 flex items-center gap-3">
          <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center">
            <Mail size={18} className="text-blue-600" />
          </div>
          <div>
            <div className="text-xs text-gray-500 font-medium">Email</div>
            <div className="text-sm font-semibold text-gray-800">{user.email}</div>
          </div>
        </div>
        <div className="p-4 border-b border-gray-100 flex items-center gap-3">
          <div className="w-10 h-10 bg-green-100 rounded-lg flex items-center justify-center">
            <Phone size={18} className="text-green-600" />
          </div>
          <div>
            <div className="text-xs text-gray-500 font-medium">Phone</div>
            <div className="text-sm font-semibold text-gray-800">{user.phone || 'Not set'}</div>
          </div>
        </div>
        <div className="p-4 border-b border-gray-100 flex items-center gap-3">
          <div className="w-10 h-10 bg-purple-100 rounded-lg flex items-center justify-center">
            <Calendar size={18} className="text-purple-600" />
          </div>
          <div>
            <div className="text-xs text-gray-500 font-medium">Member Since</div>
            <div className="text-sm font-semibold text-gray-800">{joinDate}</div>
          </div>
        </div>
        <div className="p-4 flex items-center gap-3">
          <div className="w-10 h-10 bg-amber-100 rounded-lg flex items-center justify-center">
            <Shield size={18} className="text-amber-600" />
          </div>
          <div>
            <div className="text-xs text-gray-500 font-medium">Role</div>
            <div className="text-sm font-semibold text-gray-800">Citizen Reporter</div>
          </div>
        </div>
      </div>

      {/* Achievement */}
      {totalReports >= 1 && (
        <div className="bg-gradient-to-r from-amber-50 to-yellow-50 border border-amber-200 rounded-2xl p-4">
          <div className="flex items-center gap-3">
            <div className="text-3xl">🏆</div>
            <div>
              <div className="font-bold text-amber-900 text-sm">
                {totalReports >= 10 ? 'Road Safety Champion!' : totalReports >= 5 ? 'Active Reporter!' : 'First Report Badge!'}
              </div>
              <div className="text-xs text-amber-700 mt-0.5">
                {totalReports >= 10
                  ? 'You\'ve submitted 10+ reports. Amazing contribution!'
                  : totalReports >= 5
                  ? 'Great work! Keep reporting to earn more badges.'
                  : 'Welcome aboard! Submit more reports to level up.'}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Logout */}
      <button
        onClick={() => {
          if (confirm('Are you sure you want to logout?')) {
            onLogout();
          }
        }}
        className="w-full flex items-center justify-center gap-2 px-4 py-3.5 bg-red-50 hover:bg-red-100 text-red-600 rounded-xl font-semibold transition border border-red-200"
      >
        <LogOut size={18} />
        Sign Out
      </button>

      <p className="text-center text-xs text-gray-400">RoadSafe Reporter v1.0.0</p>
    </div>
  );
}
