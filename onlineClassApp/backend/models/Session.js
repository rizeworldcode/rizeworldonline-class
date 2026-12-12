const mongoose = require('mongoose');

const sessionSchema = new mongoose.Schema(
  {
    sessionId: {
      type: String,
      required: true,
      unique: true,
    },
    title: {
      type: String,
      required: true,
    },
    trainerName: {
      type: String,
      required: true,
    },
    trainerId: {
      type: String,
      default: 'RW-TRN-104',
    },
    trainerAvatar: {
      type: String,
      default: '/assets/trainer_avatar.jpg',
    },
    batchId: {
      type: String,
      default: '',
    },
    batch: {
      type: String,
      default: 'AI & Digital Marketing',
    },
    moduleName: {
      type: String,
      default: '',
    },
    domain: {
      type: String,
      default: 'Marketing',
    },
    avatar: {
      type: String,
      default: '/assets/trainer_avatar.jpg',
    },
    bannerImage: {
      type: String,
      default: '',
    },
    status: {
      type: String,
      enum: ['live', 'upcoming', 'completed'],
      default: 'upcoming',
    },
    dayCategory: {
      type: String,
      enum: ['today', 'tomorrow'],
      default: 'today',
    },
    timeSlot: {
      type: String,
      required: true,
    },
    countdownBadge: {
      type: String,
      default: 'Scheduled',
    },
    startedAgo: {
      type: String,
      default: 'Started 18m ago',
    },
    joinedCount: {
      type: Number,
      default: 26,
    },
    roomCode: {
      type: String,
      default: 'RW-LIVE-101',
    },
    startDate: {
      type: String,
      default: '',
    },
    endDate: {
      type: String,
      default: '',
    },
    durationDays: {
      type: Number,
      default: 30,
    },
    dailyStartTime: {
      type: String,
      default: '',
    },
    dailyEndTime: {
      type: String,
      default: '',
    },
    dailyTimeRange: {
      type: String,
      default: '',
    },
    isRecurring: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Session', sessionSchema);
