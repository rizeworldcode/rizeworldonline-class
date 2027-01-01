const mongoose = require('mongoose');

const activeStreamConnectionSchema = new mongoose.Schema(
  {
    connectionId: {
      type: String,
      required: true,
    },
    workerId: {
      type: String,
      required: true,
    },
    userId: {
      type: String,
      required: true,
    },
    participantId: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
    sessionId: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
    channel: {
      type: String,
      enum: ['socket_main', 'socket_voice', 'native_screen', 'native_audio'],
      required: true,
    },
    slot: {
      type: Number,
      default: 0,
      required: true,
    },
    lastHeartbeatAt: {
      type: Date,
      default: Date.now,
      required: true,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
  },
  { timestamps: true }
);

// Unique compound index enforcing max 1 active connection per (participantId, sessionId, channel, slot)
activeStreamConnectionSchema.index(
  { participantId: 1, sessionId: 1, channel: 1, slot: 1 },
  { unique: true }
);

// TTL index for stale-connection recovery after worker crashes
activeStreamConnectionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model('ActiveStreamConnection', activeStreamConnectionSchema);
