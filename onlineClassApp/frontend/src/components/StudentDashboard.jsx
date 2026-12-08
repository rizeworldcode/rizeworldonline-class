import React, { useState, useEffect, useRef, useMemo } from 'react';
import { io } from 'socket.io-client';
import { getInitialApiBase, resolveWorkingApiBase } from '../apiConfig.js';
import {
  FiBookOpen,
  FiDownload,
  FiClock,
  FiCalendar,
  FiCheckCircle,
  FiCheck,
  FiX,
  FiFileText,
  FiBell,
  FiPlay,
  FiLogOut,
  FiUser,
  FiRadio,
  FiAlertCircle,
  FiVideo,
  FiHome,
  FiTrendingUp,
  FiMessageSquare,
  FiMenu,
  FiMoreHorizontal,
  FiChevronDown,
  FiArrowUpRight,
  FiCompass,
  FiArrowLeft,
  FiZap,
  FiFeather,
  FiRotateCcw,
  FiSparkles,
  FiSend,
  FiShare2,
  FiActivity,
  FiArrowRight,
  FiSearch,
  FiCode,
  FiEdit3,
  FiCamera,
  FiUploadCloud,
} from './icons.jsx';
import {
  SiMeta,
  SiReact,
  SiGoogleads,
  SiZapier,
  SiGoogle,
} from 'react-icons/si';
import { TbBrandAdobePhotoshop, TbPalette } from 'react-icons/tb';
import { FiAward, FiTarget, FiCpu } from 'react-icons/fi';

// 1. Live Class Session fallback (null so only real classes appear)
const FALLBACK_LIVE_SESSION = null;

// 1.5. Fallback Upcoming Classes (empty so only real backend classes appear)
const FALLBACK_UPCOMING_SESSIONS = [];


// 2. Class Schedule Days - Dynamic Real Date Generation Starting from Today
const DAY_ABBRS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_FULLS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const getRealWeekDays = () => {
  const now = new Date();
  const days = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(now);
    d.setDate(now.getDate() + i);
    days.push({
      index: i,
      day: DAY_ABBRS[d.getDay()],
      fullDay: DAY_FULLS[d.getDay()],
      date: String(d.getDate()),
      month: MONTH_NAMES[d.getMonth()],
      year: d.getFullYear(),
      dateKey: `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`,
      displayMonthYear: `${MONTH_NAMES[d.getMonth()]} ${d.getFullYear()}`,
      dateBadge: `${DAY_ABBRS[d.getDay()]} ${d.getDate()} ${MONTH_NAMES[d.getMonth()]}`,
      isToday: i === 0,
      dots: i === 0 ? 4 : (i % 2 === 0 ? 3 : 4),
    });
  }
  return days;
};

const WEEK_DAYS = getRealWeekDays();

// 3. Dynamic Daily Schedule & Timeline per Date (100% AI & Digital Marketing)
const SCHEDULE_TEMPLATES = [
  {
    dayName: 'Sunday',
    hero: {
      title: 'AI Prompt Engineering & Meta Ads Scaling',
      batch: 'AI & Digital Marketing • Batch 2026-A1',
      trainer: 'Prof. Neha Sharma',
      status: 'Live Class in Session',
      isLive: true,
      timeSlot: '12:00 PM – 01:30 PM',
      step: 'Step 06/10',
      percent: '60%',
      knobLeft: '58%',
    },
    timeline: [
      {
        time: '8:00',
        sessions: [
          {
            id: 'TL-17-1',
            title: 'Meta Ads ROAS',
            slot: '8:00-8:30',
            bg: 'bg-[#EAF7EE]',
            border: 'border-[#D5EED8]',
            badgeBg: 'bg-[#DCF3E2]',
            textColor: 'text-[#1D6335]',
            category: 'Paid Social',
          },
          {
            id: 'TL-17-2',
            title: 'AI Prompting',
            slot: '8:30-9:00',
            bg: 'bg-[#FFF0F3]',
            border: 'border-[#FFE0E7]',
            badgeBg: 'bg-[#FFD9E2]',
            textColor: 'text-[#B22234]',
            category: 'Generative AI',
          },
        ],
      },
      {
        time: '10:00',
        sessions: [
          {
            id: 'TL-17-3',
            title: 'Google P-Max',
            slot: '10:00-10:30',
            bg: 'bg-[#F4ECF9]',
            border: 'border-[#E8D8F4]',
            badgeBg: 'bg-[#EBD8F7]',
            textColor: 'text-[#6B21A8]',
            category: 'Search & PPC',
          },
        ],
      },
      {
        time: '12:00',
        sessions: [
          {
            id: 'TL-17-4',
            title: 'Funnel Automation',
            slot: '12:00-1:00',
            bg: 'bg-[#FFF4EB]',
            border: 'border-[#FEE3D2]',
            badgeBg: 'bg-[#FEDCC5]',
            textColor: 'text-[#C2410C]',
            category: 'Growth Marketing',
          },
        ],
      },
    ],
  },
  {
    dayName: 'Monday',
    hero: {
      title: 'Advanced SEO & Schema Markup Masterclass',
      batch: 'AI & Digital Marketing (1/2)',
      trainer: 'Prof. Vikram Sen',
      status: 'Scheduled • 09:00 AM',
      isLive: false,
      timeSlot: '09:00 AM – 11:30 AM',
      step: 'Step 03/10',
      percent: '30%',
      knobLeft: '28%',
    },
    timeline: [
      {
        time: '9:00',
        sessions: [
          {
            id: 'TL-18-1',
            title: 'Keyword Clustering',
            slot: '9:00-9:45',
            bg: 'bg-[#EAF7EE]',
            border: 'border-[#D5EED8]',
            badgeBg: 'bg-[#DCF3E2]',
            textColor: 'text-[#1D6335]',
            category: 'Technical SEO',
          },
        ],
      },
      {
        time: '11:00',
        sessions: [
          {
            id: 'TL-18-2',
            title: 'ChatGPT Copywriting',
            slot: '11:00-11:45',
            bg: 'bg-[#FFF0F3]',
            border: 'border-[#FFE0E7]',
            badgeBg: 'bg-[#FFD9E2]',
            textColor: 'text-[#B22234]',
            category: 'Content AI',
          },
          {
            id: 'TL-18-3',
            title: 'SERP Analytics',
            slot: '11:45-12:30',
            bg: 'bg-[#F4ECF9]',
            border: 'border-[#E8D8F4]',
            badgeBg: 'bg-[#EBD8F7]',
            textColor: 'text-[#6B21A8]',
            category: 'Search Strategy',
          },
        ],
      },
      {
        time: '2:00',
        sessions: [
          {
            id: 'TL-18-4',
            title: 'Backlink Outreach',
            slot: '2:00-3:00',
            bg: 'bg-[#FFF4EB]',
            border: 'border-[#FEE3D2]',
            badgeBg: 'bg-[#FEDCC5]',
            textColor: 'text-[#C2410C]',
            category: 'Link Building',
          },
        ],
      },
    ],
  },
  {
    dayName: 'Tuesday',
    hero: {
      title: 'Meta Conversions API & Custom Audience Lab',
      batch: 'AI & Digital Marketing (2/2)',
      trainer: 'Prof. Neha Sharma',
      status: 'Scheduled • 08:30 AM',
      isLive: false,
      timeSlot: '08:30 AM – 10:45 AM',
      step: 'Step 04/10',
      percent: '40%',
      knobLeft: '38%',
    },
    timeline: [
      {
        time: '8:30',
        sessions: [
          {
            id: 'TL-19-1',
            title: 'CAPI Webhook Setup',
            slot: '8:30-9:15',
            bg: 'bg-[#F4ECF9]',
            border: 'border-[#E8D8F4]',
            badgeBg: 'bg-[#EBD8F7]',
            textColor: 'text-[#6B21A8]',
            category: 'Data Tracking',
          },
        ],
      },
      {
        time: '10:30',
        sessions: [
          {
            id: 'TL-19-2',
            title: 'Lookalike Audiences',
            slot: '10:30-11:15',
            bg: 'bg-[#EAF7EE]',
            border: 'border-[#D5EED8]',
            badgeBg: 'bg-[#DCF3E2]',
            textColor: 'text-[#1D6335]',
            category: 'Meta Targeting',
          },
          {
            id: 'TL-19-3',
            title: 'Creative Fatigue AI',
            slot: '11:15-12:00',
            bg: 'bg-[#FFF0F3]',
            border: 'border-[#FFE0E7]',
            badgeBg: 'bg-[#FFD9E2]',
            textColor: 'text-[#B22234]',
            category: 'Ad Analytics',
          },
        ],
      },
      {
        time: '1:00',
        sessions: [
          {
            id: 'TL-19-4',
            title: 'E-com ROAS Audit',
            slot: '1:00-2:00',
            bg: 'bg-[#FFF4EB]',
            border: 'border-[#FEE3D2]',
            badgeBg: 'bg-[#FEDCC5]',
            textColor: 'text-[#C2410C]',
            category: 'E-commerce',
          },
        ],
      },
    ],
  },
  {
    dayName: 'Wednesday',
    hero: {
      title: 'Google Search Ads & YouTube Video In-Stream',
      batch: 'AI & Digital Marketing (1/2)',
      trainer: 'Prof. Rohan Mehta',
      status: 'Scheduled • 08:00 AM',
      isLive: false,
      timeSlot: '08:00 AM – 10:30 AM',
      step: 'Step 05/10',
      percent: '50%',
      knobLeft: '48%',
    },
    timeline: [
      {
        time: '8:00',
        sessions: [
          {
            id: 'TL-20-1',
            title: 'Search Bid Strategies',
            slot: '8:00-8:45',
            bg: 'bg-[#EAF7EE]',
            border: 'border-[#D5EED8]',
            badgeBg: 'bg-[#DCF3E2]',
            textColor: 'text-[#1D6335]',
            category: 'PPC Bidding',
          },
        ],
      },
      {
        time: '10:00',
        sessions: [
          {
            id: 'TL-20-2',
            title: 'YouTube Ad Hooks',
            slot: '10:00-10:45',
            bg: 'bg-[#FFF4EB]',
            border: 'border-[#FEE3D2]',
            badgeBg: 'bg-[#FEDCC5]',
            textColor: 'text-[#C2410C]',
            category: 'Video Ads',
          },
          {
            id: 'TL-20-3',
            title: 'AI Video Scripts',
            slot: '10:45-11:30',
            bg: 'bg-[#FFF0F3]',
            border: 'border-[#FFE0E7]',
            badgeBg: 'bg-[#FFD9E2]',
            textColor: 'text-[#B22234]',
            category: 'Scriptwriting',
          },
        ],
      },
      {
        time: '12:30',
        sessions: [
          {
            id: 'TL-20-4',
            title: 'Quality Score Hacks',
            slot: '12:30-1:30',
            bg: 'bg-[#F4ECF9]',
            border: 'border-[#E8D8F4]',
            badgeBg: 'bg-[#EBD8F7]',
            textColor: 'text-[#6B21A8]',
            category: 'Optimization',
          },
        ],
      },
    ],
  },
  {
    dayName: 'Thursday',
    hero: {
      title: 'Email Marketing & Zapier Automation Workflows',
      batch: 'AI & Digital Marketing (2/2)',
      trainer: 'Prof. Ananya Roy',
      status: 'Scheduled • 09:00 AM',
      isLive: false,
      timeSlot: '09:00 AM – 11:30 AM',
      step: 'Step 07/10',
      percent: '70%',
      knobLeft: '68%',
    },
    timeline: [
      {
        time: '9:00',
        sessions: [
          {
            id: 'TL-21-1',
            title: 'Nurture Sequences',
            slot: '9:00-9:45',
            bg: 'bg-[#FFF0F3]',
            border: 'border-[#FFE0E7]',
            badgeBg: 'bg-[#FFD9E2]',
            textColor: 'text-[#B22234]',
            category: 'Email Marketing',
          },
          {
            id: 'TL-21-2',
            title: 'Klaviyo Flows',
            slot: '9:45-10:30',
            bg: 'bg-[#EAF7EE]',
            border: 'border-[#D5EED8]',
            badgeBg: 'bg-[#DCF3E2]',
            textColor: 'text-[#1D6335]',
            category: 'Retention CRM',
          },
        ],
      },
      {
        time: '11:30',
        sessions: [
          {
            id: 'TL-21-3',
            title: 'Zapier AI Webhooks',
            slot: '11:30-12:30',
            bg: 'bg-[#F4ECF9]',
            border: 'border-[#E8D8F4]',
            badgeBg: 'bg-[#EBD8F7]',
            textColor: 'text-[#6B21A8]',
            category: 'Lead Automation',
          },
        ],
      },
      {
        time: '3:00',
        sessions: [
          {
            id: 'TL-21-4',
            title: 'Cold Deliverability',
            slot: '3:00-4:00',
            bg: 'bg-[#FFF4EB]',
            border: 'border-[#FEE3D2]',
            badgeBg: 'bg-[#FEDCC5]',
            textColor: 'text-[#C2410C]',
            category: 'Outbound Ops',
          },
        ],
      },
    ],
  },
  {
    dayName: 'Friday',
    hero: {
      title: 'AI Influencer Outreach & UGC Performance Scaling',
      batch: 'AI & Digital Marketing (2/2)',
      trainer: 'Prof. Neha Sharma',
      status: 'Scheduled • 08:00 AM',
      isLive: false,
      timeSlot: '08:00 AM – 10:15 AM',
      step: 'Step 08/10',
      percent: '80%',
      knobLeft: '78%',
    },
    timeline: [
      {
        time: '8:00',
        sessions: [
          {
            id: 'TL-22-1',
            title: 'AI UGC Scripting',
            slot: '8:00-8:45',
            bg: 'bg-[#FFF4EB]',
            border: 'border-[#FEE3D2]',
            badgeBg: 'bg-[#FEDCC5]',
            textColor: 'text-[#C2410C]',
            category: 'UGC Content',
          },
          {
            id: 'TL-22-2',
            title: 'Reels Algorithm',
            slot: '8:45-9:30',
            bg: 'bg-[#FFF0F3]',
            border: 'border-[#FFE0E7]',
            badgeBg: 'bg-[#FFD9E2]',
            textColor: 'text-[#B22234]',
            category: 'Short Video',
          },
        ],
      },
      {
        time: '10:00',
        sessions: [
          {
            id: 'TL-22-3',
            title: 'Creator Contracts',
            slot: '10:00-10:45',
            bg: 'bg-[#EAF7EE]',
            border: 'border-[#D5EED8]',
            badgeBg: 'bg-[#DCF3E2]',
            textColor: 'text-[#1D6335]',
            category: 'Influencer Ops',
          },
        ],
      },
      {
        time: '1:00',
        sessions: [
          {
            id: 'TL-22-4',
            title: 'Retention Curves',
            slot: '1:00-2:00',
            bg: 'bg-[#F4ECF9]',
            border: 'border-[#E8D8F4]',
            badgeBg: 'bg-[#EBD8F7]',
            textColor: 'text-[#6B21A8]',
            category: 'Video Analytics',
          },
        ],
      },
    ],
  },
  {
    dayName: 'Saturday',
    hero: {
      title: 'Live Campaign Launch & Client Pitch Capstone Lab',
      batch: 'AI & Digital Marketing (Capstone)',
      trainer: 'Director Aman Verma',
      status: 'Scheduled • 10:00 AM',
      isLive: false,
      timeSlot: '10:00 AM – 01:00 PM',
      step: 'Step 10/10',
      percent: '100%',
      knobLeft: '96%',
    },
    timeline: [
      {
        time: '10:00',
        sessions: [
          {
            id: 'TL-23-1',
            title: 'Client Pitch Deck',
            slot: '10:00-11:00',
            bg: 'bg-[#EAF7EE]',
            border: 'border-[#D5EED8]',
            badgeBg: 'bg-[#DCF3E2]',
            textColor: 'text-[#1D6335]',
            category: 'Capstone Pitch',
          },
          {
            id: 'TL-23-2',
            title: 'Live Budgeting',
            slot: '11:00-11:45',
            bg: 'bg-[#F4ECF9]',
            border: 'border-[#E8D8F4]',
            badgeBg: 'bg-[#EBD8F7]',
            textColor: 'text-[#6B21A8]',
            category: 'Ad Budgeting',
          },
        ],
      },
      {
        time: '1:00',
        sessions: [
          {
            id: 'TL-23-3',
            title: 'Agency Retainers',
            slot: '1:00-2:00',
            bg: 'bg-[#FFF4EB]',
            border: 'border-[#FEE3D2]',
            badgeBg: 'bg-[#FEDCC5]',
            textColor: 'text-[#C2410C]',
            category: 'Agency Growth',
          },
        ],
      },
    ],
  },
];

// Map templates dynamically to real days
export const buildScheduleByDay = (wDays) => {
  const map = {};
  (wDays || []).forEach((wDay, idx) => {
    const tpl = SCHEDULE_TEMPLATES[idx % SCHEDULE_TEMPLATES.length];
    map[wDay.date] = {
      ...tpl,
      dayName: wDay.fullDay,
      month: wDay.month,
      dateBadge: wDay.dateBadge,
    };
  });
  return map;
};

const SCHEDULE_BY_DAY = buildScheduleByDay(WEEK_DAYS);

// Helper to render subject-specific icons for AI & Digital Marketing using react-icons
const renderLessonIcon = (type) => {
  switch (type) {
    case 'meta-ads':
      return (
        <div className="w-8 h-8 flex items-center justify-center">
          <SiMeta className="text-[#0081FB] text-[22px]" />
        </div>
      );
    case 'ai-prompt':
    case 'code':
      return (
        <div className="w-8 h-8 flex items-center justify-center">
          <FiCode className="text-[#9333EA] text-[22px] stroke-[2.5]" />
        </div>
      );
    case 'capstone':
      return (
        <div className="w-8 h-8 flex items-center justify-center">
          <FiAward className="text-[#059669] text-[22px] stroke-[2.5]" />
        </div>
      );
    case 'seo':
      return (
        <div className="w-8 h-8 flex items-center justify-center">
          <FiTrendingUp className="text-[#10B981] text-[22px] stroke-[2.5]" />
        </div>
      );
    case 'google-ads':
      return (
        <div className="w-8 h-8 flex items-center justify-center">
          <SiGoogleads className="text-[#EA4335] text-[22px]" />
        </div>
      );
    case 'funnels':
      return (
        <div className="w-8 h-8 flex items-center justify-center">
          <SiZapier className="text-[#FF4A00] text-[22px]" />
        </div>
      );
    default:
      return (
        <div className="w-8 h-8 flex items-center justify-center">
          <FiBookOpen className="text-slate-600 text-[22px]" />
        </div>
      );
  }
};

// 4. Upcoming Classes Schedule (Sequential: Today -> Tomorrow / Next Day -> Subsequent Days)
export const buildUpcomingClasses = (wDays) => [
  {
    id: 'CLS-1',
    dayLabel: 'Today (Live)',
    dateBadge: wDays?.[0]?.dateBadge || 'Today',
    timeSlot: '12:00 PM – 01:30 PM',
    title: 'AI Prompt Engineering & Meta Ads Scaling',
    category: 'Paid Social & Gen AI',
    trainer: 'Prof. Neha Sharma',
    status: 'Live Now',
    isLive: true,
    tagBg: 'bg-emerald-100 text-emerald-800 border border-emerald-200 font-extrabold',
    iconType: 'ai-prompt',
    iconBg: 'bg-[#F4EFFE] border border-purple-100 shadow-sm',
  },
  {
    id: 'CLS-UP-101',
    dayLabel: 'Today',
    dateBadge: wDays?.[0]?.dateBadge || 'Today',
    timeSlot: 'Today • 05:00 PM',
    title: 'Meta Performance Max Ads',
    category: 'Marketing',
    trainer: 'Prof. Neha Sharma',
    status: 'Scheduled',
    isLive: false,
    tagBg: 'bg-blue-100 text-blue-900 border border-blue-200 font-black',
    iconType: 'meta-ads',
    iconBg: 'bg-[#E8F4FD] border border-sky-100 shadow-sm',
  },
  {
    id: 'CLS-UP-102',
    dayLabel: 'Today',
    dateBadge: wDays?.[0]?.dateBadge || 'Today',
    timeSlot: 'Today • 02:30 PM',
    title: 'Google Search Ads & Keyword Bidding',
    category: 'Marketing',
    trainer: 'Rajesh Verma',
    status: 'Scheduled',
    isLive: false,
    tagBg: 'bg-sky-100 text-sky-800 border border-sky-200 font-bold',
    iconType: 'google-ads',
    iconBg: 'bg-[#FEF3C7] border border-amber-100 shadow-sm',
  },
  {
    id: 'CLS-UP-103',
    dayLabel: 'Tomorrow',
    dateBadge: wDays?.[1]?.dateBadge || 'Tomorrow',
    timeSlot: 'Tomorrow • 11:00 AM',
    title: 'ChatGPT Automation for Social Media',
    category: 'Investing',
    trainer: 'Prof. Neha Sharma',
    status: 'Scheduled',
    isLive: false,
    tagBg: 'bg-purple-100 text-purple-800 border border-purple-200 font-bold',
    iconType: 'ai-prompt',
    iconBg: 'bg-[#F4EFFE] border border-purple-100 shadow-sm',
  },
  {
    id: 'CLS-UP-104',
    dayLabel: 'Tomorrow',
    dateBadge: wDays?.[1]?.dateBadge || 'Tomorrow',
    timeSlot: 'Tomorrow • 04:00 PM',
    title: 'SEO Audit & AI Content Ranking',
    category: 'Finance',
    trainer: 'Vikram Mehta',
    status: 'Scheduled',
    isLive: false,
    tagBg: 'bg-amber-100 text-amber-900 border border-amber-300 font-black',
    iconType: 'seo',
    iconBg: 'bg-[#E6F9F0] border border-emerald-100 shadow-sm',
  },
];

const UPCOMING_CLASSES = buildUpcomingClasses(WEEK_DAYS);

// 5. Real Study Notes (fetched from backend only)
const FALLBACK_NOTES = [];

// 6. Institute Courses from User Syllabus
const OUR_COURSES_LIST = [
  {
    id: 'seo',
    title: 'SEO Course',
    subtitle: 'Rank Higher. Grow Faster.',
    cardBg: 'bg-[#FFF4EB] border-[#FEE3D2]',
    iconBg: 'bg-[#FEDCC5] text-amber-700',
    iconType: 'seo',
  },
  {
    id: 'smm',
    title: 'Social Media Marketing',
    subtitle: 'Viral Reach & Brand Scale',
    cardBg: 'bg-[#F0F5FF] border-[#DCE8FE]',
    iconBg: 'bg-[#DCE8FE] text-blue-600',
    iconType: 'smm',
  },
  {
    id: 'performance',
    title: 'Performance Marketing',
    subtitle: 'Paid Ads, ROAS & Funnels',
    cardBg: 'bg-[#FFF5ED] border-[#FEDCC5]',
    iconBg: 'bg-[#FFE2D1] text-orange-600',
    iconType: 'performance',
  },
  {
    id: 'webdev',
    title: 'Website Development',
    subtitle: 'Code. Build. Innovate.',
    cardBg: 'bg-[#FEFCE8] border-[#FEF08A]/80',
    iconBg: 'bg-[#FEF08A] text-amber-800',
    iconType: 'webdev',
  },
  {
    id: 'graphic',
    title: 'Graphic Design',
    subtitle: 'Design. Create. Inspire.',
    cardBg: 'bg-[#EAF7EE] border-[#D5EED8]',
    iconBg: 'bg-[#DCF3E2] text-emerald-700',
    iconType: 'graphic',
  },
  {
    id: 'video',
    title: 'Video Editing',
    subtitle: 'Reels, YouTube & Premiere',
    cardBg: 'bg-[#F4EFFE] border-[#EADBFD]',
    iconBg: 'bg-[#EADBFD] text-purple-700',
    iconType: 'video',
  },
  {
    id: 'ai-marketing',
    title: 'AI Digital Marketing',
    subtitle: 'Automation, GenAI & Future Strategy',
    cardBg: 'bg-gradient-to-r from-[#DCFCE7] via-[#E6F9F0] to-[#E0F2FE] border-[#BBF7D0]',
    iconBg: 'bg-emerald-100 text-emerald-800',
    iconType: 'ai-marketing',
    featured: true,
  },
];

const renderCourseCardIcon = (iconType) => {
  switch (iconType) {
    case 'seo':
      return <FiSearch size={18} />;
    case 'smm':
      return <SiMeta size={18} />;
    case 'performance':
      return <FiTarget size={18} />;
    case 'webdev':
      return <FiCode size={18} />;
    case 'graphic':
      return <TbPalette size={19} />;
    case 'video':
      return <FiVideo size={18} />;
    case 'ai-marketing':
      return <FiCpu size={19} />;
    default:
      return <FiBookOpen size={18} />;
  }
};

const sanitizeStudentAvatar = (url) => {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed || /avatar_boy\.png$/i.test(trimmed)) return '';
  return trimmed;
};

function StudentAvatarVisual({ src, alt = 'Student', iconSize = 22 }) {
  const [imgErr, setImgErr] = useState(false);

  useEffect(() => {
    setImgErr(false);
  }, [src]);

  if (src && !imgErr) {
    return (
      <img
        src={src}
        alt={alt}
        className="w-full h-full object-cover object-top"
        onError={() => setImgErr(true)}
      />
    );
  }
  return (
    <div className="w-full h-full flex items-center justify-center bg-slate-100 text-slate-400">
      <FiUser size={iconSize} />
    </div>
  );
}

export default function StudentDashboard({ user, onLogout, onJoinLive, onUpdateUser }) {
  const [liveSession, setLiveSession] = useState(FALLBACK_LIVE_SESSION);
  const [activeNav, setActiveNav] = useState('home'); // 'home' | 'lessons' | 'notes' | 'profile'
  const [weekDays, setWeekDays] = useState(getRealWeekDays);
  const [selectedDay, setSelectedDay] = useState(() => getRealWeekDays()[0]?.date || '27');
  const [reminderToast, setReminderToast] = useState('');
  const [lessonFilter, setLessonFilter] = useState('all'); // 'all' | 'today' | 'tomorrow'
  const [isSavingAvatar, setIsSavingAvatar] = useState(false);

  // Student Profile State (Only Avatar is editable by Student; Name, ID, Batch are managed by Institute)
  const [studentProfile, setStudentProfile] = useState(() => {
    const dbAvatar = sanitizeStudentAvatar(user?.avatarUrl || user?.avatar);
    const coursesList = Array.isArray(user?.courses) && user.courses.length > 0 ? user.courses : [];
    const courseLabel =
      coursesList.length > 0
        ? coursesList.join(', ')
        : user?.courseDuration
        ? `${user.courseDuration} Course`
        : 'AI & Digital Marketing';
    const completedCount = Array.isArray(user?.completedModules) ? user.completedModules.length : 0;

    return {
      name: user?.name || 'Student',
      avatarUrl: dbAvatar,
      bio: `${courseLabel}${user?.courseDuration ? ` • ${user.courseDuration}` : ''}`,
      instituteId: user?.instituteId || 'RW-STU',
      batch: user?.batch || courseLabel,
      courses: coursesList,
      courseLabel,
      courseDuration: user?.courseDuration || '',
      phone: user?.phone || 'Not provided',
      email: user?.email || 'Not provided',
      address: user?.address || '',
      trainerName: user?.trainerName || '',
      totalFee: typeof user?.totalFee === 'number' ? user.totalFee : null,
      totalPaidFee: typeof user?.totalPaidFee === 'number' ? user.totalPaidFee : null,
      pendingFee: typeof user?.pendingFee === 'number' ? user.pendingFee : null,
      feesStatus: user?.feesStatus || 'Active',
      attendanceRate: user?.attendanceRate || 94,
      totalClasses: user?.admissionsCount || 1,
      completedModules: completedCount > 0 ? `${completedCount} Done` : 'Active',
    };
  });

  useEffect(() => {
    if (user?.instituteId) {
      const dbAvatar = sanitizeStudentAvatar(user?.avatarUrl || user?.avatar);
      const coursesList = Array.isArray(user.courses) && user.courses.length > 0 ? user.courses : [];
      const courseLabel =
        coursesList.length > 0
          ? coursesList.join(', ')
          : user.courseDuration
          ? `${user.courseDuration} Course`
          : 'AI & Digital Marketing';
      const completedCount = Array.isArray(user.completedModules) ? user.completedModules.length : 0;

      setStudentProfile((prev) => ({
        ...prev,
        name: user.name || prev.name,
        avatarUrl: dbAvatar,
        bio: `${courseLabel}${user.courseDuration ? ` • ${user.courseDuration}` : ''}`,
        instituteId: user.instituteId,
        batch: user.batch || courseLabel,
        courses: coursesList,
        courseLabel,
        courseDuration: user.courseDuration || '',
        phone: user.phone || prev.phone,
        email: user.email || prev.email,
        address: user.address || '',
        trainerName: user.trainerName || '',
        totalFee: typeof user.totalFee === 'number' ? user.totalFee : prev.totalFee,
        totalPaidFee: typeof user.totalPaidFee === 'number' ? user.totalPaidFee : prev.totalPaidFee,
        pendingFee: typeof user.pendingFee === 'number' ? user.pendingFee : prev.pendingFee,
        feesStatus: user.feesStatus || prev.feesStatus,
        attendanceRate: user.attendanceRate || prev.attendanceRate,
        totalClasses: user.admissionsCount || prev.totalClasses,
        completedModules: completedCount > 0 ? `${completedCount} Done` : 'Active',
      }));
    }
  }, [user]);

  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editForm, setEditForm] = useState({
    avatarUrl: studentProfile.avatarUrl,
  });

  const handleOpenEditModal = () => {
    setEditForm({
      avatarUrl: studentProfile.avatarUrl,
    });
    setIsEditModalOpen(true);
  };

  const persistStudentAvatarToDb = async (nextAvatarUrl) => {
    const cleanAvatar = sanitizeStudentAvatar(nextAvatarUrl);
    const token = localStorage.getItem('rizeworld_token');
    if (!token || token.startsWith('demo-') || token.startsWith('offline-')) {
      setReminderToast('Please login with a real student account to save photo.');
      setTimeout(() => setReminderToast(''), 3500);
      return false;
    }
    setIsSavingAvatar(true);
    try {
      const host = await resolveWorkingApiBase();
      const res = await fetch(`${host}/api/auth/avatar`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ avatarUrl: cleanAvatar }),
      });
      const data = await res.json();
      if (!res.ok || !data.success || !data.user) {
        setReminderToast(data.message || 'Could not save photo to database.');
        setTimeout(() => setReminderToast(''), 3500);
        return false;
      }
      setStudentProfile((prev) => ({ ...prev, avatarUrl: cleanAvatar }));
      if (onUpdateUser) onUpdateUser(data.user);
      setReminderToast(cleanAvatar ? 'Profile photo saved to database!' : 'Profile photo removed.');
      setTimeout(() => setReminderToast(''), 3500);
      return true;
    } catch (err) {
      setReminderToast('Network error while saving profile photo.');
      setTimeout(() => setReminderToast(''), 3500);
      return false;
    } finally {
      setIsSavingAvatar(false);
    }
  };

  const handleSaveProfile = async (e) => {
    e?.preventDefault();
    const ok = await persistStudentAvatarToDb(editForm.avatarUrl || '');
    if (ok) {
      setIsEditModalOpen(false);
    }
  };

  const handleCustomImageUpload = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 320;
        const scale = Math.min(1, maxDim / Math.max(img.width || maxDim, img.height || maxDim));
        const w = Math.max(64, Math.round((img.width || maxDim) * scale));
        const h = Math.max(64, Math.round((img.height || maxDim) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        setEditForm((prev) => ({ ...prev, avatarUrl: canvas.toDataURL('image/jpeg', 0.82) }));
      };
      img.src = event.target.result;
    };
    reader.readAsDataURL(file);
  };

  // Automatic real-time date, day and month rollover (foreground, background & midnight)
  useEffect(() => {
    const checkDateUpdate = () => {
      const freshDays = getRealWeekDays();
      setWeekDays((prev) => {
        if (prev[0]?.dateKey !== freshDays[0]?.dateKey) {
          setSelectedDay(freshDays[0]?.date);
          return freshDays;
        }
        return prev;
      });
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkDateUpdate();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    const interval = setInterval(checkDateUpdate, 30000); // Checks every 30 seconds for automatic date rollover

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      clearInterval(interval);
    };
  }, []);

  const [selectedSession, setSelectedSession] = useState(null);
  const [backendUpcomingSessions, setBackendUpcomingSessions] = useState([]);

  const scheduleByDay = useMemo(() => buildScheduleByDay(weekDays), [weekDays]);
  
  const upcomingClasses = useMemo(() => {
    const items = [];
    if (liveSession) {
      items.push({
        id: liveSession.sessionId || 'CLS-1',
        dayLabel: 'Today (Live)',
        dateBadge: weekDays?.[0]?.dateBadge || 'Today',
        timeSlot: liveSession.timeSlot || 'Live Now',
        title: liveSession.title || 'Live Class',
        category: liveSession.scheduleBadge || 'Paid Social & Gen AI',
        trainer: liveSession.trainerName || 'Faculty Mentor',
        status: 'Live Now',
        isLive: true,
        repeatsTomorrow: Boolean(liveSession.repeatsTomorrow),
        scheduleBadge: liveSession.scheduleBadge || '',
        rawSession: liveSession,
        tagBg: 'bg-emerald-100 text-emerald-800 border border-emerald-200 font-extrabold',
        iconType: 'ai-prompt',
        iconBg: 'bg-[#F4EFFE] border border-purple-100 shadow-sm',
      });
    }
    if (backendUpcomingSessions && backendUpcomingSessions.length > 0) {
      const mapped = backendUpcomingSessions.map((ses, idx) => {
        const isToday = ses.dayCategory === 'today' || ses.timeSlot?.toLowerCase().includes('today');
        const isTomorrow = ses.dayCategory === 'tomorrow' || ses.timeSlot?.toLowerCase().includes('tomorrow');
        const dLabel = isToday ? 'Today' : isTomorrow ? 'Tomorrow' : 'Upcoming';
        const dBadge = isToday ? (weekDays?.[0]?.dateBadge || 'Today') : isTomorrow ? (weekDays?.[1]?.dateBadge || 'Tomorrow') : 'Upcoming';
        const isFinance = ses.domain === 'Finance';
        const isInvesting = ses.domain === 'Investing';
        return {
          id: ses.sessionId || `UP-${idx}`,
          dayLabel: dLabel,
          dateBadge: dBadge,
          timeSlot: ses.timeSlot || (isToday ? 'Today • 05:00 PM' : 'Tomorrow • 11:00 AM'),
          title: ses.title,
          category: ses.scheduleBadge || ses.domain || ses.batch || 'Marketing',
          trainer: ses.trainerName || 'Faculty Mentor',
          status: 'Scheduled',
          isLive: false,
          repeatsTomorrow: Boolean(ses.repeatsTomorrow),
          scheduleBadge: ses.scheduleBadge || '',
          rawSession: ses,
          tagBg: isFinance ? 'bg-amber-100 text-amber-900 border border-amber-300 font-black' : isInvesting ? 'bg-purple-100 text-purple-800 border border-purple-200 font-bold' : 'bg-blue-100 text-blue-900 border border-blue-200 font-black',
          iconType: ses.title?.toLowerCase().includes('seo') ? 'seo' : ses.title?.toLowerCase().includes('chatgpt') ? 'ai-prompt' : ses.title?.toLowerCase().includes('google') ? 'google-ads' : 'meta-ads',
          iconBg: isFinance ? 'bg-[#E6F9F0] border border-emerald-100 shadow-sm' : isInvesting ? 'bg-[#F4EFFE] border border-purple-100 shadow-sm' : 'bg-[#E8F4FD] border border-sky-100 shadow-sm',
        };
      });
      items.push(...mapped);
    }
    return items;
  }, [weekDays, backendUpcomingSessions, liveSession]);

  // Filtered classes for Lessons view
  const displayedUpcomingClasses = useMemo(() => {
    if (lessonFilter === 'today') {
      return upcomingClasses.filter((item) =>
        item.dayLabel?.toLowerCase().includes('today') ||
        item.dateBadge?.toLowerCase().includes('today') ||
        item.timeSlot?.toLowerCase().includes('today')
      );
    }
    if (lessonFilter === 'tomorrow') {
      return upcomingClasses.filter((item) =>
        item.repeatsTomorrow ||
        item.dayLabel?.toLowerCase().includes('tomorrow') ||
        item.dateBadge?.toLowerCase().includes('tomorrow') ||
        item.timeSlot?.toLowerCase().includes('tomorrow')
      );
    }
    return upcomingClasses;
  }, [upcomingClasses, lessonFilter]);

  // Map real backend classes to the Pastel Timeline Bento Card layout (Matching User Reference Screenshot)
  const pastelTimelineSlots = useMemo(() => {
    const colorThemes = [
      { bg: 'bg-[#EAF7EE]', border: 'border-[#D5EED8]', badgeBg: 'bg-[#DCF3E2]', textColor: 'text-[#1D6335]' }, // Soft Green
      { bg: 'bg-[#FFF0F3]', border: 'border-[#FFE0E7]', badgeBg: 'bg-[#FFD9E2]', textColor: 'text-[#B22234]' }, // Soft Pink
      { bg: 'bg-[#F4ECF9]', border: 'border-[#E8D8F4]', badgeBg: 'bg-[#EBD8F7]', textColor: 'text-[#6B21A8]' }, // Soft Lavender/Purple
      { bg: 'bg-[#FFF4EB]', border: 'border-[#FEE3D2]', badgeBg: 'bg-[#FEDCC5]', textColor: 'text-[#C2410C]' }, // Soft Peach
    ];

    // Helper to parse time string into 24h decimal for accurate chronological sorting
    const parseHourVal = (slotStr) => {
      const match = slotStr?.match(/(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
      if (!match) return 99;
      let h = parseInt(match[1], 10);
      const m = parseInt(match[2], 10);
      const ampm = (match[3] || '').toUpperCase();
      if (ampm === 'PM' && h < 12) h += 12;
      if (ampm === 'AM' && h === 12) h = 0;
      return h + m / 60;
    };

    // Sort chronologically: Today first then Tomorrow, then by start hour
    const sortedClasses = [...displayedUpcomingClasses].sort((a, b) => {
      const dayA = a.dayLabel?.toLowerCase().includes('tomorrow') ? 1 : 0;
      const dayB = b.dayLabel?.toLowerCase().includes('tomorrow') ? 1 : 0;
      if (dayA !== dayB) return dayA - dayB;
      return parseHourVal(a.timeSlot) - parseHourVal(b.timeSlot);
    });

    const slotsMap = {};
    sortedClasses.forEach((cls, idx) => {
      // Determine start hour e.g. "12:00", "02:30", "05:00"
      const match = cls.timeSlot?.match(/(\d{1,2}:\d{2})/);
      let hour = match ? match[1] : '10:00';
      if (hour.startsWith('0')) hour = hour.slice(1);

      // Clean slot e.g. "12:00-1:30"
      let cleanSlot = cls.timeSlot || '10:00-11:00';
      cleanSlot = cleanSlot.replace(/^(Today|Tomorrow)\s*•\s*/i, '');
      cleanSlot = cleanSlot.replace(/\s*(AM|PM)/gi, '');
      cleanSlot = cleanSlot.replace(/0(\d:\d{2})/g, '$1');
      cleanSlot = cleanSlot.replace('–', '-').replace(/\s+/g, '');

      // Assign matching category pill
      let cat = cls.category || 'Marketing';
      const low = cls.title?.toLowerCase() || '';
      if (low.includes('meta ads') || low.includes('social')) cat = 'Paid Social';
      else if (low.includes('prompt') || low.includes('chatgpt') || low.includes('ai')) cat = 'Generative AI';
      else if (low.includes('google') || low.includes('search') || low.includes('ppc')) cat = 'Search & PPC';
      else if (low.includes('funnel') || low.includes('automation') || low.includes('growth')) cat = 'Growth Marketing';
      else if (low.includes('seo')) cat = 'Technical SEO';

      const theme = colorThemes[idx % colorThemes.length];

      // Key by day + hour so Today 4:00 and Tomorrow 4:00 don't collide when in "All" view
      const slotKey = `${cls.dayLabel || 'Day'}_${hour}`;

      if (!slotsMap[slotKey]) {
        slotsMap[slotKey] = {
          hour,
          dayLabel: cls.dayLabel,
          sessions: [],
        };
      }

      slotsMap[slotKey].sessions.push({
        id: cls.id,
        title: cls.title,
        category: cat,
        slot: cleanSlot,
        trainer: cls.trainer,
        isLive: cls.isLive,
        dateBadge: cls.dateBadge,
        bg: theme.bg,
        border: theme.border,
        badgeBg: theme.badgeBg,
        textColor: theme.textColor,
      });
    });

    return Object.values(slotsMap);
  }, [displayedUpcomingClasses]);

  // Dynamic Day Schedule
  const currentSchedule = scheduleByDay[selectedDay] || scheduleByDay[weekDays[0]?.date] || { hero: {}, timeline: [] };
  const currentHero = currentSchedule.hero || {};
  const currentTimeline = currentSchedule.timeline || [];

  const handleHeroAction = () => {
    if (selectedDay === weekDays[0]?.date) {
      handleJoinLiveClass();
    } else {
      setReminderToast(`Reminder set for "${currentHero.title}" on ${currentSchedule.dayName}, ${selectedDay} ${currentSchedule.month || ''}!`);
      setTimeout(() => setReminderToast(''), 3500);
    }
  };

  // Refs for smooth navigation and scrolling
  const contentScrollRef = useRef(null);

  // Navigation handlers
  const handleGoHome = () => {
    setActiveNav('home');
    setTimeout(() => {
      contentScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    }, 40);
  };

  const handleGoLessons = () => {
    setActiveNav('lessons');
    setTimeout(() => {
      contentScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    }, 40);
  };

  const handleGoNotes = () => {
    setActiveNav('notes');
    setTimeout(() => {
      contentScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    }, 40);
  };

  const handleGoProfile = () => {
    setActiveNav('profile');
    setTimeout(() => {
      contentScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    }, 40);
  };

  // Class Notes State
  const [notesList, setNotesList] = useState(FALLBACK_NOTES);
  const [downloadedNotes, setDownloadedNotes] = useState({});
  const [noteToast, setNoteToast] = useState('');

  // Join Request / Waiting Room State
  const [joinRequestState, setJoinRequestState] = useState('idle'); // 'idle' | 'waiting' | 'approved' | 'rejected'
  const socketRef = useRef(null);
  const pollTimerRef = useRef(null);

  const [apiBase, setApiBase] = useState(getInitialApiBase());
  const socketHost = apiBase;

  useEffect(() => {
    resolveWorkingApiBase().then((host) => setApiBase(host));
  }, []);

  useEffect(() => {
    async function fetchSessions() {
      try {
        const res = await fetch(`${apiBase}/api/sessions`);
        const data = await res.json();
        if (res.ok && data.success) {
          setLiveSession(data.liveSession || null);
          setBackendUpcomingSessions(
            Array.isArray(data.upcomingSessions) ? data.upcomingSessions : []
          );
        }
      } catch (err) {}
    }
    async function fetchNotes() {
      try {
        const res = await fetch(`${apiBase}/api/notes`);
        const data = await res.json();
        if (res.ok && data.success && Array.isArray(data.notes)) {
          setNotesList(data.notes);
        }
      } catch (err) {}
    }
    fetchSessions();
    fetchNotes();

    const syncInterval = setInterval(fetchSessions, 8000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        fetchSessions();
      }
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      clearInterval(syncInterval);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [apiBase, activeNav]);

  // Download Note to device
  const handleDownloadNoteToDevice = (note) => {
    const downloadUrl = `${apiBase}/api/notes/${note.noteId}/download`;
    const cleanFileName = note.fileName || `${note.noteId}_Notes.txt`;

    if (window.AndroidNative?.downloadFileToDevice) {
      window.AndroidNative.downloadFileToDevice(downloadUrl, cleanFileName, note.title);
    } else {
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.setAttribute('download', cleanFileName);
      link.target = '_blank';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }

    setDownloadedNotes((prev) => ({ ...prev, [note.noteId]: true }));
    setNoteToast(`Downloading: ${note.title}`);
    setTimeout(() => setNoteToast(''), 3000);
  };

  const liveSessionRef = useRef(liveSession);
  const selectedSessionRef = useRef(selectedSession);
  useEffect(() => {
    liveSessionRef.current = liveSession;
    if (liveSession?.sessionId && socketRef.current?.connected) {
      socketRef.current.emit('student_login', {
        studentId: user?.instituteId || 'RW-STU-2026',
        studentName: user?.name || 'Aarav Kumar',
        sessionId: liveSession.sessionId,
      });
    }
  }, [liveSession, user?.instituteId, user?.name]);

  useEffect(() => {
    selectedSessionRef.current = selectedSession;
  }, [selectedSession]);

  // Socket.IO Real-time Waiting Room
  useEffect(() => {
    const socket = io(socketHost, {
      transports: ['polling', 'websocket'],
      reconnectionAttempts: 5,
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      const activeSid = selectedSessionRef.current?.sessionId || liveSessionRef.current?.sessionId || 'SES-LIVE-101';
      socket.emit('student_login', {
        studentId: user?.instituteId || 'RW-STU-2026',
        studentName: user?.name || 'Aarav Kumar',
        sessionId: activeSid,
      });
    });

    const enterApprovedRoom = (data) => {
      const myId = user?.instituteId || 'RW-STU-2026';
      setJoinRequestState('approved');
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
      const target =
        selectedSessionRef.current ||
        liveSessionRef.current ||
        (data?.sessionId
          ? { sessionId: data.sessionId, roomId: data.sessionId, title: 'Live Class' }
          : { sessionId: 'SES-LIVE-101', title: 'Live Class' });
      const resolvedSid = data?.sessionId || data?.roomId || target.sessionId || 'SES-LIVE-101';
      onJoinLive({
        ...target,
        sessionId: resolvedSid,
        roomId: resolvedSid,
        userRole: 'student',
        studentId: myId,
        studentName: user?.name || 'Aarav Kumar',
      });
    };

    socket.on('join_approved', (data) => {
      const myId = user?.instituteId || 'RW-STU-2026';
      if (!data || data.studentId === myId) {
        enterApprovedRoom(data);
      }
    });

    socket.on('join_request_decision', (data) => {
      const myId = user?.instituteId || 'RW-STU-2026';
      if (data && data.studentId === myId) {
        if (data.approved) {
          enterApprovedRoom(data);
        } else {
          setJoinRequestState('rejected');
          if (pollTimerRef.current) clearInterval(pollTimerRef.current);
          alert('Trainer rejected the join request.');
        }
      }
    });

    socket.on('join_rejected', (data) => {
      const myId = user?.instituteId || 'RW-STU-2026';
      if (data && data.studentId === myId) {
        setJoinRequestState('rejected');
        if (pollTimerRef.current) clearInterval(pollTimerRef.current);
        alert('Trainer rejected the join request.');
      }
    });

    socket.on('sessions_updated', ({ liveSession: nextLive, upcomingSessions: nextUpcoming }) => {
      setLiveSession(nextLive || null);
      setBackendUpcomingSessions(Array.isArray(nextUpcoming) ? nextUpcoming : []);
      if (!nextLive) {
        if (pollTimerRef.current) clearInterval(pollTimerRef.current);
        setJoinRequestState('idle');
      }
    });

    socket.on('notes_updated', async () => {
      try {
        const resN = await fetch(`${socketHost}/api/notes`);
        const dataN = await resN.json();
        if (resN.ok && dataN.success && Array.isArray(dataN.notes)) {
          setNotesList(dataN.notes);
        }
      } catch (e) {}
    });

    return () => {
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
      socket.disconnect();
    };
  }, [socketHost, user?.instituteId]);

  const handleJoinLiveClass = (targetSession = null) => {
    const validTarget = targetSession && targetSession.sessionId ? targetSession : null;
    const sessionToJoin = validTarget || liveSession;
    if (!sessionToJoin) {
      setReminderToast('No live class is running right now.');
      setTimeout(() => setReminderToast(''), 3000);
      return;
    }
    setSelectedSession(sessionToJoin);
    selectedSessionRef.current = sessionToJoin;
    setJoinRequestState('waiting');

    const studentId = user?.instituteId || 'RW-STU-2026';
    const studentName = user?.name || 'Aarav Kumar';
    const batch = user?.batch || 'AI & Digital Marketing';
    const sId = sessionToJoin?.sessionId || 'SES-LIVE-101';

    // 1. Real-time emit over Socket.IO (both event formats)
    if (socketRef.current) {
      socketRef.current.emit('request_join', {
        studentId,
        studentName,
        batch,
        sessionId: sId,
        roomId: sId,
      });
      socketRef.current.emit('request_join_class', {
        roomId: sId,
        sessionId: sId,
        student: { instituteId: studentId, name: studentName, batch },
      });
    }

    // 2. Reliable HTTP REST fallback (guaranteed to reach backend even if socket reconnects)
    fetch(`${apiBase}/api/sessions/${sId}/request-join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ studentId, studentName, batch, sessionId: sId, roomId: sId }),
    }).catch(() => {});

    fetch(`${apiBase}/api/sessions/${sId}/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ student: { instituteId: studentId, name: studentName, batch }, sessionId: sId, roomId: sId }),
    }).catch(() => {});

    // 3. Polling interval to check admission status
    if (pollTimerRef.current) clearInterval(pollTimerRef.current);
    pollTimerRef.current = setInterval(async () => {
      try {
        const res = await fetch(
          `${apiBase}/api/sessions/${sId}/request-status?studentId=${studentId}`
        );
        const data = await res.json();
        if (res.ok && data.success) {
          if (data.status === 'approved') {
            clearInterval(pollTimerRef.current);
            setJoinRequestState('approved');
            onJoinLive({
              ...sessionToJoin,
              userRole: 'student',
              studentId,
              studentName,
            });
          } else if (data.status === 'rejected') {
            clearInterval(pollTimerRef.current);
            setJoinRequestState('rejected');
            alert('Trainer rejected the join request.');
          }
        }
      } catch (e) {}
    }, 1200);
  };

  const handleCancelJoinRequest = () => {
    if (pollTimerRef.current) clearInterval(pollTimerRef.current);
    setJoinRequestState('idle');
    const sId = selectedSession?.sessionId || liveSession?.sessionId || 'SES-LIVE-101';
    const studentId = user?.instituteId || 'RW-STU-2026';
    if (socketRef.current) {
      socketRef.current.emit('cancel_request', {
        studentId,
        sessionId: sId,
        roomId: sId,
      });
      socketRef.current.emit('cancel_join_request', {
        studentId,
        roomId: sId,
      });
    }
  };

  const getInitials = (fullName) => {
    if (!fullName) return 'AK';
    const parts = fullName.trim().split(' ');
    if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  };

  return (
    <div
      className="flex-1 flex flex-col bg-gradient-to-b from-[#FDEFE6] via-[#F8F9FB] to-[#F8F9FB] h-full overflow-hidden select-none relative"
      style={{ fontFamily: "'Poppins', 'Plus Jakarta Sans', sans-serif" }}
    >
      {/* Reminder Toast Notification */}
      {reminderToast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 bg-slate-900/95 backdrop-blur-md text-white px-5 py-2.5 rounded-full shadow-2xl text-xs font-bold flex items-center gap-2 border border-slate-700 pointer-events-none max-w-[90%] text-center">
          <FiBell size={15} className="text-amber-400 shrink-0" />
          <span className="truncate">{reminderToast}</span>
        </div>
      )}
      {/* 1. Header Bar: Dynamic based on view */}
      {activeNav === 'home' ? (
        /* Home Header (Image 3): Menu Icon on Left, RizeWorld Logo in Center, Boy Avatar on Right */
        <div className="px-5 pt-3 pb-2 flex items-center justify-between shrink-0 z-20">
          <button
            type="button"
            onClick={handleGoProfile}
            className="w-12 h-12 rounded-full bg-white shadow-sm border border-slate-200/50 flex items-center justify-center text-slate-800 active:scale-95 transition-transform"
          >
            <FiMenu size={22} />
          </button>

          {/* RizeWorld Institute Logo */}
          <img
            src="/assets/rizeworld-logo.png"
            alt="RizeWorld Institute of AI & Digital Marketing"
            className="h-9 w-auto max-w-[170px] object-contain"
          />

          <button
            type="button"
            onClick={handleGoProfile}
            className="w-12 h-12 rounded-full overflow-hidden bg-slate-100 shadow-sm border-2 border-white active:scale-95 transition-transform"
          >
            <StudentAvatarVisual
              src={studentProfile.avatarUrl}
              alt={studentProfile.name || 'Student'}
              iconSize={22}
            />
          </button>
        </div>
      ) : activeNav === 'lessons' ? (
        /* Lessons Header (Image 1): Back Arrow on Left, "Today's Class" Centered Title */
        <div className="px-5 pt-3 pb-2 flex items-center justify-between shrink-0 z-20">
          <button
            type="button"
            onClick={handleGoHome}
            className="w-11 h-11 rounded-full bg-white shadow-sm border border-slate-200/60 flex items-center justify-center text-slate-800 active:scale-95 transition-transform"
          >
            <FiArrowLeft size={20} />
          </button>

          <h1 className="text-xl font-bold text-slate-900 tracking-tight">Today's Class</h1>

          <div className="w-11 h-11 pointer-events-none"></div>
        </div>
      ) : (
        /* Notes & Profile Header: Back Arrow on Left */
        <div className="px-5 pt-3 pb-2 flex items-center justify-between shrink-0 z-20">
          <button
            type="button"
            onClick={handleGoHome}
            className="w-11 h-11 rounded-full bg-white shadow-sm border border-slate-200/60 flex items-center justify-center text-slate-800 active:scale-95 transition-transform"
          >
            <FiArrowLeft size={20} />
          </button>

          <h1 className="text-xl font-bold text-slate-900 tracking-tight">
            {activeNav === 'notes' ? 'Study Materials' : 'Student Profile'}
          </h1>

          <div className="w-11 h-11 pointer-events-none"></div>
        </div>
      )}

      {/* Main Scrollable Content */}
      <div
        ref={contentScrollRef}
        className="flex-1 overflow-y-auto px-5 pt-2 pb-36 space-y-6 scroll-smooth"
      >
        {activeNav === 'profile' ? (
          /* Redesigned Student Profile Screen Matching User's Reference Image */
          <div className="space-y-4 pt-1">
            {/* 1. Main Student Profile Card (Cloud Sky Banner + Overlapping Avatar + Rainbow Exp + Stats) */}
            <div className="bg-white rounded-[32px] overflow-hidden shadow-sm border border-slate-100">
              {/* Top Cloud Sky Cover Banner */}
              <div className="relative h-36 w-full overflow-hidden bg-gradient-to-b from-[#A5D0EE] via-[#C3DFFA] to-[#E5F2FC] flex items-start justify-end p-4">
                {/* Soft Fluffy Clouds SVG */}
                <svg
                  className="absolute inset-0 w-full h-full opacity-65 pointer-events-none select-none"
                  preserveAspectRatio="none"
                  viewBox="0 0 400 150"
                >
                  <path
                    d="M40 120 Q70 45 130 65 Q170 20 230 45 Q290 25 340 65 Q380 75 410 120 L410 150 L0 150 L0 120 Z"
                    fill="#ffffff"
                    filter="blur(5px)"
                  />
                  <path
                    d="M90 125 Q130 65 180 80 Q220 45 270 70 Q320 55 360 90 L400 150 L0 150 Z"
                    fill="#ffffff"
                    opacity="0.8"
                    filter="blur(3px)"
                  />
                </svg>

                {/* Top-Right "Change Photo" Pill Button */}
                <button
                  type="button"
                  onClick={handleOpenEditModal}
                  className="relative z-10 bg-white/95 backdrop-blur-md px-4 py-1.5 rounded-full text-xs font-black text-slate-800 shadow-sm border border-white/70 hover:bg-white active:scale-95 transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <FiCamera size={13} className="text-slate-700 stroke-[2.5]" />
                  <span>Change Photo</span>
                </button>
              </div>

              {/* Avatar and Exp Row */}
              <div className="px-5 relative">
                <div className="flex items-end justify-between -mt-12">
                  {/* Circular Avatar with thick white border overlapping the cover */}
                  <div className="relative">
                    <div className="w-[88px] h-[88px] rounded-full border-4 border-white shadow-md bg-slate-100 overflow-hidden">
                      <StudentAvatarVisual
                        src={studentProfile.avatarUrl}
                        alt={studentProfile.name || 'Student'}
                        iconSize={36}
                      />
                    </div>
                    {/* Camera edit badge on avatar so student can tap to change photo */}
                    <button
                      type="button"
                      onClick={handleOpenEditModal}
                      className="absolute bottom-0 right-0 w-7 h-7 bg-[#18181B] text-white rounded-full flex items-center justify-center border-2 border-white shadow-xs hover:scale-110 active:scale-95 transition-all cursor-pointer"
                      title="Change Profile Photo"
                    >
                      <FiCamera size={12} className="stroke-[2.5]" />
                    </button>
                  </div>

                  {/* Exp. Segmented Rainbow Bar (Exact Match to Reference Image) */}
                  <div className="flex items-center gap-1.5 pb-2">
                    <span className="text-[11px] font-black text-slate-500 tracking-wider">exp.</span>
                    <div className="flex items-center gap-[2.5px]">
                      {Array.from({ length: 24 }).map((_, i) => {
                        let color = 'bg-slate-200';
                        if (i < 3) color = 'bg-[#8B5CF6]';
                        else if (i < 6) color = 'bg-[#EC4899]';
                        else if (i < 9) color = 'bg-[#EF4444]';
                        else if (i < 12) color = 'bg-[#F97316]';
                        else if (i < 15) color = 'bg-[#FBBF24]';
                        else if (i < 18) color = 'bg-[#10B981]';
                        return (
                          <span
                            key={i}
                            className={`w-[3px] h-3.5 rounded-full ${color}`}
                          />
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Name & Bio (Exact Hierarchy from Reference Image) */}
                <div className="mt-3.5 space-y-1">
                  <h2 className="text-2xl font-black text-slate-900 tracking-tight leading-tight">
                    {studentProfile.name}
                  </h2>
                  <p className="text-[13px] font-medium text-slate-500 leading-snug">
                    {studentProfile.bio}
                  </p>

                  <div className="flex items-center gap-2 pt-1 flex-wrap">
                    <span className="text-[11px] font-extrabold text-slate-600 bg-slate-100 border border-slate-200/60 px-2.5 py-0.5 rounded-full">
                      ID: {studentProfile.instituteId}
                    </span>
                    <span className="text-[11px] font-extrabold text-emerald-800 bg-emerald-50 border border-emerald-100 px-2.5 py-0.5 rounded-full flex items-center gap-1">
                      <FiCheckCircle size={11} className="text-emerald-600" />
                      Verified Student
                    </span>
                  </div>
                </div>

                {/* 3-Column Stats Row with Dividers (Exact Match to Reference Image) */}
                <div className="grid grid-cols-3 divide-x divide-slate-100 border-t border-slate-100 mt-5 py-4 text-center">
                  <div>
                    <div className="text-xl font-black text-slate-900">
                      {studentProfile.attendanceRate}%
                    </div>
                    <div className="text-[11px] font-bold text-slate-400 mt-0.5">
                      Attendance
                    </div>
                  </div>
                  <div>
                    <div className="text-xl font-black text-slate-900">
                      {studentProfile.totalClasses}
                    </div>
                    <div className="text-[11px] font-bold text-slate-400 mt-0.5">
                      Classes
                    </div>
                  </div>
                  <div>
                    <div className="text-xl font-black text-slate-900">
                      {studentProfile.completedModules}
                    </div>
                    <div className="text-[11px] font-bold text-slate-400 mt-0.5">
                      Modules
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* 2. Academic Enrollment & Institute Details Card */}
            <div className="bg-white rounded-[28px] p-5 border border-slate-100 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-black text-slate-900">Academic Enrollment</h4>
                <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-100 px-2.5 py-0.5 rounded-full">
                  Active Student
                </span>
              </div>

              <div className="space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2 py-1.5 border-b border-slate-50">
                  <span className="font-semibold text-slate-400 shrink-0">Course</span>
                  <span className="font-bold text-slate-800 text-right">{studentProfile.courseLabel}</span>
                </div>
                {studentProfile.courseDuration && (
                  <div className="flex items-center justify-between gap-2 py-1.5 border-b border-slate-50">
                    <span className="font-semibold text-slate-400 shrink-0">Duration</span>
                    <span className="font-bold text-slate-800 text-right">{studentProfile.courseDuration}</span>
                  </div>
                )}
                <div className="flex items-center justify-between gap-2 py-1.5 border-b border-slate-50">
                  <span className="font-semibold text-slate-400 shrink-0">Batch</span>
                  <span className="font-bold text-slate-800 text-right">{studentProfile.batch}</span>
                </div>
                <div className="flex items-center justify-between gap-2 py-1.5 border-b border-slate-50">
                  <span className="font-semibold text-slate-400 shrink-0">Phone / WhatsApp</span>
                  <span className="font-bold text-slate-800 text-right">{studentProfile.phone}</span>
                </div>
                <div className="flex items-center justify-between gap-2 py-1.5 border-b border-slate-50">
                  <span className="font-semibold text-slate-400 shrink-0">Email</span>
                  <span className="font-bold text-slate-800 text-right truncate max-w-[200px]">{studentProfile.email}</span>
                </div>
                {studentProfile.address && (
                  <div className="flex items-center justify-between gap-2 py-1.5 border-b border-slate-50">
                    <span className="font-semibold text-slate-400 shrink-0">Address</span>
                    <span className="font-bold text-slate-800 text-right">{studentProfile.address}</span>
                  </div>
                )}
                {studentProfile.totalFee !== null && (
                  <div className="flex items-center justify-between gap-2 py-1.5">
                    <span className="font-semibold text-slate-400 shrink-0">Fees Status</span>
                    <span className="font-bold text-slate-800 text-right">
                      {studentProfile.feesStatus} (Paid ₹{studentProfile.totalPaidFee} / ₹{studentProfile.totalFee})
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* 3. Action Buttons: Change Photo + Sign Out */}
            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                onClick={handleOpenEditModal}
                className="w-full py-3.5 rounded-[22px] font-bold text-xs text-slate-800 bg-white border border-slate-200/80 shadow-xs hover:bg-slate-50 active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <FiCamera size={15} />
                <span>Change Profile Photo</span>
              </button>

              <button
                type="button"
                onClick={onLogout}
                className="w-full py-3.5 rounded-[22px] font-bold text-xs text-white bg-[#18181B] shadow-md hover:bg-black active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <FiLogOut size={15} />
                <span>Sign Out of Student Account</span>
              </button>
            </div>
          </div>
        ) : activeNav === 'notes' ? (
          /* Notes Tab */
          <div className="space-y-4 pt-1">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold text-slate-900">Study Materials</h2>
              <span className="text-xs font-bold text-slate-500 bg-white px-3 py-1 rounded-full shadow-sm border border-slate-100">
                {notesList.length} Notes Available
              </span>
            </div>

            {noteToast && (
              <div className="bg-emerald-500 text-white text-xs font-semibold px-4 py-2.5 rounded-2xl shadow-md">
                {noteToast}
              </div>
            )}

            <div className="space-y-3">
              {notesList.length === 0 ? (
                <div className="bg-white rounded-[26px] p-6 border border-slate-100 shadow-sm text-center">
                  <p className="text-sm font-bold text-slate-700">No study material uploaded yet</p>
                  <p className="text-xs text-slate-400 mt-1">Notes uploaded by your trainer will appear here automatically.</p>
                </div>
              ) : (
                notesList.map((note) => (
                  <div
                    key={note.noteId}
                    className="bg-white rounded-[26px] p-5 border border-slate-100 shadow-sm space-y-2 hover:shadow-md transition-all"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
                        <FiFileText size={18} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <h3 className="text-sm font-bold text-slate-900 leading-snug truncate">{note.title}</h3>
                        <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                          {note.trainerName ? `By ${note.trainerName}` : note.fileName}
                        </p>
                      </div>
                    </div>
                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                      <span className="text-slate-500 font-medium">{note.fileSize || '18 KB'} • {note.uploadedDate || 'Today'}</span>
                      <button
                        onClick={() => handleDownloadNoteToDevice(note)}
                        className="px-4 py-1.5 rounded-full bg-slate-900 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm active:scale-95 transition-transform cursor-pointer"
                      >
                        <FiDownload size={13} />
                        <span>Download</span>
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        ) : activeNav === 'lessons' ? (
          /* LESSONS VIEW: LIVE CLASS HERO + SEQUENTIAL UPCOMING CLASSES */
          <>
            {/* 1. Hero Card: Mint Live Class (Exact Match to User Screenshot) */}
            {(() => {
              const nextScheduled = !liveSession && backendUpcomingSessions.length > 0 ? backendUpcomingSessions[0] : null;
              return (
                <div className="relative rounded-[32px] p-6 bg-gradient-to-br from-[#CFEAD9] via-[#D8EFE2] to-[#E5EBD2] shadow-[0_12px_36px_rgba(180,210,195,0.45)] overflow-hidden">
                  {/* Status Dot */}
                  <div className="flex items-center gap-2 mb-2">
                    <span
                      className={`w-2.5 h-2.5 rounded-full ${
                        liveSession
                          ? 'bg-emerald-500 animate-pulse'
                          : nextScheduled
                          ? 'bg-[#005FE6]'
                          : 'bg-slate-400'
                      }`}
                    ></span>
                    <span
                      className={`text-xs font-bold tracking-wide ${
                        liveSession
                          ? 'text-emerald-800'
                          : nextScheduled
                          ? 'text-[#005FE6]'
                          : 'text-slate-600'
                      }`}
                    >
                      {liveSession
                        ? 'Live Class in Session'
                        : nextScheduled
                        ? nextScheduled.scheduleBadge || 'Scheduled Class'
                        : 'No Live Class Running'}
                    </span>
                  </div>

                  {/* Class Title */}
                  <h2 className="text-2xl font-black text-slate-900 tracking-tight leading-tight max-w-[65%]">
                    {liveSession?.title || nextScheduled?.title || 'No Active Live Class'}
                  </h2>
                  <p className="text-xs font-semibold text-slate-700/80 mt-1 max-w-[65%]">
                    {liveSession
                      ? `Batch: ${liveSession.batch || 'AI & Digital Marketing'} • ${liveSession.trainerName || 'Faculty Mentor'}`
                      : nextScheduled
                      ? `${nextScheduled.timeSlot || 'Scheduled'} • ${nextScheduled.trainerName || 'Faculty Mentor'}`
                      : 'Scheduled classes will appear here once started by your trainer.'}
                  </p>

              {liveSession && (
                <>
                  {/* Step / Progress Indicator with Slider Knob */}
                  <div className="mt-4 space-y-1.5">
                    <div className="text-[11px] font-black text-slate-800 uppercase tracking-wider">
                      LIVE SESSION
                    </div>
                    <div className="relative w-36 h-2 bg-slate-400/30 rounded-full flex items-center">
                      <div
                        className="h-full bg-slate-950 rounded-full transition-all duration-300"
                        style={{ width: '60%' }}
                      ></div>
                      <div
                        className="w-3.5 h-3.5 rounded-full bg-slate-950 absolute -translate-y-[0.5px] shadow-sm transition-all duration-300"
                        style={{ left: '58%' }}
                      ></div>
                    </div>
                  </div>

                  {/* Play Button & CTA */}
                  <div className="mt-4 flex items-center gap-2 relative z-10">
                    <button
                      onClick={() => handleJoinLiveClass(liveSession)}
                      disabled={joinRequestState === 'waiting'}
                      className="w-12 h-12 rounded-full bg-slate-950 text-white flex items-center justify-center shadow-xl active:scale-90 transition-transform shrink-0"
                    >
                      {joinRequestState === 'waiting' ? (
                        <span className="animate-spin text-sm">⌛</span>
                      ) : (
                        <FiPlay size={18} className="translate-x-0.5 fill-current" />
                      )}
                    </button>

                    {joinRequestState === 'waiting' ? (
                      <div className="bg-white/95 backdrop-blur-md px-3 py-1.5 rounded-2xl shadow-sm border border-amber-200/80 flex items-center gap-2 max-w-[58%]">
                        <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse shrink-0"></span>
                        <div className="flex flex-col min-w-0">
                          <span className="text-[11px] font-black text-amber-900 leading-tight truncate">
                            Waiting for Trainer
                          </span>
                          <span className="text-[10px] font-semibold text-amber-700/80 leading-tight truncate">
                            Approval in progress...
                          </span>
                        </div>
                        <button
                          onClick={handleCancelJoinRequest}
                          className="w-5 h-5 rounded-full bg-slate-100 hover:bg-red-100 text-slate-400 hover:text-red-600 flex items-center justify-center shrink-0 ml-1 transition-colors"
                          title="Cancel Request"
                        >
                          <FiX size={11} strokeWidth={2.5} />
                        </button>
                      </div>
                    ) : (
                      <span className="text-xs font-bold text-slate-800 leading-tight">
                        Tap to Enter Live Stream
                      </span>
                    )}
                  </div>
                </>
              )}

              {/* 3D AI Digital Marketing Illustration */}
              <div className="absolute right-0 bottom-0 w-36 sm:w-48 md:w-56 h-36 sm:h-48 md:h-56 overflow-hidden pointer-events-none select-none z-0">
                <img
                  src="/assets/art_digital_marketing_3d.png"
                  alt="AI Digital Marketing Illustration"
                  className="w-full h-full object-contain object-bottom pointer-events-none select-none"
                />
              </div>
            </div>
              );
            })()}

            {/* 2. Sequential Class Schedule (Today -> Tomorrow -> Next Days) */}
            <div className="space-y-4 pt-1">
              <div className="flex items-center justify-between">
                <h3 className="text-xl font-bold text-slate-900">Upcoming Classes</h3>
                <span className="text-xs font-bold text-slate-500 bg-white px-3 py-1 rounded-full shadow-sm border border-slate-100">
                  {displayedUpcomingClasses.length} of {upcomingClasses.length} Classes
                </span>
              </div>

              {/* Filter Buttons: All Classes, Today Class, Tomorrow Class */}
              <div className="flex items-center gap-2 p-1 bg-slate-200/50 rounded-full w-full max-w-full overflow-x-auto no-scrollbar">
                <button
                  type="button"
                  onClick={() => setLessonFilter('all')}
                  className={`flex-1 py-2 px-3 rounded-full text-xs font-bold transition-all text-center whitespace-nowrap active:scale-95 ${
                    lessonFilter === 'all'
                      ? 'bg-[#18181B] text-white shadow-md'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
                  }`}
                >
                  All Classes
                </button>

                <button
                  type="button"
                  onClick={() => setLessonFilter('today')}
                  className={`flex-1 py-2 px-3 rounded-full text-xs font-bold transition-all flex items-center justify-center gap-1.5 whitespace-nowrap active:scale-95 ${
                    lessonFilter === 'today'
                      ? 'bg-[#18181B] text-white shadow-md'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
                  }`}
                >
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                  <span>Today (Live)</span>
                </button>

                <button
                  type="button"
                  onClick={() => setLessonFilter('tomorrow')}
                  className={`flex-1 py-2 px-3 rounded-full text-xs font-bold transition-all flex items-center justify-center gap-1.5 whitespace-nowrap active:scale-95 ${
                    lessonFilter === 'tomorrow'
                      ? 'bg-[#18181B] text-white shadow-md'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
                  }`}
                >
                  <span className="w-2 h-2 rounded-full bg-amber-400"></span>
                  <span>Tomorrow</span>
                </button>
              </div>

              {/* Class Cards List */}
              <div className="space-y-4">
                {displayedUpcomingClasses.length === 0 ? (
                  <div className="bg-white rounded-[24px] p-6 text-center border border-slate-100 shadow-xs">
                    <p className="text-sm font-bold text-slate-700">No upcoming classes scheduled</p>
                    <p className="text-xs text-slate-400 mt-1">New sessions scheduled by your trainer will appear here.</p>
                  </div>
                ) : (
                  displayedUpcomingClasses.map((item) => (
                    <div
                      key={item.id}
                      className="bg-white rounded-[30px] p-5 border border-slate-100 shadow-[0_6px_24px_rgba(0,0,0,0.04)] flex flex-col gap-3.5 hover:shadow-lg transition-all"
                    >
                      {/* Top Row: Tag, Date & Time */}
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2">
                          <span className={`text-[10px] font-black px-3 py-1 rounded-full uppercase tracking-wider ${item.tagBg}`}>
                            {item.dayLabel}
                          </span>
                          <span className="text-xs font-bold text-slate-600 flex items-center gap-1 bg-slate-50 border border-slate-200/60 px-3 py-1 rounded-full">
                            <FiCalendar size={12} className="text-slate-500" />
                            <span>{item.dateBadge}</span>
                          </span>
                        </div>
                        <div className="text-xs font-semibold text-slate-600 bg-slate-50 border border-slate-200/60 px-3 py-1 rounded-full flex items-center gap-1.5">
                          <FiClock size={12} className="text-slate-400" />
                          <span>{item.timeSlot}</span>
                        </div>
                      </div>

                      {/* Middle Row: Icon & Full Title without truncation */}
                      <div className="flex items-start gap-3.5">
                        <div className={`w-13 h-13 rounded-2xl ${item.iconBg} flex items-center justify-center font-bold shrink-0 shadow-xs mt-0.5`}>
                          {renderLessonIcon(item.iconType)}
                        </div>

                        <div className="flex-1 min-w-0">
                          <h4 className="text-[15px] font-extrabold text-slate-900 leading-snug">
                            {item.title}
                          </h4>
                          <div className="text-xs text-slate-500 font-medium mt-1.5 flex items-center gap-2 flex-wrap">
                            <span className="text-emerald-700 font-bold bg-emerald-50 border border-emerald-100 px-2 py-0.5 rounded-md text-[11px]">
                              {item.category}
                            </span>
                            <span>•</span>
                            <span className="text-slate-600 font-medium">{item.trainer}</span>
                          </div>
                        </div>
                      </div>

                      {/* Bottom Action Row */}
                      <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-400">
                          {item.isLive ? '🔴 Live Session In Progress' : 'Starts at ' + item.timeSlot.split('–')[0].trim()}
                        </span>

                        {item.isLive ? (
                          <button
                            onClick={() => handleJoinLiveClass(liveSession)}
                            className="px-5 py-2.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs flex items-center gap-2 shadow-md shadow-emerald-600/20 active:scale-95 transition-transform"
                          >
                            <span className="w-2 h-2 rounded-full bg-white animate-pulse"></span>
                            <span>Join Live Class</span>
                          </button>
                        ) : (
                          <button
                            onClick={() => {
                              setReminderToast(`Reminder set for "${item.title}" on ${item.dateBadge}!`);
                              setTimeout(() => setReminderToast(''), 3500);
                            }}
                            className="px-4 py-2 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs flex items-center gap-1.5 active:scale-95 transition-transform"
                          >
                            <FiBell size={13} className="text-amber-500 fill-current" />
                            <span>Set Reminder</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </>
        ) : (
          /* HOME TAB: EXACT MATCH TO IMAGE 3 */
          <>
            {/* Welcome Greeting (from Reference Image) */}
            <div className="pt-0.5 space-y-0.5">
              <h1 className="text-2xl font-black text-slate-900 tracking-tight">
                Welcome Back!
              </h1>
              <p className="text-xs font-semibold text-slate-500 tracking-wide">
                Learn • Practice • Grow
              </p>
            </div>

            {/* 1. Institute Featured Showcase Card */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-2xl font-black text-slate-900 tracking-tight">
                  About Institute
                </h2>
                <span className="text-xs font-bold text-purple-900 bg-purple-100/70 px-3 py-1 rounded-full border border-purple-200/50">
                  RizeWorld
                </span>
              </div>

              <div className="relative rounded-[32px] p-6 sm:p-7 md:p-8 shadow-[0_16px_40px_rgba(20,14,35,0.4)] overflow-hidden min-h-[215px] sm:min-h-[255px] md:min-h-[280px] bg-[#140A15]">
                {/* 1. Full-Width Background Photo on Right - Preserves Full Head, Laptop & Body on All Screens */}
                <div className="absolute right-0 top-0 bottom-0 h-full w-full flex items-end justify-end pointer-events-none select-none overflow-hidden">
                  <img
                    src="/assets/featured_course_girl.jpg"
                    alt="Institute Student"
                    className="h-full w-auto max-w-none object-contain object-right-bottom pointer-events-none select-none"
                  />
                </div>

                {/* 2. Seamless dark gradient overlay from left (matches image background seamlessly) */}
                <div className="absolute inset-y-0 left-0 w-3/4 sm:w-3/5 md:w-1/2 bg-gradient-to-r from-[#140A15] via-[#140A15]/95 to-transparent pointer-events-none select-none z-5" />

                {/* 3. Content Left */}
                <div className="relative z-10 max-w-[62%] sm:max-w-[55%] md:max-w-[50%] flex flex-col justify-between h-full space-y-3 sm:space-y-4">
                  <div>
                    <div className="text-[11px] sm:text-xs font-semibold text-purple-200/90 tracking-wide uppercase">
                      RizeWorld Institute
                    </div>
                    <h3 className="text-[20px] sm:text-2xl md:text-3xl font-black text-white tracking-tight leading-[1.2] mt-1">
                      AI & Digital Marketing
                    </h3>
                    <p className="text-[11px] sm:text-xs md:text-sm font-medium text-slate-300/80 mt-1">
                      Live Project Learning
                    </p>
                  </div>

                  {/* Clean Squircles matching User Reference Image 2 powered by official react-icons */}
                  <div className="space-y-3 pt-1">
                    <div className="flex items-center gap-2 sm:gap-3">
                      {/* 1. Meta Ads (SiMeta from react-icons/si) */}
                      <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-[14px] bg-[#0E0C17]/90 border border-[#0081FB]/30 flex items-center justify-center shadow-sm shrink-0" title="Meta Ads">
                        <SiMeta className="text-[#0081FB] text-[20px] sm:text-[24px]" />
                      </div>

                      {/* 2. Graphic Design Photoshop (TbBrandAdobePhotoshop from react-icons/tb) */}
                      <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-[14px] bg-[#001D34]/90 border border-[#00C8FF]/40 flex items-center justify-center shadow-sm shrink-0" title="Photoshop (Graphic Design)">
                        <TbBrandAdobePhotoshop className="text-[#00C8FF] text-[22px] sm:text-[26px]" />
                      </div>

                      {/* 3. Web Dev React.js (SiReact from react-icons/si) */}
                      <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-[14px] bg-[#0E0C17]/90 border border-[#61DAFB]/40 flex items-center justify-center shadow-sm shrink-0" title="React.js">
                        <SiReact className="text-[#61DAFB] text-[20px] sm:text-[24px]" />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* 2. "Class Schedule" with All / Today / Tomorrow Filter Tabs & Real Backend Classes */}
            <div className="space-y-3.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <h3 className="text-xl font-bold text-slate-900">Class Schedule</h3>
                  <span className="text-[11px] font-bold text-purple-700 bg-purple-50 border border-purple-200/80 px-2.5 py-0.5 rounded-full shadow-xs">
                    {displayedUpcomingClasses.length} {displayedUpcomingClasses.length === 1 ? 'Class' : 'Classes'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleGoLessons}
                  className="text-xs font-bold text-blue-600 hover:text-blue-700 hover:underline flex items-center gap-0.5"
                >
                  <span>See All</span>
                  <FiArrowUpRight size={14} />
                </button>
              </div>

              {/* 3 Filter Tabs: All, Today, Tomorrow */}
              <div className="bg-slate-100 p-1.5 rounded-full flex items-center justify-between gap-1 shadow-inner border border-slate-200/60">
                <button
                  type="button"
                  onClick={() => setLessonFilter('all')}
                  className={`flex-1 py-2 px-3 rounded-full text-xs font-bold transition-all flex items-center justify-center gap-1.5 whitespace-nowrap active:scale-95 ${
                    lessonFilter === 'all'
                      ? 'bg-[#18181B] text-white shadow-md'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
                  }`}
                >
                  <span>All ({upcomingClasses.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setLessonFilter('today')}
                  className={`flex-1 py-2 px-3 rounded-full text-xs font-bold transition-all flex items-center justify-center gap-1.5 whitespace-nowrap active:scale-95 ${
                    lessonFilter === 'today'
                      ? 'bg-[#18181B] text-white shadow-md'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
                  }`}
                >
                  <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
                  <span>Today</span>
                </button>

                <button
                  type="button"
                  onClick={() => setLessonFilter('tomorrow')}
                  className={`flex-1 py-2 px-3 rounded-full text-xs font-bold transition-all flex items-center justify-center gap-1.5 whitespace-nowrap active:scale-95 ${
                    lessonFilter === 'tomorrow'
                      ? 'bg-[#18181B] text-white shadow-md'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
                  }`}
                >
                  <span className="w-2 h-2 rounded-full bg-amber-400"></span>
                  <span>Tomorrow</span>
                </button>
              </div>

              {/* Hourly Tracks & Pastel Bento Cards (Exact Match to User Reference Screenshot) */}
              <div className="space-y-4 pt-1">
                {pastelTimelineSlots.length === 0 ? (
                  <div className="bg-white rounded-[24px] p-6 text-center border border-slate-100 shadow-xs">
                    <p className="text-sm font-bold text-slate-700">No classes scheduled</p>
                    <p className="text-xs text-slate-400 mt-1">There are no classes matching this filter.</p>
                  </div>
                ) : (
                  <div className="space-y-4 relative">
                    {pastelTimelineSlots.map((slot) => (
                      <div key={slot.hour} className="flex items-start gap-3">
                        <div className="w-12 text-xs font-bold text-slate-400 pt-3 text-right shrink-0">
                          {slot.hour}
                        </div>

                        <div className="flex-1 space-y-2 border-t border-dashed border-slate-200/90 pt-2">
                          <div className={`grid ${slot.sessions.length > 1 ? 'grid-cols-2' : 'grid-cols-1 max-w-[270px]'} gap-3`}>
                            {slot.sessions.map((ses) => (
                              <div
                                key={ses.id}
                                onClick={ses.isLive ? () => handleJoinLiveClass(liveSession) : () => {
                                  setReminderToast(`Reminder set for "${ses.title}" on ${ses.dateBadge}!`);
                                  setTimeout(() => setReminderToast(''), 3500);
                                }}
                                className={`rounded-[24px] p-4 ${ses.bg} border ${ses.border} shadow-sm flex flex-col justify-between hover:shadow-md transition-all cursor-pointer min-h-[96px] active:scale-[0.98]`}
                              >
                                <div className="flex items-center justify-between">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${ses.badgeBg} ${ses.textColor}`}>
                                      {ses.category}
                                    </span>
                                    {ses.isLive && (
                                      <span className="text-[9px] font-black px-1.5 py-0.5 rounded-full bg-emerald-600 text-white flex items-center gap-1 shadow-xs">
                                        <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse"></span>
                                        LIVE
                                      </span>
                                    )}
                                  </div>
                                  <FiArrowUpRight size={15} className={ses.textColor} />
                                </div>
                                <div className="mt-2.5">
                                  <div className="text-base font-bold text-slate-900 leading-tight">{ses.title}</div>
                                  <div className="text-[12px] text-slate-500 font-semibold mt-0.5 flex items-center justify-between">
                                    <span>{ses.slot}</span>
                                    {ses.trainer && (
                                      <span className="text-[10px] text-slate-400 font-medium">{ses.trainer}</span>
                                    )}
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* 3.5. "2 Month Free Internship" Banner (Matching Reference Image) */}
            <div className="pt-1">
              <div className="relative rounded-[32px] bg-[#D7EEFA] border border-[#BCE1F9] shadow-sm overflow-hidden flex items-center justify-between min-h-[155px]">
                {/* Background Subtle Grid Lines matching Screenshot */}
                <div
                  className="absolute inset-0 pointer-events-none opacity-40"
                  style={{
                    backgroundImage: `
                      linear-gradient(to right, rgba(0, 120, 200, 0.12) 1px, transparent 1px),
                      linear-gradient(to bottom, rgba(0, 120, 200, 0.12) 1px, transparent 1px)
                    `,
                    backgroundSize: '22px 22px',
                  }}
                />

                {/* Left Content */}
                <div className="flex-1 pl-5 pr-2 py-5 space-y-1.5 z-10">
                  <div>
                    <h3 className="text-2xl font-black text-slate-900 tracking-tight leading-none">
                      2 Month Free
                    </h3>
                    <p className="text-base font-black text-sky-800 tracking-tight mt-1">
                      Internship Program
                    </p>
                    <p className="text-[13px] font-bold text-slate-600 mt-2">
                      After Course Completion
                    </p>
                  </div>
                </div>

                {/* Right Image: Excited Student in Mustard Sweater (100% Uncut on All Screens) */}
                <div className="w-36 sm:w-52 h-40 sm:h-48 shrink-0 relative overflow-hidden flex items-end justify-center z-10 -mb-1">
                  <img
                    src="/assets/internship_student.jpg"
                    alt="2 Month Free Internship"
                    className="w-full h-full object-contain object-bottom select-none pointer-events-none drop-shadow-sm"
                  />
                  {/* Soft gradient blend on the left edge of the photo */}
                  <div className="absolute inset-y-0 left-0 w-8 bg-gradient-to-r from-[#D7EEFA] to-transparent pointer-events-none" />
                </div>
              </div>
            </div>

            {/* 4. "Our Courses" Section (from Reference Image) */}
            <div className="space-y-3 pt-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xl font-bold text-slate-900">Our Courses</h3>
              </div>

              {/* Courses Grid matching user syllabus */}
              <div className="grid grid-cols-2 gap-3">
                {OUR_COURSES_LIST.map((course) => (
                  <div
                    key={course.id}
                    className={`rounded-[26px] p-4 ${course.cardBg} border shadow-xs flex flex-col justify-between min-h-[114px] ${
                      course.featured ? 'col-span-2' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className={`w-10 h-10 rounded-full ${course.iconBg} flex items-center justify-center font-bold`}>
                        {renderCourseCardIcon(course.iconType)}
                      </div>
                    </div>
                    <div className="mt-2.5">
                      <div className="text-[14px] font-bold text-slate-900 leading-tight">
                        {course.title}
                      </div>
                      <div className="text-[11px] text-slate-500 font-medium mt-0.5">
                        {course.subtitle}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* 5. "4 Month Master Course" Promo Banner (from Reference Image) */}
            <div className="pt-2 pb-6">
              <div className="relative rounded-[32px] p-5 bg-gradient-to-r from-[#DFF2E8] via-[#E8F6EF] to-[#E3F2EB] border border-[#CFEBDC] shadow-sm overflow-hidden flex items-center justify-between min-h-[150px]">
                {/* Left: Indian Student Character Image */}
                <div className="w-28 h-36 shrink-0 relative overflow-hidden -ml-2 -mb-5 flex items-end">
                  <img
                    src="/assets/student_girl_hero.png"
                    alt="Student"
                    className="w-full h-full object-contain object-bottom select-none pointer-events-none drop-shadow-sm"
                  />
                </div>

                {/* Right Content */}
                <div className="flex-1 pl-3 space-y-2 z-10">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                    <span className="text-[11px] font-bold text-emerald-800 tracking-wide">
                      New Batch Starting Soon!
                    </span>
                  </div>

                  <div>
                    <h4 className="text-xl font-black text-slate-900 leading-tight">
                      4 Month <span className="text-emerald-800">Master Course</span>
                    </h4>
                    <p className="text-xs font-semibold text-slate-600 mt-1">
                      Live Project Learning
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </>
        )}
      </div>

      {/* 5. Floating Bottom Navigation Island (Matching Image 3) */}
      <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-40 select-none">
        <div className="bg-white/95 backdrop-blur-md px-3 py-2 rounded-full shadow-[0_16px_40px_rgba(0,0,0,0.14)] border border-slate-100 flex items-center gap-1.5">
          {/* 1. Home Tab */}
          <button
            type="button"
            onClick={handleGoHome}
            className={`rounded-full py-2 px-3.5 min-h-[44px] transition-all flex items-center justify-center gap-2 cursor-pointer touch-manipulation active:scale-95 ${
              activeNav === 'home'
                ? 'bg-[#18181B] text-white shadow-md'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <FiHome size={19} />
            {activeNav === 'home' && <span className="text-xs font-bold">Home</span>}
          </button>

          {/* 2. Lessons Tab (Image 1) */}
          <button
            type="button"
            onClick={handleGoLessons}
            className={`rounded-full py-2 px-3.5 min-h-[44px] transition-all flex items-center justify-center gap-2 cursor-pointer touch-manipulation active:scale-95 ${
              activeNav === 'lessons'
                ? 'bg-[#18181B] text-white shadow-md'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <FiTrendingUp size={19} />
            {activeNav === 'lessons' && <span className="text-xs font-bold">Lessons</span>}
          </button>

          {/* 3. Notes / Material Tab */}
          <button
            type="button"
            onClick={handleGoNotes}
            className={`rounded-full py-2 px-3.5 min-h-[44px] transition-all flex items-center justify-center gap-2 cursor-pointer touch-manipulation active:scale-95 ${
              activeNav === 'notes'
                ? 'bg-[#18181B] text-white shadow-md'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <FiMessageSquare size={19} />
            {activeNav === 'notes' && <span className="text-xs font-bold">Notes</span>}
          </button>

          {/* 4. Profile Tab */}
          <button
            type="button"
            onClick={handleGoProfile}
            className={`rounded-full py-2 px-3.5 min-h-[44px] transition-all flex items-center justify-center gap-2 cursor-pointer touch-manipulation active:scale-95 ${
              activeNav === 'profile'
                ? 'bg-[#18181B] text-white shadow-md'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <FiUser size={19} />
            {activeNav === 'profile' && <span className="text-xs font-bold">Profile</span>}
          </button>
        </div>
      </div>

      {/* Real-time Admission Waiting Modal Dialog */}
      {joinRequestState === 'waiting' && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in">
          <div className="bg-white w-full sm:max-w-md rounded-t-[32px] sm:rounded-[32px] p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-600 animate-ping"></span>
                <h3 className="text-base font-black text-slate-900">Admission Request Sent</h3>
              </div>
              <button
                type="button"
                onClick={handleCancelJoinRequest}
                className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 hover:text-slate-800"
              >
                <FiX size={18} />
              </button>
            </div>

            <div className="py-2 text-center space-y-3">
              <div className="w-16 h-16 rounded-full bg-blue-50 border-2 border-blue-200 flex items-center justify-center mx-auto text-blue-600 animate-pulse">
                <FiRadio size={30} />
              </div>

              <div>
                <h4 className="text-base font-black text-slate-900">
                  {selectedSession?.title || liveSession?.title || 'Live Class'}
                </h4>
                <p className="text-xs font-semibold text-slate-500 mt-1">
                  Trainer: {selectedSession?.trainerName || liveSession?.trainerName || 'Faculty Mentor'}
                </p>
              </div>

              <div className="bg-blue-50/80 border border-blue-200/60 rounded-2xl p-3 text-xs text-blue-900 font-medium leading-relaxed">
                Your admission request has been delivered to the trainer in real time. Please wait, you will enter the live class automatically once approved.
              </div>

              <div className="text-[11px] font-bold text-slate-500 bg-slate-50 py-1.5 px-3 rounded-full inline-block">
                Student ID: {user?.instituteId || 'RW-STU-2026'} • {user?.name || 'Aarav Kumar'}
              </div>
            </div>

            <div className="pt-1">
              <button
                type="button"
                onClick={handleCancelJoinRequest}
                className="w-full py-3 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs active:scale-95 transition-all cursor-pointer"
              >
                Cancel Join Request
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 6. Interactive Change Profile Photo Modal Dialog */}
      {isEditModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-md rounded-t-[32px] sm:rounded-[32px] p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-lg font-black text-slate-900">Change Profile Photo</h3>
                <p className="text-[11px] text-slate-500 font-medium">Upload your profile photo from device</p>
              </div>
              <button
                type="button"
                onClick={() => setIsEditModalOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 hover:text-slate-800 active:scale-95 transition-transform cursor-pointer"
              >
                <FiX size={18} />
              </button>
            </div>

            {/* Profile Photo Preview & Upload */}
            <div className="flex flex-col items-center justify-center space-y-3 py-2">
              <div className="w-24 h-24 rounded-full border-4 border-white shadow-lg overflow-hidden bg-slate-100 relative">
                <StudentAvatarVisual
                  src={editForm.avatarUrl}
                  alt="Student Preview"
                  iconSize={40}
                />
              </div>

              {/* Upload Photo from Device */}
              <div className="w-full flex items-center gap-2">
                <label className="flex-1 flex items-center justify-center gap-2 text-xs font-black text-slate-800 bg-slate-50 border border-slate-200/80 rounded-2xl px-4 py-3 cursor-pointer hover:bg-slate-100 transition-colors">
                  <FiUploadCloud size={18} className="text-slate-600" />
                  <span>Upload Photo from Device</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleCustomImageUpload}
                  />
                </label>
                {editForm.avatarUrl && (
                  <button
                    type="button"
                    onClick={() => setEditForm((prev) => ({ ...prev, avatarUrl: '' }))}
                    className="px-4 py-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 text-xs font-bold hover:bg-rose-100 cursor-pointer shrink-0"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>

            {/* Verified Student Records (Locked / Managed by Institute) */}
            <div className="space-y-2 pt-1 border-t border-slate-100">
              <div className="flex items-center justify-between text-xs font-bold text-slate-500">
                <span>Institute Verified Records</span>
                <span className="text-[10px] text-emerald-700 bg-emerald-50 border border-emerald-100 px-2 py-0.5 rounded-full flex items-center gap-1 font-black">
                  🔒 Managed by Institute
                </span>
              </div>

              <div className="bg-slate-50 rounded-2xl p-3.5 space-y-2 border border-slate-100 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400 font-semibold">Student Name</span>
                  <span className="text-slate-900 font-black">{studentProfile.name}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400 font-semibold">Institute Roll ID</span>
                  <span className="text-slate-900 font-bold">{studentProfile.instituteId}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400 font-semibold">Enrolled Batch</span>
                  <span className="text-slate-900 font-bold truncate max-w-[180px]">{studentProfile.batch}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400 font-semibold">Course</span>
                  <span className="text-emerald-700 font-bold">4 Month Master Course</span>
                </div>
              </div>
              <p className="text-[10px] text-slate-400 px-1 leading-tight">
                Academic & institute credentials are officially maintained by the institute and cannot be altered by students.
              </p>
            </div>

            {/* Modal Buttons */}
            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsEditModalOpen(false)}
                className="flex-1 py-3 rounded-2xl font-bold text-xs text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSavingAvatar}
                onClick={handleSaveProfile}
                className="flex-1 py-3 rounded-2xl font-bold text-xs text-white bg-[#18181B] hover:bg-black transition-colors shadow-md active:scale-95 cursor-pointer disabled:opacity-50"
              >
                {isSavingAvatar ? 'Saving...' : 'Save Photo'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
