import React, { useState, useEffect } from 'react';
import { getInitialApiBase, resolveWorkingApiBase } from '../apiConfig.js';

export default function LoginScreen({ onLoginSuccess }) {
  const [role, setRole] = useState('student'); // 'student' | 'trainer'
  const [instituteId, setInstituteId] = useState('');
  const [password, setPassword] = useState('');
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
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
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
      } else {
        onLoginSuccess(data);
      }
    } catch (err) {
      // Offline / Standalone phone test fallback if phone is not on the same Wi-Fi
      const normId = instituteId.trim().toUpperCase();
      const offlineStudents = {
        'RW-STU-2026': { name: 'Aarav Kumar', attendanceRate: 94 },
        'RW-STU-2027': { name: 'Priya Sharma', attendanceRate: 97 },
        'RW-STU-2028': { name: 'Rohan Mehta', attendanceRate: 91 },
        'RW-STU-2029': { name: 'Ananya Patel', attendanceRate: 96 },
        'RW-STU-2030': { name: 'Kabir Singh', attendanceRate: 89 },
        'RW-STU-2031': { name: 'Sneha Gupta', attendanceRate: 95 },
      };
      if (role === 'student' && offlineStudents[normId]) {
        onLoginSuccess({
          token: 'offline-demo-jwt-student',
          user: {
            instituteId: normId,
            name: offlineStudents[normId].name,
            role: 'student',
            batch: 'AI & Digital Marketing',
            attendanceRate: offlineStudents[normId].attendanceRate,
          },
        });
      } else if (role === 'trainer' && normId === 'RW-TRN-104') {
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
        setErrorMsg(
          'Cannot reach server. Connect phone to the same Wi-Fi (192.168.31.20) or use ID RW-STU-2026 / RW-TRN-104.'
        );
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="flex-1 flex flex-col justify-center bg-white px-6 pt-12 pb-8 select-none"
      style={{ fontFamily: "'Poppins', 'Plus Jakarta Sans', sans-serif" }}
    >
      <div className="w-full max-w-sm mx-auto space-y-6">
        {/* Clean Brand Logo */}
        <div className="flex flex-col items-center">
          <img
            src="./assets/rizeworld-logo.png"
            alt="RizeWorld Institute of AI & Digital Marketing"
            className="w-52 h-auto object-contain mb-1"
          />
        </div>

        {/* Title */}
        <div className="text-center space-y-1.5">
          <h1 className="text-[26px] font-bold text-slate-900 tracking-tight leading-tight">
            Welcome Back
          </h1>
          <p className="text-[13px] font-normal text-slate-500">
            Sign in with your Institute ID &amp; Password
          </p>
        </div>

        {/* Student vs Trainer Role Toggle Pill */}
        <div className="grid grid-cols-2 p-1.5 rounded-2xl bg-slate-100 border border-slate-200/80 text-[13px] font-semibold">
          <button
            type="button"
            onClick={() => handleRoleSwitch('student')}
            className={`py-2.5 rounded-xl transition-all flex items-center justify-center ${
              role === 'student'
                ? 'bg-[#0066FF] text-white shadow-md shadow-blue-500/25'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Student Login
          </button>
          <button
            type="button"
            onClick={() => handleRoleSwitch('trainer')}
            className={`py-2.5 rounded-xl transition-all flex items-center justify-center ${
              role === 'trainer'
                ? 'bg-[#2E7D32] text-white shadow-md shadow-green-700/25'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Trainer Login
          </button>
        </div>

        {/* Error Banner */}
        {errorMsg && (
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-[12px] font-medium flex items-start gap-2">
            <span className="font-bold">⚠️</span>
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Login Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Institute ID Field */}
          <div>
            <label className="block text-[13px] font-semibold text-slate-700 mb-1.5">
              {role === 'student' ? 'Student ID' : 'Trainer ID'}
            </label>
            <input
              type="text"
              required
              value={instituteId}
              onChange={(e) => setInstituteId(e.target.value)}
              placeholder={role === 'student' ? 'Enter Student ID' : 'Enter Trainer ID'}
              className="w-full px-4 py-3.5 text-[14px] rounded-xl border border-slate-300 bg-slate-50 text-slate-900 font-medium tracking-wide uppercase placeholder:normal-case placeholder:font-normal placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0066FF] focus:border-transparent transition"
            />
          </div>

          {/* Password Field */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-[13px] font-semibold text-slate-700">Password</label>
              <button
                type="button"
                onClick={() =>
                  alert('Please contact RizeWorld Institute Admin Desk to reset your ID password.')
                }
                className="text-[12px] font-medium text-[#0066FF] hover:underline"
              >
                Forgot Password?
              </button>
            </div>
            <div className="relative flex items-center">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full pl-4 pr-16 py-3.5 text-[14px] rounded-xl border border-slate-300 bg-slate-50 text-slate-900 font-medium placeholder:font-normal placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0066FF] focus:border-transparent transition"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 px-2.5 py-1 rounded-lg text-[11px] font-semibold tracking-wider text-slate-600 hover:bg-slate-200/60 transition"
              >
                {showPassword ? 'HIDE' : 'SHOW'}
              </button>
            </div>
          </div>

          {/* Primary Login Button */}
          <button
            type="submit"
            disabled={loading}
            className={`w-full py-3.5 rounded-xl text-[15px] font-semibold tracking-wide text-white shadow-lg transition-all flex items-center justify-center ${
              role === 'student'
                ? 'bg-gradient-to-r from-[#F15A24] to-[#FF7043] shadow-orange-500/30 hover:opacity-95'
                : 'bg-gradient-to-r from-[#2E7D32] to-[#43A047] shadow-green-700/30 hover:opacity-95'
            } ${loading ? 'opacity-70 cursor-wait' : ''}`}
          >
            {loading
              ? 'Signing In...'
              : role === 'student'
              ? 'Login as Student'
              : 'Login as Trainer'}
          </button>
        </form>
      </div>
    </div>
  );
}
