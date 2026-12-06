const { getDb } = require('../db/database');

const LEAD_STATUSES = [
  'New Lead',
  'Contacted',
  'Follow-up',
  'Interested',
  'Qualified',
  'Converted',
  'Not Interested',
  'Lost',
  'Invalid',
];

const CLOSED_STATUSES = new Set(['Converted', 'Not Interested', 'Lost', 'Invalid']);

const SOURCE_TYPES = [
  'Website Enquiry',
  'Landing Page',
  'Resource Download',
  'Event Registration',
];

function todayIsoDate() {
  return new Date().toISOString().slice(0, 10);
}

function generateNextLeadId(db) {
  const year = new Date().getFullYear();
  const prefix = `BK-${year}-`;
  const row = db.prepare(`
    SELECT lead_id FROM leads
    WHERE lead_id LIKE ?
    ORDER BY id DESC
    LIMIT 1
  `).get(`${prefix}%`);

  let nextNum = 1;
  if (row && row.lead_id) {
    const numPart = Number(String(row.lead_id).slice(prefix.length));
    if (Number.isFinite(numPart) && numPart >= 1) {
      nextNum = numPart + 1;
    }
  }
  return `${prefix}${String(nextNum).padStart(4, '0')}`;
}

function validatePublicLeadInput(payload) {
  const errors = {};
  const studentName = String(payload.studentName || payload.name || '').trim();
  const parentName = String(payload.parentName || '').trim();
  const phone = String(payload.phone || '').trim();
  const email = String(payload.email || '').trim();
  const preferredProgram = String(payload.program || payload.preferredProgram || payload.subject || '').trim();
  const preferredFormat = String(payload.format || payload.preferredFormat || 'Enquiry / To Be Discussed').trim();
  const previousExperience = String(payload.experience || payload.previousExperience || '').trim();
  const message = String(payload.message || '').trim();
  const sourceType = SOURCE_TYPES.includes(payload.sourceType) ? payload.sourceType : 'Website Enquiry';
  const sourceName = String(payload.sourceName || 'Admissions Form').trim().slice(0, 80);

  let age = null;
  if (payload.age !== undefined && payload.age !== null && String(payload.age).trim() !== '') {
    const parsedAge = Number(payload.age);
    if (!Number.isInteger(parsedAge) || parsedAge < 3 || parsedAge > 99) {
      errors.age = 'Please enter a valid age between 3 and 99.';
    } else {
      age = parsedAge;
    }
  } else if (sourceName === 'Admissions Form') {
    errors.age = 'Age is required.';
  }

  if (!studentName || studentName.length < 2 || studentName.length > 120) {
    errors.studentName = 'Please enter a valid name (2–120 characters).';
  }

  const digits = phone.replace(/\D/g, '');
  if (!phone || digits.length < 7 || digits.length > 15) {
    errors.phone = 'Please enter a valid phone number (7–15 digits).';
  }

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 160) {
    errors.email = 'Please enter a valid email address.';
  }

  if (!preferredProgram || preferredProgram.length > 120) {
    errors.preferredProgram = 'Please select a preferred programme or subject.';
  }

  if (!preferredFormat || preferredFormat.length > 120) {
    errors.preferredFormat = 'Please select a learning format.';
  }

  if (message.length > 2500) {
    errors.message = 'Message must be under 2500 characters.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    clean: {
      sourceType,
      sourceName,
      studentName,
      parentName: parentName.slice(0, 120),
      age,
      phone: phone.slice(0, 32),
      email: email.slice(0, 160),
      preferredProgram: preferredProgram.slice(0, 120),
      preferredFormat: preferredFormat.slice(0, 120),
      previousExperience: previousExperience.slice(0, 120),
      message,
    },
  };
}

function createLead(payload) {
  const validation = validatePublicLeadInput(payload);
  if (!validation.valid) {
    return { ok: false, errors: validation.errors };
  }

  const db = getDb();
  const c = validation.clean;
  const now = new Date().toISOString();
  const leadId = generateNextLeadId(db);

  const result = db.prepare(`
    INSERT INTO leads (
      lead_id, source_type, source_name,
      student_name, parent_name, age, phone, email,
      preferred_program, preferred_format, previous_experience, message,
      lead_status, admin_notes, follow_up_date, follow_up_notes,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'New Lead', '', NULL, '', ?, ?)
  `).run(
    leadId,
    c.sourceType,
    c.sourceName,
    c.studentName,
    c.parentName,
    c.age,
    c.phone,
    c.email,
    c.preferredProgram,
    c.preferredFormat,
    c.previousExperience,
    c.message,
    now,
    now
  );

  db.prepare(`
    INSERT INTO lead_activities (lead_pk, actor_name, action_type, summary, created_at)
    VALUES (?, 'Public Website', 'CREATED', ?, ?)
  `).run(result.lastInsertRowid, `Submitted via ${c.sourceName} (${c.sourceType})`, now);

  // Return ONLY safe public confirmation data (never internal notes or full records)
  return {
    ok: true,
    confirmation: {
      leadId,
      studentName: c.studentName,
      preferredProgram: c.preferredProgram,
      preferredFormat: c.preferredFormat,
      status: 'New Lead',
      createdAt: now,
    },
  };
}

function buildLeadWhereClause(filters = {}) {
  const where = [];
  const params = [];

  if (filters.search) {
    const q = `%${String(filters.search).trim()}%`;
    where.push('(student_name LIKE ? OR phone LIKE ? OR email LIKE ? OR lead_id LIKE ?)');
    params.push(q, q, q, q);
  }

  if (filters.status && filters.status !== 'all') {
    where.push('lead_status = ?');
    params.push(String(filters.status));
  }

  if (filters.program && filters.program !== 'all') {
    where.push('preferred_program = ?');
    params.push(String(filters.program));
  }

  if (filters.sourceType && filters.sourceType !== 'all') {
    where.push('source_type = ?');
    params.push(String(filters.sourceType));
  }

  if (filters.dateFrom) {
    where.push('substr(created_at, 1, 10) >= ?');
    params.push(String(filters.dateFrom));
  }

  if (filters.dateTo) {
    where.push('substr(created_at, 1, 10) <= ?');
    params.push(String(filters.dateTo));
  }

  const today = todayIsoDate();
  if (filters.followUp === 'overdue') {
    where.push("follow_up_date IS NOT NULL AND follow_up_date != '' AND follow_up_date < ? AND lead_status NOT IN ('Converted', 'Not Interested', 'Lost', 'Invalid')");
    params.push(today);
  } else if (filters.followUp === 'pending') {
    where.push("follow_up_date IS NOT NULL AND follow_up_date != '' AND follow_up_date >= ? AND lead_status NOT IN ('Converted', 'Not Interested', 'Lost', 'Invalid')");
    params.push(today);
  }

  const sqlWhere = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  return { sqlWhere, params };
}

function listLeads(filters = {}) {
  const db = getDb();
  const { sqlWhere, params } = buildLeadWhereClause(filters);
  const sortDir = filters.sort === 'oldest' ? 'ASC' : 'DESC';

  const page = Math.max(1, Number(filters.page) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(filters.pageSize) || 15));
  const offset = (page - 1) * pageSize;

  const totalRow = db.prepare(`SELECT COUNT(*) AS cnt FROM leads ${sqlWhere}`).get(...params);
  const total = totalRow ? totalRow.cnt : 0;

  const rows = db.prepare(`
    SELECT * FROM leads
    ${sqlWhere}
    ORDER BY created_at ${sortDir}, id ${sortDir}
    LIMIT ? OFFSET ?
  `).all(...params, pageSize, offset);

  return {
    items: rows,
    pagination: {
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    },
  };
}

function getAllFilteredLeadsForExport(filters = {}) {
  const db = getDb();
  const { sqlWhere, params } = buildLeadWhereClause(filters);
  const sortDir = filters.sort === 'oldest' ? 'ASC' : 'DESC';

  return db.prepare(`
    SELECT * FROM leads
    ${sqlWhere}
    ORDER BY created_at ${sortDir}, id ${sortDir}
  `).all(...params);
}

function getLeadById(idOrLeadId) {
  const db = getDb();
  const lead = db.prepare(`
    SELECT * FROM leads
    WHERE id = ? OR lead_id = ?
    LIMIT 1
  `).get(Number(idOrLeadId) || -1, String(idOrLeadId));

  if (!lead) return null;

  const activities = db.prepare(`
    SELECT id, actor_name, action_type, summary, created_at
    FROM lead_activities
    WHERE lead_pk = ?
    ORDER BY id DESC
  `).all(lead.id);

  return { lead, activities };
}

function updateLead(idOrLeadId, updates, actorName = 'Admin') {
  const db = getDb();
  const existing = db.prepare('SELECT * FROM leads WHERE id = ? OR lead_id = ? LIMIT 1')
    .get(Number(idOrLeadId) || -1, String(idOrLeadId));

  if (!existing) return { ok: false, notFound: true };

  const next = {
    student_name: updates.studentName !== undefined ? String(updates.studentName).trim() : existing.student_name,
    parent_name: updates.parentName !== undefined ? String(updates.parentName).trim() : existing.parent_name,
    age: updates.age !== undefined
      ? (updates.age === '' || updates.age === null ? null : Number(updates.age))
      : existing.age,
    phone: updates.phone !== undefined ? String(updates.phone).trim() : existing.phone,
    email: updates.email !== undefined ? String(updates.email).trim() : existing.email,
    preferred_program: updates.preferredProgram !== undefined ? String(updates.preferredProgram).trim() : existing.preferred_program,
    preferred_format: updates.preferredFormat !== undefined ? String(updates.preferredFormat).trim() : existing.preferred_format,
    previous_experience: updates.previousExperience !== undefined ? String(updates.previousExperience).trim() : existing.previous_experience,
    lead_status: updates.leadStatus !== undefined ? String(updates.leadStatus).trim() : existing.lead_status,
    admin_notes: updates.adminNotes !== undefined ? String(updates.adminNotes) : existing.admin_notes,
    follow_up_date: updates.followUpDate !== undefined
      ? (String(updates.followUpDate || '').trim() || null)
      : existing.follow_up_date,
    follow_up_notes: updates.followUpNotes !== undefined ? String(updates.followUpNotes) : existing.follow_up_notes,
  };

  if (!LEAD_STATUSES.includes(next.lead_status)) {
    return { ok: false, error: 'Invalid lead status selected.' };
  }
  if (!next.student_name || !next.phone || !next.email) {
    return { ok: false, error: 'Name, phone, and email cannot be empty.' };
  }
  if (next.age !== null && (!Number.isInteger(next.age) || next.age < 3 || next.age > 99)) {
    return { ok: false, error: 'Age must be between 3 and 99.' };
  }
  if (next.follow_up_date && !/^\d{4}-\d{2}-\d{2}$/.test(next.follow_up_date)) {
    return { ok: false, error: 'Follow-up date must be YYYY-MM-DD.' };
  }

  const now = new Date().toISOString();
  db.prepare(`
    UPDATE leads SET
      student_name = ?,
      parent_name = ?,
      age = ?,
      phone = ?,
      email = ?,
      preferred_program = ?,
      preferred_format = ?,
      previous_experience = ?,
      lead_status = ?,
      admin_notes = ?,
      follow_up_date = ?,
      follow_up_notes = ?,
      updated_at = ?
    WHERE id = ?
  `).run(
    next.student_name,
    next.parent_name,
    next.age,
    next.phone,
    next.email,
    next.preferred_program,
    next.preferred_format,
    next.previous_experience,
    next.lead_status,
    next.admin_notes,
    next.follow_up_date,
    next.follow_up_notes,
    now,
    existing.id
  );

  const changes = [];
  if (next.lead_status !== existing.lead_status) {
    changes.push(`Status changed from "${existing.lead_status}" to "${next.lead_status}"`);
  }
  if ((next.follow_up_date || '') !== (existing.follow_up_date || '')) {
    changes.push(next.follow_up_date ? `Follow-up scheduled for ${next.follow_up_date}` : 'Follow-up date cleared');
  }
  if (next.admin_notes !== existing.admin_notes || next.follow_up_notes !== existing.follow_up_notes) {
    changes.push('Updated internal notes');
  }
  if (changes.length === 0) {
    changes.push('Updated lead details');
  }

  db.prepare(`
    INSERT INTO lead_activities (lead_pk, actor_name, action_type, summary, created_at)
    VALUES (?, ?, 'UPDATED', ?, ?)
  `).run(existing.id, actorName, changes.join(' · '), now);

  return { ok: true, data: getLeadById(existing.id) };
}

function deleteLead(idOrLeadId) {
  const db = getDb();
  const existing = db.prepare('SELECT id FROM leads WHERE id = ? OR lead_id = ? LIMIT 1')
    .get(Number(idOrLeadId) || -1, String(idOrLeadId));
  if (!existing) return false;
  db.prepare('DELETE FROM leads WHERE id = ?').run(existing.id);
  return true;
}

function getDashboardSummary() {
  const db = getDb();
  const today = todayIsoDate();

  const counts = db.prepare(`
    SELECT
      COUNT(*) AS total,
      SUM(CASE WHEN lead_status = 'New Lead' THEN 1 ELSE 0 END) AS newLeads,
      SUM(CASE WHEN lead_status = 'Contacted' THEN 1 ELSE 0 END) AS contacted,
      SUM(CASE WHEN lead_status = 'Follow-up' THEN 1 ELSE 0 END) AS followUp,
      SUM(CASE WHEN lead_status = 'Interested' THEN 1 ELSE 0 END) AS interested,
      SUM(CASE WHEN lead_status = 'Converted' THEN 1 ELSE 0 END) AS converted
    FROM leads
  `).get();

  const followUpRows = db.prepare(`
    SELECT id, lead_id, student_name, phone, preferred_program, lead_status, follow_up_date, follow_up_notes
    FROM leads
    WHERE follow_up_date IS NOT NULL AND follow_up_date != ''
      AND lead_status NOT IN ('Converted', 'Not Interested', 'Lost', 'Invalid')
    ORDER BY follow_up_date ASC
    LIMIT 20
  `).all();

  const overdueFollowUps = followUpRows.filter((r) => r.follow_up_date < today);
  const upcomingFollowUps = followUpRows.filter((r) => r.follow_up_date >= today);

  const byProgram = db.prepare(`
    SELECT preferred_program AS label, COUNT(*) AS count
    FROM leads
    GROUP BY preferred_program
    ORDER BY count DESC
  `).all();

  const recentLeads = db.prepare(`
    SELECT id, lead_id, student_name, phone, preferred_program, preferred_format, lead_status, created_at
    FROM leads
    ORDER BY created_at DESC, id DESC
    LIMIT 6
  `).all();

  return {
    counts: {
      total: counts?.total || 0,
      newLeads: counts?.newLeads || 0,
      contacted: counts?.contacted || 0,
      followUp: counts?.followUp || 0,
      interested: counts?.interested || 0,
      converted: counts?.converted || 0,
    },
    overdueFollowUps,
    upcomingFollowUps,
    byProgram,
    recentLeads,
  };
}

function escapeCsvCell(value) {
  let str = String(value ?? '');
  // Prevent CSV spreadsheet formula injection
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

function leadsToCsv(rows) {
  const headers = [
    'Lead ID',
    'Name',
    'Phone',
    'Email',
    'Age',
    'Programme',
    'Learning Format',
    'Status',
    'Source Type',
    'Enquiry Date',
    'Follow-up Date',
  ];

  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const r of rows) {
    lines.push([
      r.lead_id,
      r.student_name,
      r.phone,
      r.email,
      r.age ?? '',
      r.preferred_program,
      r.preferred_format,
      r.lead_status,
      r.source_type,
      r.created_at,
      r.follow_up_date || '',
    ].map(escapeCsvCell).join(','));
  }
  return lines.join('\r\n');
}

function getSettings() {
  const db = getDb();
  const rows = db.prepare('SELECT key, value FROM app_settings').all();
  const map = {
    institutionName: 'Bhavarasa Kalakshetra',
    contactPhone: '+91 80750 95470',
    location: [
      'Bhavarasa Kalakshetra',
      'Joker Showreel',
      'Manath Thoppil Building',
      'Near Sunrise Hospital',
      'Kakkanad, Kochi',
      'Ernakulam, Kerala – 682021',
      'India.',
    ].join('\n'),
    defaultLeadSort: 'newest',
  };
  for (const r of rows) {
    map[r.key] = r.value;
  }
  return map;
}

function updateSettings(updates) {
  const db = getDb();
  const now = new Date().toISOString();
  const allowed = ['institutionName', 'contactPhone', 'location', 'defaultLeadSort'];
  const stmt = db.prepare(`
    INSERT INTO app_settings (key, value, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
  `);
  for (const key of allowed) {
    if (updates[key] !== undefined) {
      stmt.run(key, String(updates[key]).trim().slice(0, 500), now);
    }
  }
  return getSettings();
}

module.exports = {
  LEAD_STATUSES,
  CLOSED_STATUSES,
  SOURCE_TYPES,
  createLead,
  listLeads,
  getAllFilteredLeadsForExport,
  getLeadById,
  updateLead,
  deleteLead,
  getDashboardSummary,
  leadsToCsv,
  getSettings,
  updateSettings,
};
