const cron = require('node-cron');
const { Order, RawMaterial } = require('../models');
const { createNotification } = require('../services/auditService');

let scheduledTasks = [];

const startScheduledJobs = () => {
  if (process.env.NODE_ENV === 'test') return;

  // Every 15 minutes: check approaching or overdue order deadlines and low-stock items
  const monitorJob = cron.schedule('*/15 * * * *', async () => {
    try {
      const now = new Date();
      const soon = new Date(Date.now() + 48 * 3600000);

      const atRiskOrders = await Order.find({
        status: { $nin: ['Delivered', 'Cancelled', 'Ready for Dispatch'] },
        deliveryDeadline: { $lte: soon },
      })
        .select('orderNumber clusterId deliveryDeadline status')
        .lean();

      for (const ord of atRiskOrders) {
        const isOverdue = new Date(ord.deliveryDeadline) < now;
        await createNotification({
          clusterId: ord.clusterId,
          targetRole: 'cluster_admin',
          type: 'order',
          severity: isOverdue ? 'error' : 'warning',
          title: isOverdue ? `Delayed Order: ${ord.orderNumber}` : `Approaching Deadline: ${ord.orderNumber}`,
          message: `Order ${ord.orderNumber} (${ord.status}) deadline is ${new Date(ord.deliveryDeadline).toLocaleDateString('en-IN')}.`,
          link: '/admin/orders',
        });
      }

      const lowStock = await RawMaterial.find({
        $expr: { $lte: ['$stockQuantity', '$minimumThreshold'] },
      })
        .select('name clusterId stockQuantity unit')
        .lean();

      if (lowStock.length > 0) {
        const byCluster = new Map();
        for (const m of lowStock) {
          const cid = String(m.clusterId);
          byCluster.set(cid, (byCluster.get(cid) || 0) + 1);
        }
        for (const [cid, count] of byCluster.entries()) {
          await createNotification({
            clusterId: cid,
            targetRole: 'cluster_admin',
            type: 'inventory',
            severity: 'warning',
            title: `${count} Raw Material(s) Low on Stock`,
            message: 'Review inventory alerts and raise supplier procurement requests.',
            link: '/admin/inventory',
          });
        }
      }
    } catch (err) {
      console.error('[Cron Monitor Error]', err.message);
    }
  });

  scheduledTasks.push(monitorJob);
};

const stopScheduledJobs = () => {
  scheduledTasks.forEach((t) => t.stop());
  scheduledTasks = [];
};

module.exports = { startScheduledJobs, stopScheduledJobs };
