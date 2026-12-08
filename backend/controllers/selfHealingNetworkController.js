const { randomUUID } = require('node:crypto');
const {
  Cluster,
  Order,
  ProductionTask,
  Artisan,
  DisruptionEvent,
  RecoveryPlan,
  RecoveryExecution,
  ClusterCapacitySnapshot,
  AiDecisionLedger,
  SimulationScenario,
  CollaborationRequest,
  CollaborationAllocation,
} = require('../models');
const { ApiError, asyncHandler } = require('../middleware/errorHandler');
const { sendSuccess } = require('../utils/response');
const { callAiService } = require('../services/aiClient');
const { haversineKm } = require('../services/geoService');
const { logAudit, createNotification } = require('../services/auditService');
const { emitClusterEvent, emitEvent } = require('../services/socketService');

const getClusterSpareSnapshot = async (cluster) => {
  const [tasks, artisans] = await Promise.all([
    ProductionTask.find({ clusterId: cluster._id, status: { $in: ['assigned', 'in_progress', 'rework'] } }).lean(),
    Artisan.find({ clusterId: cluster._id, availabilityStatus: { $ne: 'inactive' } }).lean(),
  ]);
  const committedUnits = tasks.reduce((s, t) => s + Math.max(0, t.targetQuantity - t.completedQuantity), 0);
  const windowCapacity = cluster.dailyCapacityUnits * 5;
  const spareCapacity = Math.max(0, windowCapacity - committedUnits);
  const activeArtisans = artisans.filter((a) => a.availabilityStatus !== 'on_leave').length;
  const operationalMachines = (cluster.availableMachines || []).reduce((s, m) => s + (m.operationalCount || 0), 0) || 12;

  return {
    clusterId: cluster._id,
    name: cluster.name,
    code: cluster.code,
    village: cluster.village,
    district: cluster.district,
    lat: cluster.location?.lat || 11.17,
    lng: cluster.location?.lng || 77.6,
    specialties: cluster.specialties || [],
    dailyCapacityUnits: cluster.dailyCapacityUnits,
    windowCapacityUnits: windowCapacity,
    committedLoadUnits: committedUnits,
    availableSpareUnits: spareCapacity,
    activeArtisans,
    operationalMachines,
    reliabilityScore: cluster.reliabilityScore || 94,
    costPerUnit: cluster.avgManufacturingCostPerUnit || 175,
    qualityRating: cluster.qualityRating || 4.7,
  };
};

// ---- 1. Disruptions & Self-Healing Manufacturing Engine ----
exports.listDisruptions = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.effectiveClusterId) filter.clusterId = req.effectiveClusterId;
  if (req.query.status) filter.status = req.query.status;

  const events = await DisruptionEvent.find(filter)
    .populate('clusterId', 'name village code dailyCapacityUnits')
    .populate('affectedOrderIds', 'orderNumber productName quantity deliveryDeadline status')
    .sort({ createdAt: -1 })
    .lean();

  const plans = await RecoveryPlan.find({
    disruptionEventId: { $in: events.map((e) => e._id) },
  })
    .sort({ rank: 1 })
    .lean();

  const enriched = events.map((ev) => ({
    ...ev,
    recoveryPlans: plans.filter((p) => String(p.disruptionEventId) === String(ev._id)),
  }));

  return sendSuccess(res, enriched);
});

exports.reportDisruption = asyncHandler(async (req, res) => {
  const clusterId = req.effectiveClusterId || req.body.clusterId;
  if (!clusterId) throw new ApiError(400, 'clusterId is required');

  const cluster = await Cluster.findById(clusterId).lean();
  if (!cluster) throw new ApiError(404, 'Cluster not found');

  const {
    disruptionType = 'machine_breakdown',
    severity = 'high',
    title,
    description = '',
    lostCapacityUnits = 200,
    durationDays = 3,
  } = req.body;

  const affectedOrders = await Order.find({
    clusterId,
    status: { $in: ['Confirmed', 'Material Procurement', 'In Production'] },
  })
    .limit(5)
    .lean();

  const affectedTasks = await ProductionTask.find({
    clusterId,
    status: { $in: ['assigned', 'in_progress'] },
  })
    .limit(8)
    .lean();

  const lostUnits = Math.max(10, Number(lostCapacityUnits));
  const estFinancialImpactInr = Math.round(lostUnits * 185);
  const estDelayDays = Math.max(1, Math.ceil(lostUnits / Math.max(20, cluster.dailyCapacityUnits)));

  const event = await DisruptionEvent.create({
    eventCode: `DSP-${Date.now().toString().slice(-6)}`,
    clusterId,
    disruptionType,
    severity,
    title: title || `${disruptionType.replace(/_/g, ' ')} at ${cluster.village}`,
    description,
    lostCapacityUnits: lostUnits,
    durationDays: Number(durationDays),
    affectedOrderIds: affectedOrders.map((o) => o._id),
    affectedTaskIds: affectedTasks.map((t) => t._id),
    estimatedFinancialImpactInr: estFinancialImpactInr,
    estimatedDelayDays: estDelayDays,
    source: 'manual_report',
    status: 'detected',
    reportedBy: req.user._id !== '000000000000000000000000' ? req.user._id : null,
  });

  await ClusterCapacitySnapshot.create({
    clusterId,
    dailyCapacityUnits: Math.max(10, cluster.dailyCapacityUnits - Math.round(lostUnits / Math.max(1, durationDays))),
    committedLoadUnits: affectedOrders.reduce((s, o) => s + o.quantity, 0),
    availableSpareUnits: 0,
    status: 'disrupted',
  });

  await createNotification({
    clusterId,
    targetRole: 'cluster_admin',
    type: 'production',
    severity: 'error',
    title: `Disruption Detected: ${event.eventCode}`,
    message: `${event.title} (-${lostUnits} units capacity, ~₹${estFinancialImpactInr.toLocaleString('en-IN')} at risk).`,
    link: '/admin/self-healing',
  });

  emitClusterEvent(clusterId, 'disruption:reported', event);
  await logAudit({ req, action: 'DISRUPTION_REPORTED', resourceType: 'DisruptionEvent', resourceId: event._id, clusterId });

  return sendSuccess(res, event, 'Disruption recorded and impact calculated', 201);
});

exports.generateRecoveryPlans = asyncHandler(async (req, res) => {
  const { disruptionEventId, priority = 'balanced' } = req.body;
  const event = await DisruptionEvent.findById(disruptionEventId);
  if (!event) throw new ApiError(404, 'Disruption event not found');

  if (req.user.role === 'cluster_admin' && String(event.clusterId) !== String(req.user.clusterId)) {
    throw new ApiError(403, 'Cross-cluster recovery generation forbidden');
  }

  const allClusters = await Cluster.find({ approvalStatus: 'approved' }).lean();
  const snapshots = await Promise.all(allClusters.map(getClusterSpareSnapshot));
  const leadSnap = snapshots.find((s) => String(s.clusterId) === String(event.clusterId));
  const partnerSnaps = snapshots.filter((s) => String(s.clusterId) !== String(event.clusterId));

  const aiPayload = {
    lost_units: event.lostCapacityUnits,
    deadline_days: Math.max(3, event.durationDays + 4),
    priority,
    local_spare_units: Math.min(80, Math.round(leadSnap.dailyCapacityUnits * 0.6)),
    lead_cluster: {
      cluster_id: String(leadSnap.clusterId),
      name: leadSnap.name,
      lat: leadSnap.lat,
      lng: leadSnap.lng,
      cost_per_unit: leadSnap.costPerUnit,
      daily_capacity: leadSnap.dailyCapacityUnits,
    },
    partner_clusters: partnerSnaps.map((p) => ({
      cluster_id: String(p.clusterId),
      name: p.name,
      lat: p.lat,
      lng: p.lng,
      spare_capacity: Math.max(150, p.availableSpareUnits),
      cost_per_unit: p.costPerUnit,
      livelihood_need_score: 85,
      underemployed_artisans: Math.max(3, Math.round(p.activeArtisans * 0.4)),
    })),
  };

  const recoveryRes = await callAiService('/ai/recovery/generate', aiPayload, async (p) => {
    const spareSum =
      p.local_spare_units + p.partner_clusters.reduce((s, pc) => s + (pc.spare_capacity || 0), 0);
    const recovered = Math.min(p.lost_units, spareSum);
    const shortage = Math.max(0, p.lost_units - spareSum);
    const makeFallbackPlan = (strategyType, rank) => {
      let rem = recovered;
      const actions = [];
      if (p.local_spare_units > 0 && rem > 0) {
        const take = Math.min(rem, p.local_spare_units);
        rem -= take;
        actions.push({
          action_type: 'redistribute_artisans',
          target_cluster_id: p.lead_cluster.cluster_id,
          target_cluster_name: p.lead_cluster.name,
          units_covered: take,
          additional_cost_inr: take * 15,
          transport_cost_inr: 0,
          distance_km: 0,
          road_distance_km: 0,
          description: `Redistribute ${take} units among available local artisans.`,
        });
      }
      for (const pc of p.partner_clusters) {
        if (rem <= 0) break;
        const take = Math.min(rem, pc.spare_capacity);
        rem -= take;
        const dist = haversineKm(p.lead_cluster.lat, p.lead_cluster.lng, pc.lat, pc.lng);
        const road = Math.round(dist * 1.28 * 10) / 10;
        actions.push({
          action_type: 'transfer_to_cluster',
          target_cluster_id: pc.cluster_id,
          target_cluster_name: pc.name,
          units_covered: take,
          additional_cost_inr: Math.max(0, pc.cost_per_unit - p.lead_cluster.cost_per_unit) * take,
          transport_cost_inr: Math.round(take * (4 + road * 0.08)),
          distance_km: dist,
          road_distance_km: road,
          description: `Transfer ${take} units to ${pc.name} (${dist} km straight / ~${road} km road).`,
        });
      }
      return {
        strategy_type: strategyType,
        rank,
        feasible: shortage === 0,
        recovered_units: recovered,
        unrecovered_shortage_units: shortage,
        expected_delay_days: shortage > 0 ? 3 : strategyType === 'fastest' ? 0 : 1,
        additional_cost_inr: actions.reduce((s, a) => s + a.additional_cost_inr + a.transport_cost_inr, 0),
        livelihood_impact_inr: recovered * 150,
        fairness_score: strategyType === 'livelihood_friendly' ? 92 : 80,
        solver_used: 'backend_deterministic_fallback',
        explanation: `Evaluated ${p.partner_clusters.length + 1} capacity pools (${spareSum} spare units).`,
        trade_off_summary: `${strategyType.replace(/_/g, ' ')} trade-off profile.`,
        infeasibility_reason: shortage > 0 ? `Shortage of ${shortage} units remains.` : '',
        actions,
      };
    };
    return {
      operating_mode: 'backend_deterministic_fallback',
      plans: [makeFallbackPlan('fastest', 1), makeFallbackPlan('lowest_cost', 2), makeFallbackPlan('livelihood_friendly', 3)],
    };
  });

  // Mark prior pending plans as outdated
  await RecoveryPlan.updateMany(
    { disruptionEventId: event._id, approvalStatus: 'pending' },
    { $set: { approvalStatus: 'outdated' } }
  );

  const savedPlans = await Promise.all(
    (recoveryRes.plans || []).map((p, idx) =>
      RecoveryPlan.create({
        planCode: `REC-${Date.now().toString().slice(-5)}-${idx + 1}`,
        disruptionEventId: event._id,
        clusterId: event.clusterId,
        strategyType: p.strategy_type,
        rank: p.rank || idx + 1,
        feasible: Boolean(p.feasible),
        recoveredUnits: p.recovered_units,
        unrecoveredShortageUnits: p.unrecovered_shortage_units || 0,
        expectedDelayDays: p.expected_delay_days,
        additionalCostInr: p.additional_cost_inr,
        livelihoodImpactInr: p.livelihood_impact_inr,
        fairnessScore: p.fairness_score,
        solverUsed: p.solver_used || 'google_ortools_cpsat',
        explanation: p.explanation,
        tradeOffSummary: p.trade_off_summary,
        infeasibilityReason: p.infeasibility_reason || '',
        actions: (p.actions || []).map((a) => ({
          actionType: a.action_type,
          targetClusterId: a.target_cluster_id || null,
          targetClusterName: a.target_cluster_name || '',
          unitsCovered: a.units_covered || 0,
          additionalCostInr: a.additional_cost_inr || 0,
          transportCostInr: a.transport_cost_inr || 0,
          distanceKm: a.distance_km || 0,
          roadDistanceKm: a.road_distance_km || 0,
          description: a.description || '',
        })),
        constraintSnapshot: {
          generatedAt: new Date().toISOString(),
          partnerCapacities: partnerSnaps.map((ps) => ({ clusterId: String(ps.clusterId), spare: Math.max(150, ps.availableSpareUnits) })),
        },
      })
    )
  );

  event.status = 'plan_generated';
  await event.save();

  // Log explainable decision into AiDecisionLedger
  const top = savedPlans[0];
  await AiDecisionLedger.create({
    decisionId: `DEC-${Date.now().toString().slice(-6)}`,
    clusterId: event.clusterId,
    triggerEvent: `Disruption ${event.eventCode} (${event.disruptionType})`,
    agentName: 'Self-Healing Master Coordinator',
    whatHappened: `${event.title} caused a capacity loss of ${event.lostCapacityUnits} units.`,
    whyIdentified: `Affected ${event.affectedOrderIds.length} active order(s) with estimated ₹${event.estimatedFinancialImpactInr.toLocaleString('en-IN')} at risk.`,
    inputRecordRefs: [event.eventCode, ...partnerSnaps.map((p) => p.code)],
    candidatePlans: savedPlans.map((sp) => ({
      strategy: sp.strategyType,
      feasible: sp.feasible,
      recoveredUnits: sp.recoveredUnits,
      delayDays: sp.expectedDelayDays,
      additionalCostInr: sp.additionalCostInr,
      fairnessScore: sp.fairnessScore,
    })),
    optimizationObjective: `Multi-objective OR-Tools CP-SAT (${priority} priority)`,
    constraints: ['Artisan daily capacity', 'Skill match', 'Cluster spare capacity', 'Haversine + road distance'],
    selectedRecommendation: `${top.strategyType} (${top.planCode})`,
    explanation: top.explanation,
    expectedCostInr: top.additionalCostInr,
    expectedProductionImpact: `Recovers ${top.recoveredUnits}/${event.lostCapacityUnits} disrupted units`,
    expectedArtisanIncomeImpact: `Protects ₹${top.livelihoodImpactInr.toLocaleString('en-IN')} in artisan wages`,
    assumptions: ['Road distance approximated as 1.28x Haversine straight-line distance', 'Partner cluster spare capacity remains available until approval'],
    remainingRisks: top.feasible ? ['Monitor partner cluster dispatch lead times'] : [top.infeasibilityReason],
    requiresHumanApproval: true,
    approvalStatus: 'pending',
  });

  emitClusterEvent(event.clusterId, 'recovery:plans_generated', { eventId: event._id, plans: savedPlans });
  return sendSuccess(res, { event, plans: savedPlans, operatingMode: recoveryRes.operating_mode }, 'Recovery plans generated');
});

exports.approveRecoveryPlan = asyncHandler(async (req, res) => {
  const plan = await RecoveryPlan.findById(req.params.id);
  if (!plan) throw new ApiError(404, 'Recovery plan not found');

  if (req.user.role === 'cluster_admin' && String(plan.clusterId) !== String(req.user.clusterId)) {
    throw new ApiError(403, 'Cross-cluster recovery approval forbidden');
  }

  const { decision = 'approved' } = req.body;
  plan.approvalStatus = decision === 'rejected' ? 'rejected' : 'approved';
  plan.approvedBy = req.user._id;
  plan.approvedAt = new Date();
  await plan.save();

  if (plan.approvalStatus === 'approved') {
    await DisruptionEvent.findByIdAndUpdate(plan.disruptionEventId, { status: 'approved' });
  }

  await AiDecisionLedger.updateMany(
    { selectedRecommendation: { $regex: plan.planCode } },
    { $set: { approvalStatus: plan.approvalStatus, approverId: req.user._id } }
  );

  await logAudit({ req, action: 'RECOVERY_PLAN_APPROVED', resourceType: 'RecoveryPlan', resourceId: plan._id, clusterId: plan.clusterId });
  return sendSuccess(res, plan, `Recovery plan ${plan.approvalStatus}`);
});

exports.executeRecoveryPlan = asyncHandler(async (req, res) => {
  const plan = await RecoveryPlan.findById(req.params.id);
  if (!plan) throw new ApiError(404, 'Recovery plan not found');

  const idempotencyKey = req.body.idempotencyKey || `exec-${plan._id}`;
  const existingExec = await RecoveryExecution.findOne({ idempotencyKey }).lean();
  if (existingExec) {
    return sendSuccess(res, existingExec, 'Recovery already executed (idempotent)');
  }

  if (plan.approvalStatus !== 'approved') {
    throw new ApiError(400, `Plan must be approved by an administrator before execution (current: ${plan.approvalStatus})`);
  }

  // Re-validate cluster constraints before execution
  const transferActions = plan.actions.filter((a) => a.actionType === 'transfer_to_cluster' && a.targetClusterId);
  for (const act of transferActions) {
    const partner = await Cluster.findById(act.targetClusterId).lean();
    if (!partner || partner.approvalStatus !== 'approved') {
      plan.approvalStatus = 'outdated';
      await plan.save();
      throw new ApiError(409, `Recovery plan outdated: partner cluster ${act.targetClusterName} is no longer active/approved.`);
    }
  }

  const event = await DisruptionEvent.findById(plan.disruptionEventId);
  let collabReqId = null;

  if (transferActions.length > 0 && event?.affectedOrderIds?.length > 0) {
    const firstOrder = await Order.findById(event.affectedOrderIds[0]).lean();
    if (firstOrder) {
      const collab = await CollaborationRequest.create({
        requestNumber: `COL-REC-${Date.now().toString().slice(-5)}`,
        leadClusterId: plan.clusterId,
        orderId: firstOrder._id,
        productName: firstOrder.productName,
        totalOrderQuantity: firstOrder.quantity,
        leadClusterCapacity: Math.max(0, firstOrder.quantity - plan.recoveredUnits),
        overflowQuantity: plan.recoveredUnits,
        deliveryDeadline: firstOrder.deliveryDeadline,
        status: 'in_progress',
        aiExplanation: `Executed via Self-Healing Plan ${plan.planCode}: ${plan.explanation}`,
        optimizationSolver: plan.solverUsed,
        approvedBy: req.user._id,
        approvedAt: new Date(),
      });
      collabReqId = collab._id;

      for (const ta of transferActions) {
        await CollaborationAllocation.create({
          collaborationRequestId: collab._id,
          orderId: firstOrder._id,
          leadClusterId: plan.clusterId,
          partnerClusterId: ta.targetClusterId,
          allocatedQuantity: ta.unitsCovered,
          distanceKm: ta.distanceKm,
          estimatedCostPerUnit: Math.round(175 + ta.additionalCostInr / Math.max(1, ta.unitsCovered)),
          totalPayoutAmount: Math.round(ta.unitsCovered * 175 + ta.transportCostInr),
          matchScore: 92,
          explanation: ta.description,
          status: 'in_production',
        });
      }
    }
  }

  plan.approvalStatus = 'executed';
  await plan.save();

  if (event) {
    event.status = plan.feasible ? 'resolved' : 'partially_resolved';
    await event.save();
  }

  await ClusterCapacitySnapshot.create({
    clusterId: plan.clusterId,
    dailyCapacityUnits: 120,
    committedLoadUnits: plan.recoveredUnits,
    availableSpareUnits: 20,
    status: 'recovering',
  });

  const execution = await RecoveryExecution.create({
    executionCode: `EXE-${Date.now().toString().slice(-6)}`,
    clusterId: plan.clusterId,
    disruptionEventId: plan.disruptionEventId,
    recoveryPlanId: plan._id,
    idempotencyKey,
    executedBy: req.user._id,
    revalidatedAtExecution: true,
    status: plan.feasible ? 'completed' : 'partial',
    createdCollaborationRequestId: collabReqId,
    progressPercent: plan.feasible ? 100 : Math.round((plan.recoveredUnits / Math.max(1, event?.lostCapacityUnits || 1)) * 100),
    notes: `Executed ${plan.strategyType} recovery plan (${plan.recoveredUnits} units recovered).`,
  });

  await AiDecisionLedger.updateMany(
    { selectedRecommendation: { $regex: plan.planCode } },
    { $set: { approvalStatus: 'executed', executionResult: execution.notes } }
  );

  emitClusterEvent(plan.clusterId, 'recovery:executed', { execution, plan, event });
  await logAudit({ req, action: 'RECOVERY_EXECUTED', resourceType: 'RecoveryExecution', resourceId: execution._id, clusterId: plan.clusterId });

  return sendSuccess(res, { execution, plan, event }, 'Recovery plan executed safely');
});

exports.getRecoveryHistory = asyncHandler(async (req, res) => {
  const filter = req.effectiveClusterId ? { clusterId: req.effectiveClusterId } : {};
  const history = await RecoveryExecution.find(filter)
    .populate('disruptionEventId', 'eventCode title disruptionType lostCapacityUnits status')
    .populate('recoveryPlanId', 'planCode strategyType recoveredUnits additionalCostInr')
    .sort({ createdAt: -1 })
    .lean();
  return sendSuccess(res, history);
});

// ---- 2. Rural Manufacturing Swarm Network ----
exports.getSwarmNetworkCapacity = asyncHandler(async (req, res) => {
  const clusters = await Cluster.find({ approvalStatus: 'approved' }).lean();
  const nodes = await Promise.all(clusters.map(getClusterSpareSnapshot));
  const activeCollabs = await CollaborationAllocation.find({ status: { $in: ['accepted', 'in_production', 'proposed'] } })
    .populate('leadClusterId', 'name village code')
    .populate('partnerClusterId', 'name village code')
    .lean();

  const disruptions = await DisruptionEvent.find({ status: { $in: ['detected', 'plan_generated', 'approved'] } }).lean();

  const enrichedNodes = nodes.map((n) => {
    const dis = disruptions.find((d) => String(d.clusterId) === String(n.clusterId));
    const inboundUnits = activeCollabs
      .filter((c) => String(c.partnerClusterId?._id) === String(n.clusterId))
      .reduce((s, c) => s + (c.allocatedQuantity || 0), 0);
    return {
      ...n,
      inboundAssignedUnits: inboundUnits,
      productionStatus: dis ? 'disrupted' : n.availableSpareUnits < 50 ? 'strained' : 'optimal',
      activeDisruption: dis || null,
    };
  });

  const links = [];
  for (let i = 0; i < enrichedNodes.length; i += 1) {
    for (let j = i + 1; j < enrichedNodes.length; j += 1) {
      const a = enrichedNodes[i];
      const b = enrichedNodes[j];
      const dist = haversineKm(a.lat, a.lng, b.lat, b.lng);
      const activeFlow = activeCollabs
        .filter(
          (c) =>
            (String(c.leadClusterId?._id) === String(a.clusterId) && String(c.partnerClusterId?._id) === String(b.clusterId)) ||
            (String(c.leadClusterId?._id) === String(b.clusterId) && String(c.partnerClusterId?._id) === String(a.clusterId))
        )
        .reduce((s, c) => s + (c.allocatedQuantity || 0), 0);

      links.push({
        sourceClusterId: a.clusterId,
        targetClusterId: b.clusterId,
        straightDistanceKm: dist,
        estimatedRoadDistanceKm: Math.round(dist * 1.28 * 10) / 10,
        activeTransferredUnits: activeFlow,
      });
    }
  }

  return sendSuccess(res, { nodes: enrichedNodes, links, activeCollaborations: activeCollabs });
});

exports.optimizeSwarmNetwork = asyncHandler(async (req, res) => {
  const { orderQuantity = 1000, leadClusterId, requiredSkills = ['Handloom Weaving'] } = req.body;
  const clusters = await Cluster.find({ approvalStatus: 'approved' }).lean();
  const snaps = await Promise.all(clusters.map(getClusterSpareSnapshot));
  const lead = snaps.find((s) => String(s.clusterId) === String(leadClusterId)) || snaps[0];
  const partners = snaps.filter((s) => String(s.clusterId) !== String(lead.clusterId));

  const aiMatch = await callAiService(
    '/ai/match-clusters',
    {
      order_id: `swarm-${Date.now()}`,
      product_name: 'Swarm Virtual Factory Order',
      total_quantity: Number(orderQuantity),
      required_skills: requiredSkills,
      lead_cluster: {
        cluster_id: String(lead.clusterId),
        name: lead.name,
        village: lead.village,
        lat: lead.lat,
        lng: lead.lng,
        available_capacity: Math.min(Number(orderQuantity), lead.dailyCapacityUnits * 5),
        cost_per_unit: lead.costPerUnit,
        quality_rating: lead.qualityRating,
      },
      partner_clusters: partners.map((p) => ({
        cluster_id: String(p.clusterId),
        name: p.name,
        village: p.village,
        lat: p.lat,
        lng: p.lng,
        available_capacity: Math.max(150, p.availableSpareUnits),
        cost_per_unit: p.costPerUnit,
        quality_rating: p.qualityRating,
        specialties: p.specialties,
      })),
    },
    async (p) => {
      const leadQty = Math.min(p.total_quantity, p.lead_cluster.available_capacity);
      let rem = p.total_quantity - leadQty;
      const allocations = [];
      for (const pc of p.partner_clusters) {
        if (rem <= 0) break;
        const take = Math.min(rem, pc.available_capacity);
        rem -= take;
        const dist = haversineKm(p.lead_cluster.lat, p.lead_cluster.lng, pc.lat, pc.lng);
        allocations.push({
          cluster_id: pc.cluster_id,
          cluster_name: pc.name,
          allocated_quantity: take,
          distance_km: dist,
          road_distance_km: Math.round(dist * 1.28 * 10) / 10,
          cost_per_unit: pc.cost_per_unit,
          match_score: 91,
          explanation: `Allocated ${take} units (${dist} km Haversine).`,
        });
      }
      return {
        solver: 'swarm_fallback',
        lead_cluster_allocation: leadQty,
        overflow_quantity: p.total_quantity - leadQty,
        unallocated_quantity: rem,
        allocations,
        summary_explanation: `Virtual factory distributed ${p.total_quantity - rem} units across ${allocations.length + 1} villages.`,
      };
    }
  );

  return sendSuccess(res, aiMatch);
});

// ---- 3. Digital Twin Crisis Simulator (Isolated) ----
exports.runCrisisSimulator = asyncHandler(async (req, res) => {
  const clusterId = req.effectiveClusterId;
  if (!clusterId) throw new ApiError(400, 'Select a cluster before running a crisis simulation');
  if (!/^[a-f0-9]{24}$/i.test(String(clusterId))) throw new ApiError(400, 'Invalid cluster identifier');
  if (!(await Cluster.exists({ _id: clusterId }))) throw new ApiError(404, 'Simulation cluster was not found');

  const controls = {
    machineBreakdownPercent: Number(req.body.machineBreakdownPercent ?? 35),
    artisanAbsencePercent: Number(req.body.artisanAbsencePercent ?? 15),
    materialShortageUnits: Number(req.body.materialShortageUnits ?? 0),
    supplierDelayDays: Number(req.body.supplierDelayDays ?? 1),
    demandSurgeUnits: Number(req.body.demandSurgeUnits ?? 0),
    qualityRejectionPercent: Number(req.body.qualityRejectionPercent ?? 4),
    electricityOutageHoursPerDay: Number(req.body.electricityOutageHoursPerDay ?? 2),
    transportationDelayDays: Number(req.body.transportationDelayDays ?? 1),
  };

  const scenarioName = req.body.scenarioName;
  if (scenarioName != null && (typeof scenarioName !== 'string' || scenarioName.trim().length > 120)) {
    throw new ApiError(400, 'Scenario name must be text of at most 120 characters');
  }
  const name = scenarioName?.trim() || `Crisis Sim (${controls.machineBreakdownPercent}% machine loss)`;

  const simOut = await callAiService(
    '/ai/digital-twin/crisis',
    {
      scenario_name: name,
      order_demand_units: Number(req.body.orderDemandUnits || 1000),
      deadline_days: Number(req.body.deadlineDays || 10),
      artisan_count: Number(req.body.artisanCount || 15),
      daily_capacity_per_artisan: Number(req.body.dailyCapacityPerArtisan || 10),
      available_material_units: Number(req.body.availableMaterialUnits || 1200),
      machine_breakdown_percent: controls.machineBreakdownPercent,
      artisan_absence_percent: controls.artisanAbsencePercent,
      material_shortage_units: controls.materialShortageUnits,
      supplier_delay_days: controls.supplierDelayDays,
      demand_surge_units: controls.demandSurgeUnits,
      quality_rejection_percent: controls.qualityRejectionPercent,
      electricity_outage_hours_per_day: controls.electricityOutageHoursPerDay,
      transportation_delay_days: controls.transportationDelayDays,
    },
    async (p) => ({
      engine_mode: 'deterministic_isolated_fallback',
      scenarios_comparison: {
        original_plan: {
          estimated_days: 9,
          expected_output: p.order_demand_units,
          additional_cost_inr: 0,
          estimated_profit_inr: p.order_demand_units * 165,
          artisan_earnings_inr: p.order_demand_units * 150,
          pending_quantity: 0,
          feasible: true,
        },
        disrupted_without_recovery: {
          estimated_days: p.deadline_days + 5,
          expected_output: Math.round(p.order_demand_units * 0.6),
          additional_cost_inr: 18000,
          estimated_profit_inr: Math.round(p.order_demand_units * 0.6 * 120),
          artisan_earnings_inr: Math.round(p.order_demand_units * 0.6 * 150),
          pending_quantity: Math.round(p.order_demand_units * 0.4),
          feasible: false,
        },
        ai_recovery_plan: {
          estimated_days: p.deadline_days,
          expected_output: p.order_demand_units,
          additional_cost_inr: 11200,
          estimated_profit_inr: p.order_demand_units * 165 - 11200,
          artisan_earnings_inr: p.order_demand_units * 150,
          pending_quantity: 0,
          feasible: true,
          strategy_used: 'fastest',
        },
      },
      daily_series: [
        { day: 1, original: 110, disrupted: 60, aiRecovery: 100 },
        { day: 5, original: 550, disrupted: 300, aiRecovery: 510 },
        { day: 10, original: 1000, disrupted: 600, aiRecovery: 1000 },
      ],
    })
  );

  // Saved strictly as an isolated scenario; never modifies real ERP orders/tasks
  const saved = await SimulationScenario.create({
    scenarioCode: `SIM-${randomUUID()}`,
    clusterId,
    scenarioName: name,
    isIsolatedSimulation: true,
    disruptionControls: controls,
    orderDemandUnits: Number(req.body.orderDemandUnits || 1000),
    deadlineDays: Number(req.body.deadlineDays || 10),
    scenariosComparison: {
      originalPlan: simOut.scenarios_comparison?.original_plan,
      disruptedWithoutRecovery: simOut.scenarios_comparison?.disrupted_without_recovery,
      aiRecoveryPlan: simOut.scenarios_comparison?.ai_recovery_plan,
    },
    dailySeries: simOut.daily_series || [],
    engineMode: simOut.engine_mode || 'simpy_ortools_isolated',
    createdBy: req.user._id,
  });

  return sendSuccess(res, saved, 'Isolated crisis simulation completed', 201);
});

exports.listCrisisSimulations = asyncHandler(async (req, res) => {
  const filter = req.effectiveClusterId ? { clusterId: req.effectiveClusterId } : {};
  const sims = await SimulationScenario.find(filter).sort({ createdAt: -1 }).limit(15).lean();
  return sendSuccess(res, sims);
});

// ---- 4. Explainable AI Decision Ledger ----
exports.listAiDecisions = asyncHandler(async (req, res) => {
  const filter = req.effectiveClusterId ? { $or: [{ clusterId: req.effectiveClusterId }, { clusterId: null }] } : {};
  const decisions = await AiDecisionLedger.find(filter).sort({ createdAt: -1 }).limit(50).lean();
  return sendSuccess(res, decisions);
});
