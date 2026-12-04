import React, { useState, useEffect } from 'react';
import { getInitialApiBase, resolveWorkingApiBase } from '../apiConfig.js';
import {
  FiUser,
  FiLock,
  FiEye,
  FiEyeOff,
  FiGraduationCap,
  FiShield,
  FiCheck,
} from './icons.jsx';

export default function LoginScreen({ onLoginSuccess }) {
  const [role, setRole] = useState('student'); // 'student' | 'trainer'
  const [instituteId, setInstituteId] = useState('RW-STU-2026');
  const [password, setPassword] = useState('rize12345');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [apiBase, setApiBase] = useState(getInitialApiBase());

  useEffect(() => {
    resolveWorkingApiBase().then((host) => setApiBase(host));
  }, []);

  const handleRoleSwitch = (selectedRole) => {
    setRole(selectedRole);
    setErrorMsg('');
    if (selectedRole === 'student') {
      setInstituteId('RW-STU-2026');
      setPassword('rize12345');
    } else {
      setInstituteId('RW-TRN-104');
      setPassword('trainer123');
    }
  };

  const handleSubmit = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    setErrorMsg('');
    setLoading(true);

    try {
      const activeHost = await resolveWorkingApiBase();
      if (!activeHost) {
        throw new Error('FRONTEND_ONLY_MODE');
      }
      const response = await fetch(`${activeHost}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          instituteId: instituteId.trim(),
          password,
          role,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        setErrorMsg(data.message || 'Invalid credentials. Please verify your ID & password.');
      } else {
        onLoginSuccess(data);
      }
    } catch (err) {
      // Offline fallback for seamless standalone demo
      const normId = instituteId.trim().toUpperCase();
      const offlineStudents = {
        'RW-STU-2026': { name: 'Aarav Kumar', attendanceRate: 94 },
        'RW-STU-2027': { name: 'Priya Sharma', attendanceRate: 97 },
        'RW-STU-2028': { name: 'Rohan Mehta', attendanceRate: 91 },
      };
      if (role === 'student' && (offlineStudents[normId] || normId.startsWith('RW-STU'))) {
        const student = offlineStudents[normId] || { name: 'Aarav Kumar', attendanceRate: 94 };
        onLoginSuccess({
          token: 'offline-demo-jwt-student',
          user: {
            instituteId: normId || 'RW-STU-2026',
            name: student.name,
            role: 'student',
            batch: 'AI & Digital Marketing',
            attendanceRate: student.attendanceRate,
          },
        });
      } else if (role === 'trainer' && (normId === 'RW-TRN-104' || normId.startsWith('RW-TRN'))) {
        onLoginSuccess({
          token: 'offline-demo-jwt-trainer',
          user: {
            instituteId: 'RW-TRN-104',
            name: 'Prof. Neha Sharma',
            role: 'trainer',
            batch: 'Senior Faculty • AI & Growth Marketing',
          },
        });
      } else {
        setErrorMsg('Unable to connect to RizeWorld server. Please verify backend is running on 5001.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#E8EDF2] flex items-center justify-center p-3 sm:p-6 lg:p-10 font-sans selection:bg-blue-100">
      {/* Unified Joined Card: Left Image + Right Form with increased width and height */}
      <div className="w-full max-w-5xl md:min-h-[580px] bg-white rounded-[28px] sm:rounded-[40px] shadow-2xl border border-slate-200/80 overflow-hidden flex flex-col md:flex-row items-stretch">
        {/* Left Side: Student Girl Hero Illustration */}
        <div className="w-full md:w-1/2 bg-[#F3F7FA] p-5 sm:p-10 lg:p-12 flex items-center justify-center border-b md:border-b-0 md:border-r border-slate-100 relative">
          <div className="relative w-full max-w-[260px] sm:max-w-[380px] md:max-w-[420px] h-56 sm:h-[400px] md:h-[500px] flex items-center justify-center">
            <img
              src="./assets/student_girl_hero.png"
              alt="RizeWorld Student"
              className="w-full h-full object-contain drop-shadow-sm"
            />
          </div>
        </div>

        {/* Right Side: Clean Login Form */}
        <div className="w-full md:w-1/2 p-6 sm:p-10 lg:p-12 flex flex-col justify-center space-y-6 bg-white">
          {/* Brand Logo */}
          <div className="flex justify-center pt-1">
            <img
              src="./assets/rizeworld-logo.png"
              alt="RizeWorld Institute of AI & Digital Marketing"
              className="h-12 sm:h-14 w-auto object-contain"
              onError={(e) => {
                e.target.style.display = 'none';
              }}
            />
          </div>

          {/* Role Switcher Pill Bar */}
          <div className="bg-[#F0F4F8] p-1.5 rounded-full flex items-center justify-between">
            <button
              type="button"
              onClick={() => handleRoleSwitch('student')}
              className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-full text-xs font-bold transition-all ${
                role === 'student'
                  ? 'bg-white shadow-sm text-slate-900 font-extrabold'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <FiGraduationCap className="w-4 h-4" />
              <span>Student</span>
            </button>

            <button
              type="button"
              onClick={() => handleRoleSwitch('trainer')}
              className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-full text-xs font-bold transition-all ${
                role === 'trainer'
                  ? 'bg-white shadow-sm text-slate-900 font-extrabold'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <FiShield className="w-4 h-4" />
              <span>Trainer</span>
            </button>
          </div>

          {/* Form Container */}
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Error Message Alert */}
            {errorMsg && (
              <div className="p-3.5 bg-red-50 border border-red-200 rounded-2xl text-xs font-semibold text-red-600 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse flex-shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Field 1: User / ID Input */}
            <div className="bg-[#F8FAFC] border border-slate-200/80 rounded-2xl px-4 py-3.5 flex items-center gap-3 focus-within:border-blue-400 focus-within:ring-2 focus-within:ring-blue-100 transition-all">
              <FiUser className="w-4 h-4 text-slate-400 flex-shrink-0" />
              <input
                type="text"
                required
                value={instituteId}
                onChange={(e) => setInstituteId(e.target.value.toUpperCase())}
                placeholder={role === 'trainer' ? 'RW-TRN-104' : 'RW-STU-2026'}
                className="w-full bg-transparent text-sm font-bold font-mono text-slate-800 focus:outline-none placeholder-slate-400"
              />
            </div>

            {/* Field 2: Password Input */}
            <div className="bg-[#F8FAFC] border border-slate-200/80 rounded-2xl px-4 py-3.5 flex items-center justify-between focus-within:border-blue-400 focus-within:ring-2 focus-within:ring-blue-100 transition-all">
              <div className="flex items-center gap-3 flex-1 mr-2">
                <FiLock className="w-4 h-4 text-slate-400 flex-shrink-0" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full bg-transparent text-sm font-bold text-slate-800 focus:outline-none placeholder-slate-400"
                />
              </div>
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="text-slate-400 hover:text-slate-600 transition-colors p-1"
                title={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <FiEyeOff className="w-4 h-4" /> : <FiEye className="w-4 h-4" />}
              </button>
            </div>

            {/* Submit Action Button: Continue with Checkmark Pill */}
            <div className="pt-2">
              <button
                type="submit"
                disabled={loading}
                className="w-full bg-[#E9ECEF] hover:bg-[#DEE2E6] rounded-full p-2 flex items-center justify-between transition-all shadow-sm active:scale-[0.99] cursor-pointer disabled:opacity-60"
              >
                {/* Left Circular Checkmark Button */}
                <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-white shadow-md flex items-center justify-center text-slate-900 flex-shrink-0">
                  {loading ? (
                    <span className="w-4 h-4 border-2 border-slate-300 border-t-slate-900 rounded-full animate-spin" />
                  ) : (
                    <FiCheck className="w-5 h-5 stroke-[3] text-slate-900" />
                  )}
                </div>

                {/* Center Continue Text */}
                <span className="font-black text-sm sm:text-base text-slate-900 tracking-wide">
                  {loading ? 'Verifying...' : 'Continue'}
                </span>

                {/* Right Triple Chevrons › › › */}
                <div className="text-slate-400 text-sm font-bold tracking-tight pr-4 flex items-center gap-0.5 select-none">
                  <span>›</span>
                  <span>›</span>
                  <span>›</span>
                </div>
              </button>
            </div>
          </form>

          {/* 1-Click Quick Preset Helper for Seamless Testing */}
          <div className="pt-1 flex flex-wrap items-center justify-center gap-2 text-[11px] text-slate-400">
            <span>Preset:</span>
            <button
              type="button"
              onClick={() => {
                setRole('student');
                setInstituteId('RW-STU-2026');
                setPassword('rize12345');
              }}
              className="text-blue-600 font-bold hover:underline"
            >
              Aarav (Student)
            </button>
            <span>•</span>
            <button
              type="button"
              onClick={() => {
                setRole('trainer');
                setInstituteId('RW-TRN-104');
                setPassword('trainer123');
              }}
              className="text-blue-600 font-bold hover:underline"
            >
              Prof. Neha (Trainer)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
