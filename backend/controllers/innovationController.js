const crypto = require('crypto');
const QRCode = require('qrcode');
const {
  Cluster,
  Order,
  CollaborationRequest,
  CollaborationAllocation,
  WasteMaterial,
  WasteRecommendation,
  DigitalTwinSimulation,
  ProductPassport,
  Product,
  Artisan,
  ApprovalRequest,
  ProductionTask,
  QualityReport,
} = require('../models');
const { ApiError, asyncHandler } = require('../middleware/errorHandler');
const { sendSuccess } = require('../utils/response');
const { callAiService } = require('../services/aiClient');
const { calculateOrderProfitSimulation } = require('../services/financeService');
const { haversineKm } = require('../services/geoService');
const { logAudit, createNotification } = require('../services/auditService');
const env = require('../config/env');

// ---- 1. Inter-Village Collaboration ----
exports.listCollaborations = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.effectiveClusterId) {
    const allocs = await CollaborationAllocation.find({ partnerClusterId: req.effectiveClusterId })
      .select('collaborationRequestId')
      .lean();
    const partnerReqIds = allocs.map((a) => a.collaborationRequestId);
    filter.$or = [{ leadClusterId: req.effectiveClusterId }, { _id: { $in: partnerReqIds } }];
  }

  const requests = await CollaborationRequest.find(filter)
    .populate('leadClusterId', 'name village district code location')
    .populate('orderId', 'orderNumber productName quantity status deliveryDeadline')
    .sort({ createdAt: -1 })
    .lean();

  const allocations = await CollaborationAllocation.find({
    collaborationRequestId: { $in: requests.map((r) => r._id) },
  })
    .populate('partnerClusterId', 'name village district code location qualityRating')
    .lean();

  const enriched = requests.map((r) => ({
    ...r,
    allocations: allocations.filter((a) => String(a.collaborationRequestId) === String(r._id)),
  }));

  return sendSuccess(res, enriched);
});

exports.recommendCollaboration = asyncHandler(async (req, res) => {
  const { orderId } = req.body;
  const order = await Order.findById(orderId).populate('productId').lean();
  if (!order) throw new ApiError(404, 'Order not found');

  const leadCluster = await Cluster.findById(order.clusterId).lean();
  const allClusters = await Cluster.find({ approvalStatus: 'approved' }).lean();

  const candidatePayload = {
    order_id: String(order._id),
    product_name: order.productName,
    total_quantity: order.quantity,
    required_skills: order.productId?.requiredSkills || ['Handloom Weaving'],
    lead_cluster: {
      cluster_id: String(leadCluster._id),
      name: leadCluster.name,
      village: leadCluster.village,
      lat: leadCluster.location.lat,
      lng: leadCluster.location.lng,
      available_capacity: Math.min(order.quantity, leadCluster.dailyCapacityUnits * 6),
      cost_per_unit: leadCluster.avgManufacturingCostPerUnit,
      quality_rating: leadCluster.qualityRating,
    },
    partner_clusters: allClusters
      .filter((c) => String(c._id) !== String(leadCluster._id))
      .map((c) => ({
        cluster_id: String(c._id),
        name: c.name,
        village: c.village,
        lat: c.location.lat,
        lng: c.location.lng,
        available_capacity: Math.max(50, Math.round(c.dailyCapacityUnits * 5)),
        cost_per_unit: c.avgManufacturingCostPerUnit,
        quality_rating: c.qualityRating,
        specialties: c.specialties,
      })),
  };

  const aiMatch = await callAiService('/ai/match-clusters', candidatePayload, async (p) => {
    const leadQty = Math.min(p.total_quantity, p.lead_cluster.available_capacity);
    let remaining = Math.max(0, p.total_quantity - leadQty);
    const ranked = p.partner_clusters
      .map((pc) => {
        const dist = haversineKm(p.lead_cluster.lat, p.lead_cluster.lng, pc.lat, pc.lng);
        const score = Math.round((pc.quality_rating * 15 - dist * 0.08 - pc.cost_per_unit * 0.05) * 10) / 10;
        return { ...pc, distance_km: dist, match_score: Math.max(50, Math.min(99, score + 40)) };
      })
      .sort((a, b) => b.match_score - a.match_score);

    const allocations = [];
    for (const pc of ranked) {
      if (remaining <= 0) break;
      const allocQty = Math.min(remaining, pc.available_capacity);
      remaining -= allocQty;
      allocations.push({
        cluster_id: pc.cluster_id,
        cluster_name: pc.name,
        village: pc.village,
        allocated_quantity: allocQty,
        distance_km: pc.distance_km,
        cost_per_unit: pc.cost_per_unit,
        match_score: pc.match_score,
        explanation: `Allocated ${allocQty} units (${pc.distance_km} km away, quality ${pc.quality_rating}/5, ₹${pc.cost_per_unit}/unit).`,
      });
    }

    return {
      solver: 'haversine_greedy_fallback',
      lead_cluster_allocation: leadQty,
      overflow_quantity: Math.max(0, p.total_quantity - leadQty),
      unallocated_quantity: remaining,
      allocations,
      summary_explanation: `Lead cluster handles ${leadQty} units; distributed ${p.total_quantity - leadQty - remaining} overflow units across ${allocations.length} nearby clusters.`,
    };
  });

  // Persist CollaborationRequest + CollaborationAllocation records (privacy-safe: no customer PII shared)
  const overflowQty = aiMatch.overflow_quantity || Math.max(0, order.quantity - (aiMatch.lead_cluster_allocation || 0));
  if (overflowQty <= 0) {
    return sendSuccess(res, { needsCollaboration: false, aiMatch }, 'Lead cluster can fulfill entire order capacity');
  }

  const collabReq = await CollaborationRequest.create({
    requestNumber: `COL-${Date.now().toString().slice(-6)}`,
    leadClusterId: leadCluster._id,
    orderId: order._id,
    productName: order.productName,
    totalOrderQuantity: order.quantity,
    leadClusterCapacity: aiMatch.lead_cluster_allocation,
    overflowQuantity: overflowQty,
    deliveryDeadline: order.deliveryDeadline,
    status: 'pending_approval',
    aiExplanation: aiMatch.summary_explanation,
    optimizationSolver: aiMatch.solver || 'ortools_haversine',
  });

  const savedAllocations = await Promise.all(
    (aiMatch.allocations || []).map((a) =>
      CollaborationAllocation.create({
        collaborationRequestId: collabReq._id,
        orderId: order._id,
        leadClusterId: leadCluster._id,
        partnerClusterId: a.cluster_id,
        allocatedQuantity: a.allocated_quantity,
        distanceKm: a.distance_km,
        estimatedCostPerUnit: a.cost_per_unit,
        totalPayoutAmount: Math.round(a.allocated_quantity * a.cost_per_unit),
        matchScore: a.match_score,
        explanation: a.explanation,
        status: 'proposed',
      })
    )
  );

  await ApprovalRequest.create({
    clusterId: leadCluster._id,
    requestType: 'collaboration',
    referenceId: collabReq._id,
    referenceModel: 'CollaborationRequest',
    title: `Inter-Village Collaboration ${collabReq.requestNumber} (${order.quantity} units)`,
    description: aiMatch.summary_explanation,
    requestedByAgent: 'collaboration_agent',
    payload: { collaborationRequestId: collabReq._id },
  });

  return sendSuccess(res, { collaborationRequest: collabReq, allocations: savedAllocations, aiMatch }, 'Collaboration plan generated', 201);
});

exports.approveCollaboration = asyncHandler(async (req, res) => {
  const { decision = 'approved' } = req.body;
  const collab = await CollaborationRequest.findById(req.params.id);
  if (!collab) throw new ApiError(404, 'Collaboration request not found');

  collab.status = decision === 'rejected' ? 'rejected' : 'approved';
  collab.approvedBy = req.user._id;
  collab.approvedAt = new Date();
  await collab.save();

  if (collab.status === 'approved') {
    await CollaborationAllocation.updateMany(
      { collaborationRequestId: collab._id },
      { $set: { status: 'accepted' } }
    );
    await Order.findByIdAndUpdate(collab.orderId, { isCollaborative: true });

    const allocs = await CollaborationAllocation.find({ collaborationRequestId: collab._id }).lean();
    for (const alloc of allocs) {
      await createNotification({
        clusterId: alloc.partnerClusterId,
        targetRole: 'cluster_admin',
        type: 'collaboration',
        severity: 'success',
        title: `Shared Manufacturing Allocation: ${alloc.allocatedQuantity} units`,
        message: `Approved inter-village allocation for ${collab.productName} (Est. payout ₹${alloc.totalPayoutAmount.toLocaleString('en-IN')}).`,
        link: '/admin/collaboration',
      });
    }
  }

  await logAudit({ req, action: 'COLLABORATION_DECISION', resourceType: 'CollaborationRequest', resourceId: collab._id });
  return sendSuccess(res, collab, `Collaboration ${collab.status}`);
});

// ---- 2. Waste-to-Wealth ----
exports.listWaste = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.effectiveClusterId) filter.clusterId = req.effectiveClusterId;

  const [materials, recommendations] = await Promise.all([
    WasteMaterial.find(filter).sort({ createdAt: -1 }).lean(),
    WasteRecommendation.find(filter).populate('wasteMaterialId', 'name materialType reusableKg').sort({ createdAt: -1 }).lean(),
  ]);

  const verifiedSavings = materials.reduce((s, m) => s + (m.verifiedSavingsInr || 0), 0);
  const estimatedSavings = recommendations
    .filter((r) => r.savingsClassification === 'estimated')
    .reduce((s, r) => s + (r.potentialProfit || 0), 0);

  return sendSuccess(res, {
    materials,
    recommendations,
    summary: {
      totalAvailableWasteKg: materials
        .filter((m) => m.status === 'available')
        .reduce((s, m) => s + Math.max(0, (m.reusableKg || 0) - (m.utilizedKg || 0)), 0),
      totalUtilizedKg: materials.reduce((s, m) => s + (m.utilizedKg || 0), 0),
      verifiedSavingsInr: verifiedSavings,
      estimatedPotentialIncomeInr: estimatedSavings,
    },
  });
});

exports.recordWasteAndRecommend = asyncHandler(async (req, res) => {
  const clusterId = req.effectiveClusterId;
  if (!clusterId) throw new ApiError(400, 'Select a cluster before recording waste');
  if (!/^[a-f0-9]{24}$/i.test(String(clusterId))) throw new ApiError(400, 'Invalid cluster identifier');

  const { materialType, name, qualityGrade = 'A', sourceOrderId } = req.body;
  if (!WasteMaterial.schema.path('materialType').enumValues.includes(materialType)) {
    throw new ApiError(400, 'Select a supported waste material type');
  }
  if (name !== undefined && (typeof name !== 'string' || name.trim().length > 200)) {
    throw new ApiError(400, 'Description must contain at most 200 characters');
  }
  if (!WasteMaterial.schema.path('qualityGrade').enumValues.includes(qualityGrade)) {
    throw new ApiError(400, 'Quality grade must be A, B, or C');
  }
  const readWeight = (value) => {
    if (typeof value === 'number' || (typeof value === 'string' && value.trim())) return Number(value);
    return NaN;
  };
  const quantityKg = readWeight(req.body.quantityKg);
  const reusableKg = req.body.reusableKg === undefined ? quantityKg * 0.85 : readWeight(req.body.reusableKg);
  if (!Number.isFinite(quantityKg) || quantityKg <= 0) {
    throw new ApiError(400, 'Total waste weight must be greater than zero');
  }
  if (!Number.isFinite(reusableKg) || reusableKg < 0 || reusableKg > quantityKg) {
    throw new ApiError(400, 'Reusable weight must be between zero and the total waste weight');
  }

  if (!(await Cluster.exists({ _id: clusterId }))) throw new ApiError(404, 'Waste cluster was not found');
  if (sourceOrderId != null) {
    if (typeof sourceOrderId !== 'string' || !/^[a-f0-9]{24}$/i.test(sourceOrderId)) {
      throw new ApiError(400, 'Invalid source order identifier');
    }
    if (!(await Order.exists({ _id: sourceOrderId, clusterId }))) {
      throw new ApiError(404, 'Source order was not found in the selected cluster');
    }
  }

  const waste = await WasteMaterial.create({
    clusterId,
    wasteCode: 'WST-' + crypto.randomUUID(),
    materialType,
    name: name?.trim() || materialType.replace(/_/g, ' '),
    quantityKg,
    reusableKg,
    qualityGrade,
    sourceOrderId,
  });

  let recommendations = [];
  let recommendationSource = null;
  let recommendationStatus = 'none';
  let message = 'Waste recorded. No products could be made with the reusable material.';
  if (reusableKg > 0) {
    try {
      const artisans = await Artisan.find({ clusterId }).select('skills').lean();
      const clusterSkills = [...new Set(artisans.flatMap((a) => a.skills || []).filter((skill) => typeof skill === 'string'))];
      const result = await callAiService('/ai/recommend-waste-products', {
        material_type: materialType,
        reusable_kg: reusableKg,
        cluster_skills: clusterSkills,
      });

      if (!Array.isArray(result.recommendations)) throw new Error('Invalid waste recommendation response');
      const pending = result.recommendations.map((r) => new WasteRecommendation({
        clusterId,
        wasteMaterialId: waste._id,
        recommendedProduct: r.recommended_product,
        requiredMaterialType: materialType,
        requiredSkills: r.required_skills || [],
        producibleQuantity: r.producible_quantity,
        estimatedManufacturingCost: r.estimated_manufacturing_cost,
        estimatedSellingPrice: r.estimated_selling_price,
        potentialProfit: r.potential_profit,
        wasteReductionKg: r.waste_reduction_kg,
        savingsClassification: 'estimated',
        rationale: r.rationale,
      }));
      await Promise.all(pending.map((recommendation) => recommendation.validate()));
      if (pending.length) {
        recommendations = await WasteRecommendation.insertMany(pending);
        recommendationSource = result.serviceSource;
        recommendationStatus = 'generated';
        message = 'Waste recorded and upcycling recommendations generated.';
      }
    } catch {
      recommendationStatus = 'unavailable';
      message = 'Waste recorded. Upcycling recommendations could not be completed.';
    }
  }

  return sendSuccess(res, { waste, recommendations, recommendationStatus, recommendationSource }, message, 201);
});

// ---- 3. Profit & Quotation Simulator ----
exports.simulateProfit = asyncHandler(async (req, res) => {
  const result = calculateOrderProfitSimulation(req.body);
  return sendSuccess(res, result);
});

// ---- 4. Digital Twin (SimPy) ----
exports.listSimulations = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.effectiveClusterId) filter.clusterId = req.effectiveClusterId;
  const sims = await DigitalTwinSimulation.find(filter).sort({ createdAt: -1 }).limit(30).lean();
  return sendSuccess(res, sims);
});

exports.runDigitalTwin = asyncHandler(async (req, res) => {
  const clusterId = req.effectiveClusterId;
  if (!clusterId) throw new ApiError(400, 'Select a cluster before running a simulation');
  if (!/^[a-f0-9]{24}$/i.test(String(clusterId))) throw new ApiError(400, 'Invalid cluster identifier');
  if (!(await Cluster.exists({ _id: clusterId }))) throw new ApiError(404, 'Simulation cluster was not found');

  const parameters = {
    artisanCount: [10, 1, 10000, true],
    demandUnits: [500, 1, 1000000, true],
    availableMaterialUnits: [600, 0, 1000000, true],
    dailyCapacityPerArtisan: [10, 1, 10000, true],
    machineAvailabilityPercent: [95, 10, 100],
    artisanAbsenceRatePercent: [5, 0, 80],
    delayProbabilityPercent: [5, 0, 80],
    materialShortageUnits: [0, 0, 1000000, true],
    defectRatePercent: [3, 0, 50],
    deliveryDeadlineDays: [10, 1, 366, true],
  };
  const params = Object.fromEntries(Object.entries(parameters).map(([field, [defaultValue, min, max, integer]]) => {
    const raw = req.body[field];
    const value = raw === undefined ? defaultValue : Number(raw);
    if ((raw !== undefined && typeof raw !== 'number' && !(typeof raw === 'string' && raw.trim()))
      || !Number.isFinite(value) || value < min || value > max || (integer && !Number.isInteger(value))) {
      throw new ApiError(400, `${field} must be ${integer ? 'a whole number' : 'a number'} between ${min} and ${max}`);
    }
    return [field, value];
  }));

  const aiTwin = await callAiService(
    '/ai/simulate-production',
    {
      artisan_count: params.artisanCount,
      demand_units: params.demandUnits,
      available_material_units: params.availableMaterialUnits,
      daily_capacity_per_artisan: params.dailyCapacityPerArtisan,
      machine_availability_percent: params.machineAvailabilityPercent,
      artisan_absence_rate_percent: params.artisanAbsenceRatePercent,
      delay_probability_percent: params.delayProbabilityPercent,
      material_shortage_units: params.materialShortageUnits,
      defect_rate_percent: params.defectRatePercent,
      delivery_deadline_days: params.deliveryDeadlineDays,
    },
    async () => {
      const effectiveArtisans = Math.max(1, params.artisanCount * (1 - params.artisanAbsenceRatePercent / 100));
      const dailyOut = effectiveArtisans * params.dailyCapacityPerArtisan * (params.machineAvailabilityPercent / 100);
      const effectiveYield = Math.max(0.5, 1 - params.defectRatePercent / 100);
      const netDaily = Math.max(1, dailyOut * effectiveYield);
      const usableMaterial = Math.max(0, params.availableMaterialUnits - params.materialShortageUnits);
      const producible = Math.min(params.demandUnits, usableMaterial);
      const estimatedDays = Math.ceil(producible / netDaily);
      const baselineDaily = Math.max(1, params.artisanCount * params.dailyCapacityPerArtisan);
      const baselineDays = Math.ceil(params.demandUnits / baselineDaily);

      const series = [];
      for (let d = 1; d <= Math.min(366, Math.max(estimatedDays, params.deliveryDeadlineDays)); d += 1) {
        series.push({
          day: d,
          baselineCumulative: Math.min(params.demandUnits, Math.round(d * baselineDaily)),
          simulatedCumulative: Math.min(producible, Math.round(d * netDaily)),
        });
      }

      const bottlenecks = [];
      if (usableMaterial < params.demandUnits) bottlenecks.push('Raw material availability caps maximum output.');
      if (estimatedDays > params.deliveryDeadlineDays) bottlenecks.push('Effective daily capacity misses delivery deadline.');
      if (params.defectRatePercent > 5) bottlenecks.push('Elevated defect rate increases rework overhead.');

      return {
        engine_mode: 'deterministic_des_fallback',
        baseline_plan: {
          estimated_days: baselineDays,
          expected_output: params.demandUnits,
          deadline_risk: baselineDays > params.deliveryDeadlineDays ? 'High' : 'Low',
          estimated_profit: Math.round(params.demandUnits * 140),
        },
        simulated_result: {
          estimated_days: estimatedDays,
          expected_output: producible,
          bottlenecks,
          material_requirements: params.demandUnits,
          estimated_expenses: Math.round(producible * 290),
          deadline_risk: producible < params.demandUnits || estimatedDays > params.deliveryDeadlineDays ? 'High' : 'Low',
          expected_profit: Math.round(producible * 135),
          recommended_actions:
            bottlenecks.length > 0
              ? ['Activate inter-cluster collaboration or add overtime shifts.', 'Expedite raw material procurement.']
              : ['Current simulated parameters meet deadline with healthy margin.'],
          daily_progress_series: series,
        },
      };
    }
  );

  const simDoc = await DigitalTwinSimulation.create({
    clusterId,
    simulationName: req.body.simulationName || `Scenario ${new Date().toLocaleDateString('en-IN')}`,
    createdBy: req.user._id,
    parameters: params,
    baselinePlan: {
      estimatedDays: aiTwin.baseline_plan?.estimated_days,
      expectedOutput: aiTwin.baseline_plan?.expected_output,
      deadlineRisk: aiTwin.baseline_plan?.deadline_risk,
      estimatedProfit: aiTwin.baseline_plan?.estimated_profit,
    },
    simulatedResult: {
      estimatedCompletionDate: new Date(Date.now() + (aiTwin.simulated_result?.estimated_days ?? 7) * 86400000),
      estimatedDays: aiTwin.simulated_result?.estimated_days,
      expectedOutput: aiTwin.simulated_result?.expected_output,
      bottlenecks: aiTwin.simulated_result?.bottlenecks || [],
      materialRequirements: aiTwin.simulated_result?.material_requirements,
      estimatedExpenses: aiTwin.simulated_result?.estimated_expenses,
      deadlineRisk: aiTwin.simulated_result?.deadline_risk || 'Low',
      expectedProfit: aiTwin.simulated_result?.expected_profit,
      recommendedActions: aiTwin.simulated_result?.recommended_actions || [],
      dailyProgressSeries: (aiTwin.simulated_result?.daily_progress_series || []).map((p) => ({
        day: p.day,
        baselineCumulative: p.baseline_cumulative ?? p.baselineCumulative,
        simulatedCumulative: p.simulated_cumulative ?? p.simulatedCumulative,
      })),
    },
    engineMode: aiTwin.engine_mode || 'simpy_des',
  });

  return sendSuccess(res, simDoc, 'Digital Twin simulation completed', 201);
});

// ---- 5. Digital Product Passport & QR ----
exports.listPassports = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.effectiveClusterId) filter.clusterId = req.effectiveClusterId;
  const passports = await ProductPassport.find(filter).sort({ createdAt: -1 }).lean();
  return sendSuccess(res, passports);
});

exports.generatePassport = asyncHandler(async (req, res) => {
  const { orderId, batchNumber, quantityInBatch = 1 } = req.body;
  const order = await Order.findById(orderId).populate('clusterId').populate('productId').lean();
  if (!order) throw new ApiError(404, 'Order not found');

  const consentedArtisans = await Artisan.find({
    clusterId: order.clusterId._id,
    consentDisplayNameOnPassport: true,
  })
    .select('fullName')
    .lean();

  const passportId = `GF-PASS-${Date.now().toString().slice(-7)}`;
  const verificationUrl = `${env.corsOrigin}/verify/${passportId}`;
  const qrCodeDataUrl = await QRCode.toDataURL(verificationUrl);
  const authenticityHash = crypto
    .createHash('sha256')
    .update(`${passportId}|${order.orderNumber}|${order.clusterId.code}`)
    .digest('hex')
    .slice(0, 24)
    .toUpperCase();

  const product = order.productId || (await Product.findById(order.productId).lean());

  const [orderTasks, orderQuality] = await Promise.all([
    ProductionTask.find({ orderId: order._id }).sort({ stageSequence: 1 }).lean(),
    QualityReport.find({ orderId: order._id }).sort({ createdAt: -1 }).lean(),
  ]);

  const stages =
    orderTasks.length > 0
      ? orderTasks.map((t) => ({
          stage: t.manufacturingStage || t.title,
          completedAt: t.completedAt || t.updatedAt || order.updatedAt,
          status: t.status === 'completed' ? 'Verified' : t.status,
        }))
      : [
          {
            stage: 'Order & Material Verification',
            completedAt: order.createdAt,
            status: 'Verified',
          },
          {
            stage: 'Quality Inspection',
            completedAt: orderQuality[0]?.createdAt || order.updatedAt,
            status: orderQuality[0]?.decision === 'rejected' ? 'Pending' : 'Passed',
          },
        ];

  const passport = await ProductPassport.create({
    passportId,
    clusterId: order.clusterId._id,
    orderId: order._id,
    productId: product._id,
    productName: order.productName,
    batchNumber: batchNumber || `BATCH-${order.orderNumber}`,
    quantityInBatch: Number(quantityInBatch),
    manufacturingVillage: `${order.clusterId.village}, ${order.clusterId.district}`,
    manufacturingDate: new Date(),
    materialsUsed: (product.billOfMaterials || []).map((b) => b.materialName),
    productionStages: stages,
    qualityInspectionStatus: orderQuality[0]?.decision === 'approved' ? 'Passed' : 'Conditional Pass',
    authenticityHash,
    sustainabilityInfo: {
      certificationVerified: Boolean(product.certificationVerified),
      certificationBody: product.certificationBody || '',
      recycledContentPercent: Number(product.recycledContentPercent || 0),
      carbonFootprintNote: 'Crafted in regional rural cooperative cluster',
    },
    consentedArtisanNames: consentedArtisans.map((a) => a.fullName),
    qrCodeDataUrl,
    verificationUrl,
  });

  return sendSuccess(res, passport, 'Digital Product Passport generated', 201);
});

exports.verifyPassportPublic = asyncHandler(async (req, res) => {
  const passport = await ProductPassport.findOneAndUpdate(
    { passportId: req.params.passportId },
    { $inc: { scanCount: 1 } },
    { new: true }
  ).lean();

  if (!passport) throw new ApiError(404, 'Product passport not found');

  // Return strictly public verification fields; never expose confidential ERP records
  return sendSuccess(res, {
    passportId: passport.passportId,
    productName: passport.productName,
    batchNumber: passport.batchNumber,
    quantityInBatch: passport.quantityInBatch,
    manufacturingVillage: passport.manufacturingVillage,
    manufacturingDate: passport.manufacturingDate,
    materialsUsed: passport.materialsUsed,
    productionStages: passport.productionStages,
    qualityInspectionStatus: passport.qualityInspectionStatus,
    authenticityHash: passport.authenticityHash,
    sustainabilityInfo: passport.sustainabilityInfo,
    consentedArtisanNames: passport.consentedArtisanNames,
    qrCodeDataUrl: passport.qrCodeDataUrl,
    scanCount: passport.scanCount,
  });
});
