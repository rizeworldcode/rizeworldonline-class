const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    instituteId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    passwordHash: {
      type: String,
      required: true,
    },
    role: {
      type: String,
      enum: ['student', 'trainer'],
      required: true,
    },
    batch: {
      type: String,
      default: 'AI & Digital Marketing - Batch A1',
    },
    specialization: {
      type: String,
      default: 'AI & Performance Marketing',
    },
    attendanceRate: {
      type: Number,
      default: 94,
    },
    avatarUrl: {
      type: String,
      default: '',
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('User', userSchema);
