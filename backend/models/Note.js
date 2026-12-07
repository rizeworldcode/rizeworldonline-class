const mongoose = require('mongoose');

const noteSchema = new mongoose.Schema(
  {
    noteId: {
      type: String,
      required: true,
      unique: true,
    },
    title: {
      type: String,
      required: true,
    },
    description: {
      type: String,
      default: '',
    },
    subject: {
      type: String,
      default: 'AI & Digital Marketing',
    },
    trainerName: {
      type: String,
      default: 'Prof. Neha Sharma',
    },
    trainerId: {
      type: String,
      default: 'RW-TRN-104',
    },
    fileName: {
      type: String,
      required: true,
    },
    fileType: {
      type: String,
      default: 'application/pdf',
    },
    fileSize: {
      type: String,
      default: '240 KB',
    },
    fileData: {
      type: String, // Base64 data URL or raw text content
      default: '',
    },
    uploadedDate: {
      type: String,
      default: 'Today',
    },
    downloadsCount: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Note', noteSchema);
