import React, { useState, useEffect } from 'react';
import Navbar from './components/Navbar.jsx';
import LoginScreen from './components/LoginScreen.jsx';
import StudentDashboard from './components/StudentDashboard.jsx';
import TrainerDashboard from './components/TrainerDashboard.jsx';
import LiveClassRoom from './components/LiveClassRoom.jsx';
import { resolveWorkingApiBase } from './apiConfig.js';

export default function App() {
  const [authData, setAuthData] = useState(() => {
    const savedUser = localStorage.getItem('rizeworld_user');
    const savedToken = localStorage.getItem('rizeworld_token');
    return savedUser && savedToken ? { user: JSON.parse(savedUser), token: savedToken } : null;
  });

  const [activeLiveSession, setActiveLiveSession] = useState(null);
  const [activeTab, setActiveTab] = useState(() => {
    return authData?.user?.role === 'trainer' ? 'studio' : 'home';
  });

  useEffect(() => {
    const token = authData?.token;
    if (!token || token.startsWith('offline-') || token.startsWith('demo-')) return;
    let cancelled = false;

    const syncAuthProfile = async () => {
      try {
        const host = await resolveWorkingApiBase();
        if (!host || cancelled) return;
        const res = await fetch(`${host}/api/auth/me`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json();
        if (!cancelled && res.ok && data.success && data.user) {
          if (
            data.user.role === 'student' &&
            (data.user.isOnlineStudent === false ||
              (data.user.batchMode && String(data.user.batchMode).trim().toLowerCase() !== 'online'))
          ) {
            try {
              sessionStorage.setItem(
                'rizeworld_auth_notice',
                'Access denied: Only Online Batch students can login.'
              );
            } catch (err) {}
            localStorage.removeItem('rizeworld_token');
            localStorage.removeItem('rizeworld_user');
            setAuthData(null);
            setActiveLiveSession(null);
            return;
          }
          localStorage.setItem('rizeworld_user', JSON.stringify(data.user));
          setAuthData((prev) => {
            if (!prev) return prev;
            if (JSON.stringify(prev.user) === JSON.stringify(data.user)) return prev;
            return { ...prev, user: data.user };
          });
        } else if (!cancelled && (res.status === 401 || res.status === 403 || data?.code === 'ONLINE_BATCH_REQUIRED')) {
          if (data?.message) {
            try { sessionStorage.setItem('rizeworld_auth_notice', data.message); } catch (err) {}
          }
          localStorage.removeItem('rizeworld_token');
          localStorage.removeItem('rizeworld_user');
          setAuthData(null);
          setActiveLiveSession(null);
        }
      } catch (e) {}
    };

    syncAuthProfile();

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        syncAuthProfile();
      }
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    const intervalId = window.setInterval(syncAuthProfile, 30000);

    return () => {
      cancelled = true;
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.clearInterval(intervalId);
    };
  }, [authData?.token, activeTab]);

  const handleLoginSuccess = (data) => {
    localStorage.setItem('rizeworld_token', data.token);
    localStorage.setItem('rizeworld_user', JSON.stringify(data.user));
    setAuthData({ user: data.user, token: data.token });
    setActiveTab(data.user?.role === 'trainer' ? 'studio' : 'home');
  };

  const handleLogout = () => {
    localStorage.removeItem('rizeworld_token');
    localStorage.removeItem('rizeworld_user');
    setAuthData(null);
    setActiveLiveSession(null);
  };

  const handleUpdateUser = (updatedUser) => {
    if (!updatedUser) return;
    localStorage.setItem('rizeworld_user', JSON.stringify(updatedUser));
    setAuthData((prev) => (prev ? { ...prev, user: updatedUser } : prev));
  };

  const handleSwitchRole = (newRole) => {
    if (newRole === 'student') {
      const studentUser = {
        instituteId: 'RW-STU-2026',
        name: 'Aarav Kumar',
        role: 'student',
        batch: 'AI & Digital Marketing • Batch 2026-A1',
        attendanceRate: 94,
      };
      localStorage.setItem('rizeworld_user', JSON.stringify(studentUser));
      localStorage.setItem('rizeworld_token', 'demo-token-student');
      setAuthData({ user: studentUser, token: 'demo-token-student' });
      setActiveTab('home');
    } else {
      const trainerUser = {
        instituteId: 'RW-TRN-104',
        name: 'Prof. Neha Sharma',
        role: 'trainer',
        batch: 'Senior Faculty • AI & Growth Marketing',
      };
      localStorage.setItem('rizeworld_user', JSON.stringify(trainerUser));
      localStorage.setItem('rizeworld_token', 'demo-token-trainer');
      setAuthData({ user: trainerUser, token: 'demo-token-trainer' });
      setActiveTab('studio');
    }
  };

  const isClassLive = true;

  return (
    <div className={`${activeLiveSession ? 'h-screen overflow-hidden' : 'min-h-screen'} bg-slate-50 text-slate-900 flex flex-col font-sans`}>
      {!authData ? (
        <LoginScreen onLoginSuccess={handleLoginSuccess} />
      ) : activeLiveSession ? (
        <LiveClassRoom
          user={authData.user}
          session={activeLiveSession}
          onLeave={() => setActiveLiveSession(null)}
        />
      ) : (
        <div className="flex-1 flex flex-col">
          <main className="flex-1 flex flex-col">
            {authData.user?.role === 'trainer' ? (
              <TrainerDashboard
                user={authData.user}
                onLogout={handleLogout}
                onStartLive={(session) => setActiveLiveSession(session)}
                activeTab={activeTab}
                onTabChange={(tab) => setActiveTab(tab)}
              />
            ) : (
              <StudentDashboard
                user={authData.user}
                onLogout={handleLogout}
                onJoinLive={(session) => setActiveLiveSession(session)}
                activeTab={activeTab}
                onTabChange={(tab) => setActiveTab(tab)}
                onSwitchRole={handleSwitchRole}
                onUpdateUser={handleUpdateUser}
              />
            )}
          </main>
        </div>
      )}
    </div>
  );
}
