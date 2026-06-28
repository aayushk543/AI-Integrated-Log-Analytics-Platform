/**
 * Alert routes — CRUD for alert configurations and history management.
 */
import { Router } from 'express';
import Alert, { AlertHistory } from '../models/Alert.js';

const router = Router();

/**
 * GET /api/alerts — list all alert configurations
 */
router.get('/', async (req, res) => {
  try {
    const { status } = req.query;
    const filter = status ? { status } : {};
    const alerts = await Alert.find(filter).sort({ createdAt: -1 }).lean();
    res.json({ count: alerts.length, alerts });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch alerts' });
  }
});

/**
 * POST /api/alerts — create a new alert rule
 */
router.post('/', async (req, res) => {
  try {
    const { name, description, condition, action } = req.body;

    if (!name || !condition || !condition.type || condition.threshold === undefined) {
      return res.status(400).json({
        error: 'name, condition.type, and condition.threshold are required',
      });
    }

    const alert = await Alert.create({
      name,
      description,
      condition,
      action: action || { type: 'in_app', enabled: true },
    });

    res.status(201).json(alert);
  } catch (err) {
    console.error('[Alerts] Create error:', err.message);
    res.status(500).json({ error: 'Failed to create alert' });
  }
});

/**
 * PUT /api/alerts/:id — update an alert configuration
 */
router.put('/:id', async (req, res) => {
  try {
    const { name, description, condition, action, status } = req.body;

    const update = {};
    if (name) update.name = name;
    if (description !== undefined) update.description = description;
    if (condition) update.condition = condition;
    if (action) update.action = action;
    if (status) update.status = status;

    const alert = await Alert.findByIdAndUpdate(req.params.id, update, { new: true });

    if (!alert) {
      return res.status(404).json({ error: 'Alert not found' });
    }

    res.json(alert);
  } catch (err) {
    res.status(500).json({ error: 'Failed to update alert' });
  }
});

/**
 * DELETE /api/alerts/:id — delete an alert configuration
 */
router.delete('/:id', async (req, res) => {
  try {
    const alert = await Alert.findByIdAndDelete(req.params.id);
    if (!alert) {
      return res.status(404).json({ error: 'Alert not found' });
    }
    res.json({ deleted: true, id: req.params.id });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete alert' });
  }
});

/**
 * GET /api/alerts/history — get triggered alert history
 */
router.get('/history', async (req, res) => {
  try {
    const { status, page = 1, limit = 20 } = req.query;
    const filter = status ? { status } : {};
    const skip = (parseInt(page) - 1) * parseInt(limit);
    const limitNum = Math.min(parseInt(limit), 100);

    const [history, total] = await Promise.all([
      AlertHistory.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limitNum)
        .lean(),
      AlertHistory.countDocuments(filter),
    ]);

    res.json({
      history,
      pagination: {
        page: parseInt(page),
        limit: limitNum,
        total,
        totalPages: Math.ceil(total / limitNum),
      },
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch alert history' });
  }
});

/**
 * POST /api/alerts/:id/acknowledge — acknowledge a triggered alert
 */
router.post('/:id/acknowledge', async (req, res) => {
  try {
    const entry = await AlertHistory.findByIdAndUpdate(
      req.params.id,
      { status: 'acknowledged', acknowledgedAt: new Date() },
      { new: true }
    );

    if (!entry) {
      return res.status(404).json({ error: 'Alert history entry not found' });
    }

    // Reset the parent alert to active
    await Alert.findByIdAndUpdate(entry.alertId, { status: 'active' });

    res.json(entry);
  } catch (err) {
    res.status(500).json({ error: 'Failed to acknowledge alert' });
  }
});

/**
 * POST /api/alerts/:id/resolve — resolve a triggered alert
 */
router.post('/:id/resolve', async (req, res) => {
  try {
    const entry = await AlertHistory.findByIdAndUpdate(
      req.params.id,
      { status: 'resolved', resolvedAt: new Date() },
      { new: true }
    );

    if (!entry) {
      return res.status(404).json({ error: 'Alert history entry not found' });
    }

    await Alert.findByIdAndUpdate(entry.alertId, { status: 'active' });

    res.json(entry);
  } catch (err) {
    res.status(500).json({ error: 'Failed to resolve alert' });
  }
});

export default router;
