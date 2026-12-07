const { Product, RawMaterial, ProductionTask, Cluster, Artisan, QualityReport } = require('../models');

/**
 * Computes full Bill of Materials requirements, inventory availability,
 * cluster production capacity, supplier lead times, and deterministic profitability
 * before an order is accepted.
 */
async function evaluateOrderFeasibility({ productId, quantity, deliveryDeadline, clusterId }) {
  const qty = Math.max(1, Number(quantity));
  const product = await Product.findById(productId).lean();
  if (!product) throw new Error('Product not found');

  const targetClusterId = clusterId || product.clusterId;
  const [cluster, materials, activeTasks, artisans, allClusters, recentQc] = await Promise.all([
    Cluster.findById(targetClusterId).lean(),
    RawMaterial.find({ clusterId: targetClusterId }).lean(),
    ProductionTask.find({ clusterId: targetClusterId, status: { $in: ['queued', 'assigned', 'in_progress', 'rework'] } }).lean(),
    Artisan.find({ clusterId: targetClusterId, availabilityStatus: { $ne: 'inactive' } }).lean(),
    Cluster.find({ approvalStatus: 'approved' }).lean(),
    QualityReport.find({ clusterId: targetClusterId }).sort({ createdAt: -1 }).limit(30).lean(),
  ]);

  const now = Date.now();
  const requestedDays = Math.max(1, Math.ceil((new Date(deliveryDeadline) - now) / 86400000));

  // 1. Expand Bill of Materials
  const bomItems = (product.billOfMaterials || []).length
    ? product.billOfMaterials
    : [{ materialName: 'Standard Cotton Fabric', quantityPerUnit: 2.5, unit: 'meters', wastagePercent: 4, conversionFactor: 1 }];

  const bomAnalysis = [];
  let maxProcurementLeadDays = 0;
  let totalMaterialCostInr = 0;

  for (const item of bomItems) {
    const wastageMult = 1 + (item.wastagePercent ?? 4) / 100;
    const conv = item.conversionFactor || 1;
    const requiredQty = Math.round(((qty * item.quantityPerUnit * wastageMult) / conv) * 100) / 100;

    const matchedMat =
      materials.find((m) => item.rawMaterialId && String(m._id) === String(item.rawMaterialId)) ||
      materials.find((m) => m.name.toLowerCase().includes(item.materialName.toLowerCase().split(' ')[0]));

    const availableQty = matchedMat ? Math.max(0, matchedMat.stockQuantity - matchedMat.reservedQuantity) : 0;
    const shortageQty = Math.max(0, Math.round((requiredQty - availableQty) * 100) / 100);
    const leadDays = matchedMat?.leadTimeDays || 3;
    if (shortageQty > 0) maxProcurementLeadDays = Math.max(maxProcurementLeadDays, leadDays);

    const unitCost = matchedMat?.unitPrice || 120;
    totalMaterialCostInr += Math.round(requiredQty * unitCost);

    bomAnalysis.push({
      rawMaterialId: matchedMat?._id || null,
      materialName: matchedMat?.name || item.materialName,
      unit: item.unit || matchedMat?.unit || 'units',
      perUnitWithWastage: Math.round(item.quantityPerUnit * wastageMult * 100) / 100,
      requiredQuantity: requiredQty,
      availableQuantity: availableQty,
      shortageQuantity: shortageQty,
      supplierLeadTimeDays: leadDays,
      estimatedCostInr: Math.round(requiredQty * unitCost),
    });
  }

  const hasMaterialShortage = bomAnalysis.some((b) => b.shortageQuantity > 0);

  // 2. Stages & Capacity Calculation
  const stages = (product.manufacturingStages || []).length
    ? product.manufacturingStages
    : [
        { stageName: 'Cutting', sequenceOrder: 1, durationMinutes: 10, requiredSkill: 'Tailoring' },
        { stageName: 'Stitching', sequenceOrder: 2, durationMinutes: 25, requiredSkill: 'Handloom Weaving' },
        { stageName: 'Finishing', sequenceOrder: 3, durationMinutes: 5, requiredSkill: 'Hand Finishing' },
      ];

  const totalMinutesPerUnit = stages.reduce((s, st) => s + (st.durationMinutes || 10), 0);
  const requiredArtisanHours = Math.round(((qty * totalMinutesPerUnit) / 60) * 10) / 10;
  const dailyArtisanHours = artisans.reduce((s, a) => s + (a.preferredWorkingHours || 8), 0) || 80;
  const committedUnits = activeTasks.reduce((s, t) => s + Math.max(0, t.targetQuantity - t.completedQuantity), 0);
  const dailyCap = cluster?.dailyCapacityUnits || 100;
  const committedDays = committedUnits / Math.max(1, dailyCap);
  const orderProductionDays = Math.ceil(qty / Math.max(1, dailyCap * 0.85));
  const singleClusterNeededDays = Math.ceil(committedDays * 0.4 + orderProductionDays + (hasMaterialShortage ? maxProcurementLeadDays : 0));

  const partnerSpare = allClusters
    .filter((c) => String(c._id) !== String(targetClusterId))
    .reduce((s, c) => s + Math.round(c.dailyCapacityUnits * Math.max(1, requestedDays - 1) * 0.7), 0);

  const avgRejectionRate =
    recentQc.length > 0
      ? Math.round((recentQc.filter((q) => q.aiStatus !== 'Pass').length / recentQc.length) * 1000) / 10
      : 3.0;

  // 3. Deterministic Financials
  const laborWagesInr = Math.round(qty * (product.laborRatePerUnit || 150));
  const transportInr = qty > dailyCap * requestedDays ? 7500 : 2800;
  const overheadInr = Math.round((totalMaterialCostInr + laborWagesInr) * 0.06);
  const totalCostInr = totalMaterialCostInr + laborWagesInr + transportInr + overheadInr;
  const expectedRevenueInr = Math.round(qty * product.unitPrice);
  const expectedProfitInr = expectedRevenueInr - totalCostInr;
  const profitMarginPercent = expectedRevenueInr > 0 ? Math.round((expectedProfitInr / expectedRevenueInr) * 1000) / 10 : 0;

  // 4. Feasibility Classification & Actionable Explanation
  const needsCollaboration = singleClusterNeededDays > requestedDays && partnerSpare >= Math.max(0, qty - dailyCap * requestedDays);
  let status = 'Feasible';
  if (singleClusterNeededDays > requestedDays && !needsCollaboration && partnerSpare === 0) {
    status = 'Not currently feasible';
  } else if (needsCollaboration && hasMaterialShortage) {
    status = 'Feasible with cluster collaboration';
  } else if (needsCollaboration) {
    status = 'Feasible with cluster collaboration';
  } else if (hasMaterialShortage && singleClusterNeededDays <= requestedDays + 2) {
    status = 'Feasible with additional procurement';
  } else if (singleClusterNeededDays > requestedDays) {
    status = 'Feasible with revised delivery date';
  }

  const reasons = [];
  bomAnalysis
    .filter((b) => b.shortageQuantity > 0)
    .forEach((b) =>
      reasons.push(
        `${b.materialName}: requires ${b.requiredQuantity} ${b.unit}, available ${b.availableQuantity} ${b.unit} (${b.shortageQuantity} ${b.unit} shortage, ~${b.supplierLeadTimeDays}-day supplier lead time).`
      )
    );
  if (needsCollaboration) {
    reasons.push(
      `Single-cluster production needs ~${singleClusterNeededDays} days vs ${requestedDays}-day deadline; partner clusters provide ${partnerSpare} reserve units.`
    );
  } else if (singleClusterNeededDays > requestedDays) {
    reasons.push(`Estimated completion requires ${singleClusterNeededDays} days vs ${requestedDays}-day requested deadline.`);
  }
  if (reasons.length === 0) {
    reasons.push('Inventory, artisan hours, machine capacity, and deadline constraints are all satisfied.');
  }

  return {
    feasibilityStatus: status,
    productName: product.name,
    quantity: qty,
    requestedDeadlineDays: requestedDays,
    estimatedCompletionDays: needsCollaboration ? Math.min(requestedDays, Math.ceil(singleClusterNeededDays * 0.65)) : singleClusterNeededDays,
    requiredArtisanHours,
    availableDailyArtisanHours: dailyArtisanHours,
    historicalRejectionRatePercent: avgRejectionRate,
    stages,
    bomAnalysis,
    financials: {
      materialCostInr: totalMaterialCostInr,
      agreedArtisanWagesInr: laborWagesInr,
      transportationInr: transportInr,
      overheadInr,
      totalManufacturingCostInr: totalCostInr,
      expectedRevenueInr,
      expectedProfitInr,
      profitMarginPercent,
    },
    explanation: reasons.join(' '),
  };
}

module.exports = { evaluateOrderFeasibility };
