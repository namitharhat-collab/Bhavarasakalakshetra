const express = require('express');
const { requireAdminApi } = require('../middleware/auth');
const {
  LEAD_STATUSES,
  SOURCE_TYPES,
  listLeads,
  getAllFilteredLeadsForExport,
  getLeadById,
  updateLead,
  deleteLead,
  getDashboardSummary,
  leadsToCsv,
  getSettings,
  updateSettings,
} = require('../services/leadService');

const router = express.Router();

// Protect every route in this module
router.use(requireAdminApi);

router.get('/dashboard', (req, res) => {
  try {
    const summary = getDashboardSummary();
    return res.json({
      ok: true,
      statuses: LEAD_STATUSES,
      sourceTypes: SOURCE_TYPES,
      ...summary,
    });
  } catch (err) {
    console.error('[adminLeads] Dashboard error:', err);
    return res.status(500).json({ ok: false, error: 'Failed to load dashboard metrics.' });
  }
});

router.get('/leads', (req, res) => {
  try {
    const result = listLeads({
      search: req.query.search,
      status: req.query.status,
      program: req.query.program,
      sourceType: req.query.sourceType,
      dateFrom: req.query.dateFrom,
      dateTo: req.query.dateTo,
      followUp: req.query.followUp,
      sort: req.query.sort,
      page: req.query.page,
      pageSize: req.query.pageSize,
    });

    return res.json({
      ok: true,
      statuses: LEAD_STATUSES,
      sourceTypes: SOURCE_TYPES,
      ...result,
    });
  } catch (err) {
    console.error('[adminLeads] List error:', err);
    return res.status(500).json({ ok: false, error: 'Failed to fetch leads.' });
  }
});

router.get('/leads/export.csv', (req, res) => {
  try {
    const rows = getAllFilteredLeadsForExport({
      search: req.query.search,
      status: req.query.status,
      program: req.query.program,
      sourceType: req.query.sourceType,
      dateFrom: req.query.dateFrom,
      dateTo: req.query.dateTo,
      followUp: req.query.followUp,
      sort: req.query.sort,
    });

    const csv = leadsToCsv(rows);
    const stamp = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="bhavarasa-leads-${stamp}.csv"`);
    return res.send(csv);
  } catch (err) {
    console.error('[adminLeads] CSV export error:', err);
    return res.status(500).json({ ok: false, error: 'Failed to export CSV.' });
  }
});

router.get('/leads/:id', (req, res) => {
  const data = getLeadById(req.params.id);
  if (!data) {
    return res.status(404).json({ ok: false, error: 'Lead not found.' });
  }
  return res.json({ ok: true, ...data });
});

router.patch('/leads/:id', (req, res) => {
  const actor = req.adminUser?.displayName || req.adminUser?.username || 'Admin';
  const result = updateLead(req.params.id, req.body || {}, actor);
  if (!result.ok) {
    return res.status(result.notFound ? 404 : 400).json({
      ok: false,
      error: result.error || 'Lead not found.',
    });
  }
  return res.json({ ok: true, ...result.data });
});

router.delete('/leads/:id', (req, res) => {
  const deleted = deleteLead(req.params.id);
  if (!deleted) {
    return res.status(404).json({ ok: false, error: 'Lead not found.' });
  }
  return res.json({ ok: true });
});

router.get('/settings', (req, res) => {
  return res.json({ ok: true, settings: getSettings() });
});

router.put('/settings', (req, res) => {
  const settings = updateSettings(req.body || {});
  return res.json({ ok: true, settings });
});

module.exports = router;
