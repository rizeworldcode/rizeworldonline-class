import React, { useState, useEffect } from 'react';
import {
  FiLogOut,
  FiShield,
  FiGraduationCap,
  FiUser,
} from './icons.jsx';

export default function Navbar({
  user,
  onLogout,
  activeTab,
  onTabChange,
  isClassLive,
  onJoinLiveClick,
  onSwitchRole,
}) {
  const isTrainer = user?.role === 'trainer';
  const rawAvatar = typeof user?.avatarUrl === 'string' ? user.avatarUrl.trim() : (typeof user?.avatar === 'string' ? user.avatar.trim() : '');
  const resolvedAvatar = isTrainer
    ? rawAvatar || './assets/trainer_avatar.jpg'
    : rawAvatar && !/avatar_boy\.png$/i.test(rawAvatar)
      ? rawAvatar
      : '';
  const [avatarFailed, setAvatarFailed] = useState(false);

  useEffect(() => {
    setAvatarFailed(false);
  }, [resolvedAvatar]);

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200 shadow-sm px-4 sm:px-6 py-2.5 transition-all">
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
        {/* Left: Brand / Logo */}
        <div className="flex items-center gap-3">
          <img
            src="./assets/rizeworld-logo.png"
            alt="RizeWorld"
            className="h-9 w-auto object-contain drop-shadow-sm"
            onError={(e) => {
              e.target.style.display = 'none';
            }}
          />
          <div className="border-l border-slate-200 pl-3">
            <span className="block font-black text-base sm:text-lg tracking-tight bg-gradient-to-r from-blue-700 via-blue-600 to-indigo-700 bg-clip-text text-transparent">
              RIZEWORLD
            </span>
            <span className="block text-[9px] font-bold uppercase tracking-wider text-slate-500 -mt-1">
              Institute of AI & Digital Marketing
            </span>
          </div>
        </div>

        {/* Center: Dedicated Navbar Tabs for Trainer vs Student */}
        <nav className="flex items-center gap-1 bg-slate-100 p-1 rounded-2xl border border-slate-200 shadow-inner order-3 md:order-2 w-full md:w-auto justify-center overflow-x-auto">
          {isTrainer ? (
            /* TRAINER SIDE NAVBAR TABS */
            <>
              <button
                type="button"
                onClick={() => onTabChange('studio')}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                  activeTab === 'studio'
                    ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30 font-extrabold'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                Faculty Studio
              </button>
              <button
                type="button"
                onClick={() => onTabChange('schedule')}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                  activeTab === 'schedule'
                    ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30 font-extrabold'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                Schedule Lectures
              </button>
              <button
                type="button"
                onClick={() => onTabChange('notes')}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                  activeTab === 'notes'
                    ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30 font-extrabold'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                Course Notes
              </button>
              <button
                type="button"
                onClick={() => onTabChange('profile')}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                  activeTab === 'profile'
                    ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30 font-extrabold'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                Trainer Profile
              </button>
              <button
                type="button"
                onClick={() => onTabChange('requests')}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                  activeTab === 'requests'
                    ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30 font-extrabold'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                Join Requests
              </button>
            </>
          ) : (
            /* STUDENT SIDE NAVBAR TABS */
            <>
              <button
                type="button"
                onClick={() => onTabChange('home')}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                  activeTab === 'home'
                    ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30 font-extrabold'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                Learning Hub
              </button>
              <button
                type="button"
                onClick={() => onTabChange('schedule')}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                  activeTab === 'schedule'
                    ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30 font-extrabold'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                Class Schedule
              </button>
              <button
                type="button"
                onClick={() => onTabChange('notes')}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                  activeTab === 'notes'
                    ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30 font-extrabold'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                Class Notes & PDFs
              </button>
              <button
                type="button"
                onClick={() => onTabChange('profile')}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                  activeTab === 'profile'
                    ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30 font-extrabold'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                Student Profile
              </button>
            </>
          )}
        </nav>

        {/* Right: User Profile & Logout */}
        <div className="flex items-center gap-2 order-2 md:order-3">
          {/* Profile Card & Logout */}
          <div className="flex items-center gap-2 pl-2 py-1 pr-1 bg-slate-50 border border-slate-200/80 rounded-2xl">
            <div className="relative">
              {resolvedAvatar && !avatarFailed ? (
                <img
                  src={resolvedAvatar}
                  alt={user?.name || 'User'}
                  className="w-8 h-8 rounded-xl object-cover ring-2 ring-white shadow-sm"
                  onError={() => setAvatarFailed(true)}
                />
              ) : (
                <div className="w-8 h-8 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center ring-2 ring-white shadow-sm">
                  <FiUser className="w-4 h-4" />
                </div>
              )}
              <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 bg-emerald-500 border-2 border-white rounded-full" />
            </div>

            <div className="hidden xl:block text-left">
              <div className="text-xs font-bold text-slate-800 leading-tight">
                {user?.name || (isTrainer ? 'Trainer' : 'Student')}
              </div>
              <div className="text-[10px] font-semibold text-slate-500 flex items-center gap-1">
                <span className="font-mono text-blue-600 font-bold">{user?.instituteId}</span>
              </div>
            </div>

            <button
              onClick={onLogout}
              className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-all"
              title="Sign Out"
            >
              <FiLogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
