const express = require('express');
const { createLead } = require('../services/leadService');
const { createRateLimiter } = require('../middleware/rateLimit');

const router = express.Router();
const publicSubmitLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 20 });

// Public Lead Submission Endpoint (Admissions Form, Contact Form, and future Landing/Event forms)
router.post('/leads', publicSubmitLimiter, (req, res) => {
  try {
    const body = req.body || {};

    // Honeypot spam protection: bots filling hidden `website` field receive silent rejection
    if (body.website && String(body.website).trim() !== '') {
      return res.status(400).json({ ok: false, error: 'Unable to process submission.' });
    }

    const result = createLead(body);
    if (!result.ok) {
      return res.status(400).json({
        ok: false,
        error: 'Please review the highlighted fields and try again.',
        errors: result.errors,
      });
    }

    return res.status(201).json({
      ok: true,
      message: 'Your enquiry has been received by Bhavarasa Kalakshetra.',
      lead: result.confirmation,
    });
  } catch (err) {
    console.error('[publicLeads] Error creating lead:', err);
    return res.status(500).json({
      ok: false,
      error: 'A server error occurred while saving your enquiry. Please try again or reach us on WhatsApp.',
    });
  }
});

module.exports = router;
