const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

// Schema for a single certificate (per admission)
const CertificateSchema = new mongoose.Schema({
  courseName: { type: String, required: true },
  certificatePath: { type: String, required: true },
  issuedAt: { type: Date, default: Date.now },
});

// Schema for a single payment entry
const PaymentSchema = new mongoose.Schema({
  amount: { type: Number, required: true },
  paymentMethod: { type: String, enum: ['Online', 'Cash'], default: 'Cash' },
  utrNumber: { type: String, default: '' },
  date: { type: Date, default: Date.now },
});

// Schema for a single admission
const AdmissionSchema = new mongoose.Schema({
  admissionId: { type: String, required: true },
  courses: { type: [String], required: true, default: [] },
  courseDuration: { type: String, required: true, default: 'N/A' },
  totalFee: { type: Number, required: true, default: 0 },
  totalPaidFee: { type: Number, required: true, default: 0 },
  pendingFee: { type: Number, required: true, default: 0 },
  feesStatus: { type: String, enum: ['Pending', 'Partial', 'Clear'], default: 'Pending' },
  feesInstallment: { type: Number, default: 0 },
  payments: [PaymentSchema],
  certificates: [CertificateSchema],
  startDate: { type: Date, required: true, default: Date.now },
  endDate: {
    type: Date,
    required: true,
    default: function () {
      const date = new Date();
      date.setMonth(date.getMonth() + 3);
      return date;
    },
  },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

// Main Student schema (for second Auth & Student/Trainer DB)
const StudentSchema = new mongoose.Schema({
  student_ID: { type: String, required: true, unique: true },
  student_name: { type: String, required: true },
  student_password: { type: String, required: true },
  plain_password: { type: String, default: '' },
  email: { type: String, default: '' },
  phone: { type: String, required: true },
  address: { type: String, default: '' },
  selected_course_name: { type: [String], default: [] },
  course_duration: { type: String, default: '' },
  total_fee: { type: Number, default: 0 },
  total_paid_fee: { type: Number, default: 0 },
  pending_fee: { type: Number, default: 0 },
  status: { type: String, enum: ['Pending', 'Partial', 'Clear'], default: 'Pending' },
  fee: [
    {
      amount: Number,
      payment_method: String,
      date: Date,
      utr_Number: String,
    },
  ],
  certificate_photo: { type: String, default: '' },
  certificates: [CertificateSchema],
  course_start_date: { type: Date },
  course_end_date: { type: Date },
  fee_installment: { type: Number, default: 0 },
  referred_by_id: { type: mongoose.Schema.Types.ObjectId, ref: 'referred', default: null },
  admissions: [AdmissionSchema],
  completed_modules: { type: [String], default: [] },
  avatarUrl: { type: String, default: '' },
  profile_pic: { type: String, default: '' },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
  is_deleted: { type: Boolean, default: false },
  deleted_at: { type: Date, default: null },
}, { strict: false });

StudentSchema.methods.comparePassword = async function (candidatePassword) {
  return await bcrypt.compare(String(candidatePassword), String(this.student_password || ''));
};

// Trainer schema matching user's updated TecherSchema
const TecherSchema = new mongoose.Schema(
  {
    techer_name: { type: String, required: true },
    techer_ID: { type: String, required: true },
    course_name: { type: String, default: '' },
    phone: { type: String, default: '' },
    email: { type: String, default: '' },
    address: { type: String, default: '' },
    password: { type: String, default: '' },
    plain_password: { type: String, default: '' },
    is_active: { type: Boolean, default: true },
    created_at: { type: Date, default: Date.now },
    updated_at: { type: Date, default: Date.now },
  },
  { strict: false }
);

const BatchSchema = new mongoose.Schema(
  {
    batch_id: String,
    batch_name: String,
    course_name: String,
    mode: String,
    status: String,
    timing: String,
    days: [String],
    trainer_name: String,
    students: [mongoose.Schema.Types.Mixed],
  },
  { strict: false }
);

async function initAuthModels(authUri) {
  const conn = await mongoose
    .createConnection(authUri, { serverSelectionTimeoutMS: 10000 })
    .asPromise();

  // Mongoose pluralizes "Techer " to "techer " (which exists in the external DB); also check "techers".
  const ExternalStudent = conn.model('ExternalStudent', StudentSchema, 'students');
  const ExternalTecher = conn.model('ExternalTecher', TecherSchema, 'techer ');
  const ExternalTecherPlural = conn.model('ExternalTecherPlural', TecherSchema, 'techers');
  const ExternalBatch = conn.model('ExternalBatch', BatchSchema, 'batches');

  return {
    conn,
    ExternalStudent,
    ExternalTecher,
    ExternalTecherPlural,
    ExternalBatch,
  };
}

module.exports = { initAuthModels };
