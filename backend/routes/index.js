const router = require('express').Router();
const { checkAiHealth } = require('../services/aiClient');
const mongoose = require('mongoose');

router.get('/health', async (_req, res) => {
  const ai = await checkAiHealth();
  const dbConnected = mongoose.connection.readyState === 1;
  res.json({
    success: true,
    status: dbConnected ? 'healthy' : 'degraded',
    service: 'gramaforge-backend',
    revision: process.env.VERCEL_GIT_COMMIT_SHA || null,
    mongodb: dbConnected ? 'connected' : 'disconnected',
    aiService: {
      ...ai,
      message: ai.online
        ? (ai.authenticated ? 'Python AI service is online and authenticated' : 'Python AI service is reachable; authentication could not be verified')
        : 'AI microservice temporarily unavailable; deterministic backend fallbacks active',
    },
    timestamp: new Date().toISOString(),
  });
});

router.use('/auth', require('./authRoutes'));
router.use('/users', require('./userRoutes'));
router.use('/clusters', require('./clusterRoutes'));
router.use('/artisans', require('./artisanRoutes'));
router.use('/customers', require('./customerRoutes'));
router.use('/suppliers', require('./supplierRoutes'));
router.use('/products', require('./productRoutes'));
router.use('/orders', require('./orderRoutes'));
router.use('/inventory', require('./inventoryRoutes'));
router.use('/procurement', require('./procurementRoutes'));
router.use('/production', require('./productionRoutes'));
router.use('/attendance', require('./attendanceRoutes'));
router.use('/quality', require('./qualityRoutes'));
router.use('/payments', require('./paymentRoutes'));
router.use('/invoices', require('./invoiceRoutes'));
router.use('/collaboration', require('./collaborationRoutes'));
router.use('/waste', require('./wasteRoutes'));
router.use('/simulation', require('./simulationRoutes'));
router.use('/passports', require('./passportRoutes'));
router.use('/agents', require('./agentRoutes'));
router.use('/approvals', require('./approvalRoutes'));
router.use('/notifications', require('./notificationRoutes'));
router.use('/analytics', require('./analyticsRoutes'));
router.use('/sync', require('./syncRoutes'));
router.use('/reports', require('./reportRoutes'));

// GramaForge AI 2.0 Innovation Endpoints
router.use('/disruptions', require('./disruptionRoutes'));
router.use('/recovery', require('./recoveryRoutes'));
router.use('/network', require('./networkRoutes'));
router.use('/livelihood', require('./livelihoodRoutes'));
router.use('/skills', require('./skillRoutes'));
router.use('/circular-marketplace', require('./circularMarketplaceRoutes'));
router.use('/risks', require('./riskRoutes'));
router.use('/quotations', require('./quotationRoutes'));
router.use('/ai-decisions', require('./aiDecisionRoutes'));
router.use('/digital-twin', require('./digitalTwinCrisisRoutes'));
router.use('/impact', require('./impactRoutes'));
router.use('/assistant', require('./assistantRoutes'));

module.exports = router;
