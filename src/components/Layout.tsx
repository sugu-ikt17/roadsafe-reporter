import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  Home,
  MapPin,
  FileText,
  User,
  Bell,
  ChevronLeft,
  Shield,
} from 'lucide-react';

interface HeaderProps {
  title: string;
  showBack?: boolean;
  onBack?: () => void;
  rightAction?: React.ReactNode;
}

export function Header({ title, showBack, onBack, rightAction }: HeaderProps) {
  return (
    <header className="bg-gradient-to-r from-primary-600 to-primary-700 text-white px-4 py-3 flex items-center gap-3 shadow-lg z-10 shrink-0">
      {showBack && (
        <button onClick={onBack} className="p-1 -ml-1 rounded-lg hover:bg-white/20 transition-colors">
          <ChevronLeft size={24} />
        </button>
      )}
      {!showBack && (
        <div className="p-1.5 bg-white/20 rounded-lg">
          <Shield size={20} />
        </div>
      )}
      <h1 className="text-lg font-bold flex-1 truncate">{title}</h1>
      {rightAction}
    </header>
  );
}

interface BottomNavProps {
  notificationCount: number;
}

export function BottomNav({ notificationCount }: BottomNavProps) {
  const items = [
    { path: '/', icon: <Home size={22} />, label: 'Home' },
    { path: '/map', icon: <MapPin size={22} />, label: 'Map' },
    { path: '/my-reports', icon: <FileText size={22} />, label: 'Reports' },
    { path: '/notifications', icon: <Bell size={22} />, label: 'Alerts' },
    { path: '/profile', icon: <User size={22} />, label: 'Profile' },
  ];

  return (
    <nav className="bg-white border-t border-gray-200 flex items-stretch shrink-0 shadow-[0_-2px_10px_rgba(0,0,0,0.05)]">
      {items.map((item) => {
        return (
          <NavLink
            key={item.path}
            to={item.path}
            className={({ isActive }) => `flex-1 flex flex-col items-center justify-center py-2 gap-0.5 transition-colors relative ${
              isActive ? 'text-primary-600' : 'text-gray-400 hover:text-gray-600'
            }`}
          >
            {({ isActive }) => (
              <>
                {isActive && (
                  <div className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 bg-primary-600 rounded-b-full" />
                )}
                <div className="relative">
                  {item.icon}
                  {item.path === '/notifications' && notificationCount > 0 && (
                    <span className="absolute -top-1.5 -right-2 bg-red-500 text-white text-[10px] font-bold rounded-full min-w-[16px] h-4 flex items-center justify-center px-1">
                      {notificationCount > 9 ? '9+' : notificationCount}
                    </span>
                  )}
                </div>
                <span className={`text-[10px] font-medium ${isActive ? 'font-semibold' : ''}`}>
                  {item.label}
                </span>
              </>
            )}
          </NavLink>
        );
      })}
    </nav>
  );
}

interface PageWrapperProps {
  children: React.ReactNode;
}

export function PageWrapper({ children }: PageWrapperProps) {
  return (
    <div className="flex-1 overflow-y-auto page-enter">
      {children}
    </div>
  );
}
