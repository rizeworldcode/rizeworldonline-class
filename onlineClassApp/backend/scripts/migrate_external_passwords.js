#!/usr/bin/env node
'use strict';

/**
 * External & Classroom Account Password Audit / Migration Script
 *
 * Default mode is strictly READ-ONLY (--dry-run).
 * Never logs passwords, hashes, or MongoDB URIs.
 * Writes only when --execute AND --confirm-backup are explicitly passed.
 */

const path = require('path');
const fs = require('fs');
const dotenv = require('dotenv');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { initAuthModels } = require('../models/ExternalModels');
const User = require('../models/User');

const envDir = path.resolve(__dirname, '..');
dotenv.config({ path: path.join(envDir, '.env') });
if (fs.existsSync(path.join(envDir, '.env.local'))) {
  dotenv.config({ path: path.join(envDir, '.env.local'), override: true });
}

const args = new Set(process.argv.slice(2));
const isExecute = args.has('--execute') && args.has('--confirm-backup');
const isDryRun = !isExecute;
const BCRYPT_REGEX = /^\$2[aby]\$\d+\$/;

function classifyPassword(hashedOrPlain, plainField) {
  const primary = String(hashedOrPlain || '').trim();
  const legacyPlain = String(plainField || '').trim();
  if (primary && BCRYPT_REGEX.test(primary)) {
    return legacyPlain ? 'bcrypt_with_legacy_plain' : 'bcrypt_clean';
  }
  if (primary || legacyPlain) {
    return 'plaintext_needs_hash';
  }
  return 'empty_needs_reset';
}

async function run() {
  const report = {
    mode: isDryRun ? 'DRY_RUN_READ_ONLY' : 'EXECUTE_MIGRATION',
    timestamp: new Date().toISOString(),
    users: { total: 0, bcrypt_clean: 0, plaintext_needs_hash: 0, empty_needs_reset: 0, flaggedIds: [] },
    externalStudents: { total: 0, bcrypt_clean: 0, bcrypt_with_legacy_plain: 0, plaintext_needs_hash: 0, empty_needs_reset: 0, flaggedIds: [] },
    externalTechers: { total: 0, bcrypt_clean: 0, bcrypt_with_legacy_plain: 0, plaintext_needs_hash: 0, empty_needs_reset: 0, flaggedIds: [] },
  };

  let primaryConn = null;
  let authBundle = null;

  try {
    if (process.env.MONGO_URI) {
      primaryConn = await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 10000 });
      const users = await User.find({}, { instituteId: 1, role: 1, passwordHash: 1 }).lean();
      report.users.total = users.length;
      for (const u of users) {
        const cls = classifyPassword(u.passwordHash, '');
        if (cls === 'bcrypt_clean') report.users.bcrypt_clean++;
        else if (cls === 'plaintext_needs_hash') {
          report.users.plaintext_needs_hash++;
          report.users.flaggedIds.push({ id: u.instituteId, role: u.role, status: cls });
        } else {
          report.users.empty_needs_reset++;
          report.users.flaggedIds.push({ id: u.instituteId, role: u.role, status: cls });
        }
      }
    }

    if (process.env.AUTH_MONGO_URI) {
      authBundle = await initAuthModels(process.env.AUTH_MONGO_URI);
      const students = await authBundle.ExternalStudent.find(
        { is_deleted: { $ne: true } },
        { student_ID: 1, student_password: 1, plain_password: 1 }
      ).lean();
      report.externalStudents.total = students.length;

      for (const s of students) {
        const cls = classifyPassword(s.student_password, s.plain_password);
        report.externalStudents[cls]++;
        if (cls !== 'bcrypt_clean') {
          report.externalStudents.flaggedIds.push({ id: s.student_ID, status: cls });
          if (isExecute) {
            if (cls === 'bcrypt_with_legacy_plain') {
              await authBundle.ExternalStudent.updateOne({ _id: s._id }, { $unset: { plain_password: '' } });
            } else if (cls === 'plaintext_needs_hash') {
              const raw = String(s.student_password || s.plain_password || '');
              const hash = await bcrypt.hash(raw, 10);
              await authBundle.ExternalStudent.updateOne(
                { _id: s._id },
                { $set: { student_password: hash }, $unset: { plain_password: '' } }
              );
            }
          }
        }
      }

      const [t1, t2] = await Promise.all([
        authBundle.ExternalTecher.find({}, { techer_ID: 1, password: 1, techer_password: 1, passwordHash: 1, plain_password: 1 }).lean(),
        authBundle.ExternalTecherPlural.find({}, { techer_ID: 1, password: 1, techer_password: 1, passwordHash: 1, plain_password: 1 }).lean(),
      ]);
      const techers = [
        ...t1.map((t) => ({ ...t, model: authBundle.ExternalTecher })),
        ...t2.map((t) => ({ ...t, model: authBundle.ExternalTecherPlural })),
      ];
      report.externalTechers.total = techers.length;

      for (const t of techers) {
        const stored = t.password || t.techer_password || t.passwordHash || '';
        const cls = classifyPassword(stored, t.plain_password);
        report.externalTechers[cls]++;
        if (cls !== 'bcrypt_clean') {
          report.externalTechers.flaggedIds.push({ id: t.techer_ID, status: cls });
          if (isExecute) {
            if (cls === 'bcrypt_with_legacy_plain') {
              await t.model.updateOne({ _id: t._id }, { $unset: { plain_password: '' } });
            } else if (cls === 'plaintext_needs_hash') {
              const raw = String(stored || t.plain_password || '');
              const hash = await bcrypt.hash(raw, 10);
              await t.model.updateOne(
                { _id: t._id },
                { $set: { password: hash }, $unset: { plain_password: '' } }
              );
            }
          }
        }
      }
    }

    console.log(JSON.stringify(report, null, 2));
  } finally {
    if (authBundle?.conn) await authBundle.conn.close().catch(() => {});
    if (primaryConn) await mongoose.disconnect().catch(() => {});
  }
}

run().catch((err) => {
  console.error('Migration script error:', err.message);
  process.exit(1);
});
