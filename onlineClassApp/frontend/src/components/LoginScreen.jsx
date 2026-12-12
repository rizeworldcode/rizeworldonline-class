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
  FiChevronRight,
  FiSparkles,
} from './icons.jsx';

export default function LoginScreen({ onLoginSuccess }) {
  const [role, setRole] = useState('student'); // 'student' | 'trainer'
  const [instituteId, setInstituteId] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState(() => {
    try {
      const msg = sessionStorage.getItem('rizeworld_auth_notice') || '';
      if (msg) sessionStorage.removeItem('rizeworld_auth_notice');
      return msg;
    } catch (e) {
      return '';
    }
  });
  const [apiBase, setApiBase] = useState(getInitialApiBase());

  useEffect(() => {
    resolveWorkingApiBase().then((host) => setApiBase(host));
  }, []);

  const handleRoleSwitch = (selectedRole) => {
    setRole(selectedRole);
    setErrorMsg('');
    setInstituteId('');
    setPassword('');
  };

  const handleSubmit = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    setErrorMsg('');
    setLoading(true);

    try {
      const activeHost = await resolveWorkingApiBase();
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
      } else if (
        data?.user?.role === 'student' &&
        (data.user.isOnlineStudent === false ||
          (data.user.batchMode && String(data.user.batchMode).trim().toLowerCase() !== 'online'))
      ) {
        setErrorMsg(
          `Access denied: "${data.user.batch || 'Your batch'}" is not an Online Batch. Only Online Batch students can login.`
        );
      } else {
        onLoginSuccess(data);
      }
    } catch (err) {
      setErrorMsg('Unable to connect to RizeWorld server. Please check backend connection on port 5001.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="flex-1 flex flex-col bg-[#E5E9EC] h-full overflow-y-auto select-none relative justify-between"
      style={{ fontFamily: "'Poppins', 'Plus Jakarta Sans', sans-serif" }}
    >
      {/* Top Section: Student Illustration with Concentric Pastel Arcs (Exact match to Image 2) */}
      <div className="flex-1 min-h-[220px] max-h-[340px] relative flex items-center justify-center overflow-hidden pt-4 pb-0">
        <img
          src="/assets/student_girl_hero.png"
          alt="Student Onboarding"
          className="h-full max-h-[320px] w-auto object-contain drop-shadow-md select-none pointer-events-none"
        />
      </div>

      {/* Bottom Sheet Card: Thrilled to Join Your Learning Journey (Exact match to Image 1) */}
      <div className="bg-white rounded-t-[38px] px-6 pt-6 pb-6 shadow-[0_-12px_40px_rgba(0,0,0,0.08)] space-y-3.5 shrink-0">
        {/* RizeWorld Institute Logo */}
        <div className="flex justify-center -mt-1 mb-2">
          <img
            src="/assets/rizeworld-logo.png"
            alt="RizeWorld Institute of AI & Digital Marketing"
            className="w-48 h-auto object-contain"
          />
        </div>

        {/* Role Segment Tabs */}
        <div className="flex bg-slate-100 p-1 rounded-full max-w-[280px] mx-auto">
          <button
            type="button"
            onClick={() => handleRoleSwitch('student')}
            className={`flex-1 py-2 rounded-full text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
              role === 'student'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            <FiGraduationCap size={14} />
            <span>Student</span>
          </button>
          <button
            type="button"
            onClick={() => handleRoleSwitch('trainer')}
            className={`flex-1 py-2 rounded-full text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
              role === 'trainer'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            <FiShield size={14} />
            <span>Trainer</span>
          </button>
        </div>

        {/* Form Inputs */}
        <form onSubmit={handleSubmit} className="space-y-3 pt-1">
          {errorMsg && (
            <div className="bg-red-50 border border-red-200 text-red-600 text-xs px-3.5 py-2 rounded-2xl text-center font-medium">
              {errorMsg}
            </div>
          )}

          {/* ID Input */}
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-slate-400">
              <FiUser size={16} />
            </div>
            <input
              type="text"
              value={instituteId}
              onChange={(e) => setInstituteId(e.target.value)}
              placeholder={role === 'student' ? 'Student ID (e.g. RW-6678)' : 'Trainer ID (e.g. RW-TRN-104)'}
              required
              className="w-full pl-11 pr-4 py-3 rounded-2xl bg-slate-50 border border-slate-200 text-slate-900 text-xs font-semibold placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-slate-900 transition"
            />
          </div>

          {/* Password Input */}
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-slate-400">
              <FiLock size={16} />
            </div>
            <input
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              required
              className="w-full pl-11 pr-11 py-3 rounded-2xl bg-slate-50 border border-slate-200 text-slate-900 text-xs font-semibold placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-slate-900 transition"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute inset-y-0 right-0 pr-4 flex items-center text-slate-400 hover:text-slate-700"
            >
              {showPassword ? <FiEyeOff size={16} /> : <FiEye size={16} />}
            </button>
          </div>

          {/* Continue Slider Button (Exact Match to Image 2) */}
          <button
            type="submit"
            disabled={loading}
            className="w-full h-15 rounded-full bg-[#EAEAEA] hover:bg-slate-200 p-1.5 flex items-center justify-between shadow-inner active:scale-[0.99] transition-all group mt-2"
          >
            {/* Left Circle with Checkmark */}
            <div className="w-12 h-12 rounded-full bg-white shadow-md flex items-center justify-center text-slate-900 font-black group-hover:scale-105 transition-transform">
              {loading ? (
                <span className="animate-spin text-xs">⌛</span>
              ) : (
                <FiCheck size={20} strokeWidth={2.5} />
              )}
            </div>

            {/* Center Text */}
            <span className="font-bold text-slate-800 text-sm tracking-wide">
              Continue
            </span>

            {/* Right Chevron Arrows */}
            <div className="flex items-center text-slate-400 pr-3 gap-0.5 group-hover:translate-x-1 transition-transform">
              <FiChevronRight size={15} className="opacity-40" />
              <FiChevronRight size={15} className="opacity-70" />
              <FiChevronRight size={15} />
            </div>
          </button>
        </form>
      </div>
    </div>
  );
}
