const mongoose = require('mongoose');

const roomRevocationSchema = new mongoose.Schema(
  {
    sessionId: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
    participantId: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
    role: {
      type: String,
      enum: ['student', 'trainer'],
      default: 'student',
    },
    removedBy: {
      type: String,
      default: '',
    },
    removedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

roomRevocationSchema.index({ sessionId: 1, participantId: 1 }, { unique: true });

module.exports = mongoose.model('RoomRevocation', roomRevocationSchema);
