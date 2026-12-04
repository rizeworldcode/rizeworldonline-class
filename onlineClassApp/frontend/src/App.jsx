import React, { useState } from 'react';
import LoginScreen from './components/LoginScreen.jsx';
import StudentDashboard from './components/StudentDashboard.jsx';
import TrainerDashboard from './components/TrainerDashboard.jsx';
import LiveClassRoom from './components/LiveClassRoom.jsx';

export default function App() {
  const [authData, setAuthData] = useState(() => {
    const savedUser = localStorage.getItem('rizeworld_user');
    const savedToken = localStorage.getItem('rizeworld_token');
    return savedUser && savedToken ? { user: JSON.parse(savedUser), token: savedToken } : null;
  });

  const [activeLiveSession, setActiveLiveSession] = useState(null);

  const handleLoginSuccess = (data) => {
    localStorage.setItem('rizeworld_token', data.token);
    localStorage.setItem('rizeworld_user', JSON.stringify(data.user));
    setAuthData({ user: data.user, token: data.token });
  };

  const handleLogout = () => {
    localStorage.removeItem('rizeworld_token');
    localStorage.removeItem('rizeworld_user');
    setAuthData(null);
    setActiveLiveSession(null);
  };

  return (
    <div className="h-screen max-h-screen overflow-hidden bg-white flex flex-col">
      <div className="w-full h-full bg-white flex flex-col relative overflow-hidden">
        <div className="flex-1 flex flex-col overflow-hidden bg-slate-50">
          {!authData ? (
            <LoginScreen onLoginSuccess={handleLoginSuccess} />
          ) : activeLiveSession ? (
            <LiveClassRoom
              user={authData.user}
              session={activeLiveSession}
              onLeave={() => setActiveLiveSession(null)}
            />
          ) : authData.user?.role === 'student' ? (
            <StudentDashboard
              user={authData.user}
              onLogout={handleLogout}
              onJoinLive={(session) => setActiveLiveSession(session)}
            />
          ) : (
            <TrainerDashboard
              user={authData.user}
              onLogout={handleLogout}
              onStartLive={(session) => setActiveLiveSession(session)}
            />
          )}
        </div>
      </div>
    </div>
  );
}
