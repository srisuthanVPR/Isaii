const crypto = require('crypto');
const QRCode = require('qrcode');
const { connectDB, disconnectDB } = require('../config/db');
const env = require('../config/env');
const {
  User,
  Cluster,
  Artisan,
  Customer,
  Supplier,
  Product,
  Order,
  OrderItem,
  RawMaterial,
  InventoryTransaction,
  ProcurementRequest,
  SupplierQuotation,
  ProductionTask,
  ProductionLog,
  Attendance,
  QualityReport,
  Payment,
  Invoice,
  WasteMaterial,
  WasteRecommendation,
  CollaborationRequest,
  CollaborationAllocation,
  DigitalTwinSimulation,
  ProductPassport,
  AiAgent,
  AgentExecutionLog,
  AiRecommendation,
  ApprovalRequest,
  Notification,
  DisruptionEvent,
  RecoveryPlan,
  RecoveryExecution,
  ClusterCapacitySnapshot,
  LivelihoodForecast,
  ArtisanSkill,
  SkillRelationship,
  MaterialExchangeListing,
  MaterialExchangeRequest,
  RiskAssessment,
  QuotationScenario,
  AiDecisionLedger,
  SimulationScenario,
  ImpactMeasurement,
} = require('../models');

const DEMO_PASSWORD = process.env.DEMO_SEED_PASSWORD || 'Demo@123';

async function clearDemoCollections() {
  await Promise.all([
    User.deleteMany({}),
    Cluster.deleteMany({}),
    Artisan.deleteMany({}),
    Customer.deleteMany({}),
    Supplier.deleteMany({}),
    Product.deleteMany({}),
    Order.deleteMany({}),
    OrderItem.deleteMany({}),
    RawMaterial.deleteMany({}),
    InventoryTransaction.deleteMany({}),
    ProcurementRequest.deleteMany({}),
    SupplierQuotation.deleteMany({}),
    ProductionTask.deleteMany({}),
    ProductionLog.deleteMany({}),
    Attendance.deleteMany({}),
    QualityReport.deleteMany({}),
    Payment.deleteMany({}),
    Invoice.deleteMany({}),
    WasteMaterial.deleteMany({}),
    WasteRecommendation.deleteMany({}),
    CollaborationRequest.deleteMany({}),
    CollaborationAllocation.deleteMany({}),
    DigitalTwinSimulation.deleteMany({}),
    ProductPassport.deleteMany({}),
    AiAgent.deleteMany({}),
    AgentExecutionLog.deleteMany({}),
    AiRecommendation.deleteMany({}),
    ApprovalRequest.deleteMany({}),
    Notification.deleteMany({}),
    DisruptionEvent.deleteMany({}),
    RecoveryPlan.deleteMany({}),
    RecoveryExecution.deleteMany({}),
    ClusterCapacitySnapshot.deleteMany({}),
    LivelihoodForecast.deleteMany({}),
    ArtisanSkill.deleteMany({}),
    SkillRelationship.deleteMany({}),
    MaterialExchangeListing.deleteMany({}),
    MaterialExchangeRequest.deleteMany({}),
    RiskAssessment.deleteMany({}),
    QuotationScenario.deleteMany({}),
    AiDecisionLedger.deleteMany({}),
    SimulationScenario.deleteMany({}),
    ImpactMeasurement.deleteMany({}),
  ]);
}

async function seedAll({ clearExisting = true } = {}) {
  console.log('[Seed] Seeding GramaForge AI demonstration dataset...');
  if (clearExisting) await clearDemoCollections();

  // 1. 3 Rural Textile Manufacturing Clusters
  const clusters = await Cluster.create([
    {
      code: 'CL-ERD-01',
      name: 'Erode Organic Handloom Collective',
      village: 'Chennimalai',
      district: 'Erode',
      state: 'Tamil Nadu',
      location: { lat: 11.1695, lng: 77.6042 },
      specialties: ['Handloom Weaving', 'Cotton Garments', 'Natural Dyeing'],
      dailyCapacityUnits: 120,
      monthlyCapacityUnits: 3000,
      availableMachines: [
        { name: 'Jacquard Handloom Unit', totalCount: 12, operationalCount: 12, supportedSkills: ['Handloom Weaving'] },
        { name: 'Solar Dye Vat', totalCount: 4, operationalCount: 4, supportedSkills: ['Natural Dyeing'] },
      ],
      reliabilityScore: 96,
      avgManufacturingCostPerUnit: 175,
      qualityRating: 4.8,
      activeArtisansCount: 10,
      approvalStatus: 'approved',
      contactEmail: 'admin.erode@gramaforge.demo',
      sustainabilityScore: 91,
      isDemoData: true,
    },
    {
      code: 'CL-KNC-02',
      name: 'Kanchipuram Heritage Looms',
      village: 'Walajabad',
      district: 'Kanchipuram',
      state: 'Tamil Nadu',
      location: { lat: 12.7905, lng: 79.8226 },
      specialties: ['Silk Weaving', 'Zari Border', 'Handloom Weaving'],
      dailyCapacityUnits: 50,
      monthlyCapacityUnits: 1250,
      availableMachines: [
        { name: 'Industrial Tailoring & Overlock', totalCount: 10, operationalCount: 10, supportedSkills: ['Tailoring', 'Stitching'] },
      ],
      reliabilityScore: 95,
      avgManufacturingCostPerUnit: 185,
      qualityRating: 4.9,
      activeArtisansCount: 10,
      approvalStatus: 'approved',
      contactEmail: 'admin.kanchi@gramaforge.demo',
      sustainabilityScore: 88,
      isDemoData: true,
    },
    {
      code: 'CL-MDU-03',
      name: 'Madurai Sungudi Craft Guild',
      village: 'Chinnalapatti',
      district: 'Madurai',
      state: 'Tamil Nadu',
      location: { lat: 10.2738, lng: 77.9212 },
      specialties: ['Sungudi Tie-Dye', 'Tailoring', 'Patchwork'],
      dailyCapacityUnits: 45,
      monthlyCapacityUnits: 1100,
      availableMachines: [
        { name: 'Steam Finishing & Embroidery Press', totalCount: 8, operationalCount: 8, supportedSkills: ['Sungudi Tie-Dye', 'Patchwork'] },
      ],
      reliabilityScore: 93,
      avgManufacturingCostPerUnit: 170,
      qualityRating: 4.6,
      activeArtisansCount: 10,
      approvalStatus: 'approved',
      contactEmail: 'admin.madurai@gramaforge.demo',
      sustainabilityScore: 89,
      isDemoData: true,
    },
  ]);

  // 2. Core Admin Users
  await User.create([
    {
      name: 'Kavitha Sundaram (Super Admin)',
      email: 'superadmin@gramaforge.demo',
      password: DEMO_PASSWORD,
      role: 'super_admin',
      preferredLanguage: 'en',
      isDemoData: true,
    },
    {
      name: 'Muruganandam K (Erode Admin)',
      email: 'admin.erode@gramaforge.demo',
      password: DEMO_PASSWORD,
      role: 'cluster_admin',
      clusterId: clusters[0]._id,
      preferredLanguage: 'ta',
      isDemoData: true,
    },
    {
      name: 'Lakshmi Narayanan (Kanchi Admin)',
      email: 'admin.kanchi@gramaforge.demo',
      password: DEMO_PASSWORD,
      role: 'cluster_admin',
      clusterId: clusters[1]._id,
      preferredLanguage: 'ta',
      isDemoData: true,
    },
    {
      name: 'Selvaraj P (Madurai Admin)',
      email: 'admin.madurai@gramaforge.demo',
      password: DEMO_PASSWORD,
      role: 'cluster_admin',
      clusterId: clusters[2]._id,
      preferredLanguage: 'ta',
      isDemoData: true,
    },
  ]);

  // 3. 30 Artisans (10 per cluster)
  const artisanFirstNames = [
    'Meenakshi', 'Karthikeyan', 'Anitha', 'Senthil', 'Revathi',
    'Prabhu', 'Tamilselvi', 'Vignesh', 'Kalaivani', 'Arjun',
  ];
  const skillSets = [
    ['Handloom Weaving', 'Natural Dyeing'],
    ['Tailoring', 'Stitching'],
    ['Silk Weaving', 'Zari Border'],
    ['Sungudi Tie-Dye', 'Patchwork'],
    ['Handloom Weaving', 'Tailoring'],
  ];

  const artisans = [];
  for (let cIdx = 0; cIdx < clusters.length; cIdx += 1) {
    const cl = clusters[cIdx];
    for (let i = 0; i < 10; i += 1) {
      const globalNum = cIdx * 10 + i + 1;
      const fullName = `${artisanFirstNames[i]} ${cl.village.slice(0, 4)}-${globalNum}`;
      const u = await User.create({
        name: fullName,
        email: `artisan${globalNum}@gramaforge.demo`,
        password: DEMO_PASSWORD,
        role: 'artisan',
        clusterId: cl._id,
        preferredLanguage: 'ta',
        consentPublicName: i % 2 === 0,
        isDemoData: true,
      });
      const art = await Artisan.create({
        userId: u._id,
        clusterId: cl._id,
        artisanCode: `ART-${String(globalNum).padStart(3, '0')}`,
        fullName,
        village: cl.village,
        skills: skillSets[i % skillSets.length],
        skillLevel: i < 3 ? 'master' : 'intermediate',
        wageType: i % 4 === 0 ? 'hybrid' : 'piece_rate',
        dailyWageRate: 550,
        pieceRatePerUnit: 150,
        overtimeHourlyRate: 110,
        dailyCapacityUnits: 12 + (i % 4),
        availabilityStatus: 'available',
        qualityScore: 93 + (i % 6),
        totalCompletedUnits: 180 + i * 25,
        consentDisplayNameOnPassport: i % 2 === 0,
        preferredLanguage: 'ta',
        isDemoData: true,
      });
      artisans.push(art);
    }
  }

  // 4. 10 Customers
  const customers = [];
  for (let i = 1; i <= 10; i += 1) {
    const u = await User.create({
      name: `Demo Buyer ${i}`,
      email: `customer${i}@gramaforge.demo`,
      password: DEMO_PASSWORD,
      role: 'customer',
      preferredLanguage: 'en',
      isDemoData: true,
    });
    const cust = await Customer.create({
      userId: u._id,
      clusterId: clusters[i % 3]._id,
      customerCode: `CUST-${String(i).padStart(3, '0')}`,
      name: i === 1 ? 'Co-optex Heritage Retail (Demo)' : `Tamil Loom Boutique ${i} (Demo)`,
      companyName: `Rural FairTrade Apparel ${i}`,
      email: `customer${i}@gramaforge.demo`,
      phone: `+91 98400 100${String(i).padStart(2, '0')}`,
      customerType: i <= 3 ? 'wholesaler' : 'retailer',
      totalOrders: 5,
      totalSpent: 125000,
      isDemoData: true,
    });
    customers.push(cust);
  }

  // 5. 5 Suppliers
  const suppliers = [];
  const supplierNames = [
    'Coimbatore Organic Yarn Mills',
    'Kanchi Pure Mulberry Silk Depot',
    'Erode Herbal Dye Works',
    'Tiruppur Eco Packaging Co.',
    'Pollachi Coir & Natural Fibers',
  ];
  for (let i = 0; i < 5; i += 1) {
    const u = await User.create({
      name: supplierNames[i],
      email: `supplier${i + 1}@gramaforge.demo`,
      password: DEMO_PASSWORD,
      role: 'supplier',
      preferredLanguage: 'en',
      isDemoData: true,
    });
    const sup = await Supplier.create({
      userId: u._id,
      supplierCode: `SUP-${String(i + 1).padStart(3, '0')}`,
      name: supplierNames[i],
      contactPerson: `Supplier Manager ${i + 1}`,
      email: `supplier${i + 1}@gramaforge.demo`,
      phone: `+91 94420 2000${i + 1}`,
      location: ['Coimbatore', 'Kanchipuram', 'Erode', 'Tiruppur', 'Pollachi'][i],
      materialCategories: ['Yarn & Fiber', 'Fabric', 'Dyes & Chemicals'],
      catalogue: [
        { materialName: 'Organic Cotton Yarn 40s', category: 'Yarn & Fiber', unit: 'kg', unitPrice: 280, leadTimeDays: 2, availableStock: 2500 },
        { materialName: 'Natural Indigo Vat Dye', category: 'Dyes & Chemicals', unit: 'liters', unitPrice: 420, leadTimeDays: 3, availableStock: 800 },
      ],
      rating: 4.7,
      isDemoData: true,
    });
    suppliers.push(sup);
  }

  // 6. 25 Raw Materials
  const rawMaterials = [];
  const matNames = [
    ['Organic Cotton Yarn 40s', 'Yarn & Fiber', 'kg', 950, 200],
    ['Unbleached Cotton Warp', 'Yarn & Fiber', 'meters', 1400, 300],
    ['Mulberry Silk Thread', 'Yarn & Fiber', 'kg', 120, 150], // Intentionally low stock for alert demo!
    ['Natural Indigo Dye', 'Dyes & Chemicals', 'liters', 180, 60],
    ['Turmeric Herbal Dye', 'Dyes & Chemicals', 'kg', 45, 50], // Low stock
    ['Recycled Kraft Boxes', 'Packaging', 'units', 1200, 250],
    ['Wooden Coconut Buttons', 'Trims & Accessories', 'units', 3500, 500],
    ['Zari Gold Thread', 'Trims & Accessories', 'rolls', 90, 100], // Low stock
    ['Handspun Khadi Cloth', 'Fabric', 'meters', 850, 200],
  ];
  for (let i = 0; i < 25; i += 1) {
    const base = matNames[i % matNames.length];
    const cl = clusters[i % 3];
    const rm = await RawMaterial.create({
      clusterId: cl._id,
      materialCode: `MAT-${String(i + 1).padStart(3, '0')}`,
      name: `${base[0]} (${cl.village})`,
      category: base[1],
      unit: base[2],
      stockQuantity: base[3] + (i % 3) * 40,
      reservedQuantity: 30,
      minimumThreshold: base[4],
      unitPrice: 180 + (i % 5) * 45,
      supplierId: suppliers[i % 5]._id,
      batchNumber: `BATCH-2026-${i + 1}`,
      isDemoData: true,
    });
    rawMaterials.push(rm);
  }

  // 7. 20 Products
  const products = [];
  const prodCatalog = [
    ['Handloom Cotton Kurta Garment', 'கைத்தறி பருத்தி குர்தா', 'Apparel', 520, 290, 150, ['Handloom Weaving', 'Tailoring']],
    ['Kanchipuram Cotton-Silk Saree', 'காஞ்சி பட்டுப் புடவை', 'Sarees', 1850, 1050, 320, ['Silk Weaving', 'Zari Border']],
    ['Madurai Sungudi Tie-Dye Saree', 'மதுரை சுங்குடி புடவை', 'Sarees', 980, 520, 210, ['Sungudi Tie-Dye']],
    ['Organic Khadi Tunic Shirt', 'கதர் சட்டை', 'Apparel', 640, 350, 160, ['Handloom Weaving', 'Tailoring']],
    ['Natural Indigo Block-Print Dupatta', 'இண்டிகோ துப்பட்டா', 'Accessories', 450, 230, 110, ['Natural Dyeing']],
  ];
  for (let i = 0; i < 20; i += 1) {
    const p = prodCatalog[i % prodCatalog.length];
    const cl = clusters[i % 3];
    const prod = await Product.create({
      sku: `GF-PRD-${String(i + 1).padStart(3, '0')}`,
      name: `${p[0]} #${i + 1}`,
      nameTa: p[1],
      category: p[2],
      description: `Village-crafted ${p[0]} manufactured at ${cl.village} cooperative cluster (Demo).`,
      clusterId: cl._id,
      requiredSkills: p[6],
      unitPrice: p[3],
      estimatedCostPerUnit: p[4],
      laborRatePerUnit: p[5],
      billOfMaterials: [
        { rawMaterialId: rawMaterials[i % 3]._id, materialName: rawMaterials[i % 3].name, quantityPerUnit: 2.5, unit: 'meters', wastagePercent: 4, conversionFactor: 1 },
        { rawMaterialId: rawMaterials[5]._id, materialName: rawMaterials[5].name, quantityPerUnit: 1, unit: 'units', wastagePercent: 2, conversionFactor: 1 },
        { rawMaterialId: rawMaterials[6]._id, materialName: rawMaterials[6].name, quantityPerUnit: 5, unit: 'units', wastagePercent: 2, conversionFactor: 1 },
      ],
      manufacturingStages: [
        { stageName: 'Cutting', sequenceOrder: 1, durationMinutes: 10, requiredSkill: 'Tailoring', machineType: 'Fabric Cutter' },
        { stageName: 'Stitching', sequenceOrder: 2, durationMinutes: 25, requiredSkill: p[6][0] || 'Handloom Weaving', machineType: 'Jacquard / Sewing Unit' },
        { stageName: 'Finishing', sequenceOrder: 3, durationMinutes: 5, requiredSkill: p[6][1] || 'Tailoring', machineType: 'Steam Press' },
      ],
      sustainabilityTags: ['Handloom', 'Low-Carbon', 'Regional Cooperative'],
      isDemoData: true,
    });
    products.push(prod);
  }

  // 8. 50 Orders (Order #1 is the 1,000-Garment Collaborative Flagship Demo Order!)
  const orders = [];
  const lifecycleSamples = ['Pending', 'Confirmed', 'Material Procurement', 'In Production', 'Quality Inspection', 'Ready for Dispatch', 'Delivered'];
  for (let i = 0; i < 50; i += 1) {
    const isFlagship = i === 0;
    const prod = products[isFlagship ? 0 : i % products.length];
    const cl = clusters[isFlagship ? 0 : i % 3];
    const cust = customers[i % customers.length];
    const qty = isFlagship ? 1000 : 30 + (i % 8) * 15;
    const status = isFlagship ? 'In Production' : lifecycleSamples[i % lifecycleSamples.length];
    const createdAt = new Date(Date.now() - (i % 60) * 86400000);
    const totalAmount = qty * prod.unitPrice;
    const estimatedCost = qty * prod.estimatedCostPerUnit;

    const ord = await Order.create({
      orderNumber: isFlagship ? 'ORD-2026-1000GAR' : `ORD-2026-${String(101 + i)}`,
      clusterId: cl._id,
      customerId: cust._id,
      productId: prod._id,
      productName: prod.name,
      quantity: qty,
      completedQuantity: status === 'Delivered' ? qty : isFlagship ? 420 : Math.floor(qty * 0.4),
      unitPrice: prod.unitPrice,
      totalAmount,
      estimatedCost,
      estimatedProfit: totalAmount - estimatedCost,
      priority: isFlagship ? 'urgent' : i % 4 === 0 ? 'high' : 'medium',
      status,
      paymentStatus: status === 'Delivered' ? 'paid' : 'partial',
      deliveryDeadline: new Date(Date.now() + (isFlagship ? 10 : 5 + (i % 15)) * 86400000),
      aiEstimatedCompletionDate: new Date(Date.now() + (isFlagship ? 9 : 6 + (i % 10)) * 86400000),
      isCollaborative: isFlagship,
      statusHistory: [
        { status: 'Pending', changedAt: createdAt, note: 'Order received (Demo)' },
        ...(status !== 'Pending' ? [{ status, changedAt: new Date(), note: `Progressed to ${status}` }] : []),
      ],
      createdAt,
      isDemoData: true,
    });
    await OrderItem.create({
      orderId: ord._id,
      clusterId: cl._id,
      productId: prod._id,
      productName: prod.name,
      quantity: qty,
      unitPrice: prod.unitPrice,
      subtotal: totalAmount,
      allocatedClusterId: cl._id,
      isDemoData: true,
    });
    orders.push(ord);
  }

  // Flagship 1,000-garment Inter-Village Collaboration (600 + 250 + 150)
  const collabReq = await CollaborationRequest.create({
    requestNumber: 'COL-2026-DEMO01',
    leadClusterId: clusters[0]._id,
    orderId: orders[0]._id,
    productName: orders[0].productName,
    totalOrderQuantity: 1000,
    leadClusterCapacity: 600,
    overflowQuantity: 400,
    deliveryDeadline: orders[0].deliveryDeadline,
    status: 'approved',
    aiExplanation:
      'Erode (Village A) handles 600 garments; Google OR-Tools + Haversine allocated 250 to Kanchipuram (Village B) and 150 to Madurai (Village C) to meet the 10-day deadline.',
    optimizationSolver: 'google_ortools_mip_haversine',
    approvedAt: new Date(),
    isDemoData: true,
  });
  await CollaborationAllocation.create([
    {
      collaborationRequestId: collabReq._id,
      orderId: orders[0]._id,
      leadClusterId: clusters[0]._id,
      partnerClusterId: clusters[1]._id,
      allocatedQuantity: 250,
      completedQuantity: 110,
      distanceKm: 298.4,
      estimatedCostPerUnit: 185,
      totalPayoutAmount: 46250,
      matchScore: 93.5,
      explanation: 'Allocated 250 units to Kanchipuram Heritage Looms (quality 4.9/5).',
      status: 'in_production',
      isDemoData: true,
    },
    {
      collaborationRequestId: collabReq._id,
      orderId: orders[0]._id,
      leadClusterId: clusters[0]._id,
      partnerClusterId: clusters[2]._id,
      allocatedQuantity: 150,
      completedQuantity: 65,
      distanceKm: 105.6,
      estimatedCostPerUnit: 170,
      totalPayoutAmount: 25500,
      matchScore: 91.2,
      explanation: 'Allocated 150 units to Madurai Sungudi Craft Guild (105.6 km, ₹170/unit).',
      status: 'in_production',
      isDemoData: true,
    },
  ]);

  // 9. 100 Production Tasks
  const tasks = [];
  const taskStatuses = ['queued', 'assigned', 'in_progress', 'quality_check', 'rework', 'completed'];
  for (let i = 0; i < 100; i += 1) {
    const ord = orders[i % orders.length];
    const art = artisans.find((a) => String(a.clusterId) === String(ord.clusterId)) || artisans[i % artisans.length];
    const target = 20 + (i % 4) * 10;
    const status = taskStatuses[i % taskStatuses.length];
    const completed = status === 'completed' ? target : status === 'queued' ? 0 : Math.floor(target * 0.5);

    const t = await ProductionTask.create({
      taskCode: `TSK-${String(1001 + i)}`,
      clusterId: ord.clusterId,
      orderId: ord._id,
      productId: ord.productId,
      artisanId: status === 'queued' ? null : art._id,
      title: `${ord.productName} Batch #${i + 1}`,
      requiredSkill: art.skills[0] || 'Handloom Weaving',
      targetQuantity: target,
      completedQuantity: completed,
      approvedQuantity: status === 'completed' ? target : 0,
      dailyTarget: 10,
      estimatedHours: 12,
      priority: i < 10 ? 'high' : 'medium',
      status,
      deadline: ord.deliveryDeadline,
      isDemoData: true,
    });
    tasks.push(t);
  }

  // 10. 90 Days of Historical Production Logs & Attendance
  const logBatch = [];
  for (let d = 0; d < 90; d += 1) {
    const dateObj = new Date(Date.now() - d * 86400000);
    const t = tasks[d % tasks.length];
    const art = artisans[d % artisans.length];
    logBatch.push({
      clusterId: art.clusterId,
      taskId: t._id,
      artisanId: art._id,
      unitsProduced: 8 + (d % 7),
      hoursWorked: 8,
      scrapGeneratedKg: 0.6,
      notes: '90-day seeded historical production log',
      loggedAt: dateObj,
      isDemoData: true,
    });
  }
  await ProductionLog.insertMany(logBatch);

  const todayStr = new Date().toISOString().slice(0, 10);
  await Attendance.create(
    artisans.slice(0, 15).map((art, idx) => ({
      clusterId: art.clusterId,
      artisanId: art._id,
      date: todayStr,
      status: idx % 7 === 0 ? 'half_day' : 'present',
      checkInTime: new Date(Date.now() - 5 * 3600000),
      hoursWorked: idx % 7 === 0 ? 4 : 8,
      overtimeHours: idx % 5 === 0 ? 2 : 0,
      isDemoData: true,
    }))
  );

  // 11. Quality Reports, Payments & Invoices
  await QualityReport.create([
    {
      reportNumber: 'QC-2026-DEMO01',
      clusterId: clusters[0]._id,
      taskId: tasks[0]._id,
      orderId: orders[0]._id,
      artisanId: artisans[0]._id,
      imageUrl: '/uploads/sample-fabric-inspection.png',
      batchSize: 20,
      approvedUnits: 20,
      rejectedUnits: 0,
      qualityScore: 95,
      aiStatus: 'Pass',
      operatingMode: 'demonstration_opencv_heuristic',
      recommendedAction: 'Passed demonstration heuristic check; approved by supervisor.',
      humanDecision: 'approved',
      reviewedAt: new Date(),
      isDemoData: true,
    },
    {
      reportNumber: 'QC-2026-DEMO02',
      clusterId: clusters[0]._id,
      taskId: tasks[1]._id,
      orderId: orders[0]._id,
      artisanId: artisans[1]._id,
      imageUrl: '/uploads/sample-fabric-inspection.png',
      batchSize: 15,
      approvedUnits: 0,
      rejectedUnits: 2,
      qualityScore: 76,
      aiStatus: 'Review Required',
      operatingMode: 'demonstration_opencv_heuristic',
      defects: [{ category: 'Improper stitching', confidence: 0.56, bbox: { x: 40, y: 60, w: 120, h: 45 } }],
      recommendedAction: 'Human review required before issuing rework task.',
      humanDecision: 'pending',
      isDemoData: true,
    },
  ]);

  await Payment.create([
    {
      paymentNumber: 'PAY-2026-DEMO01',
      clusterId: clusters[0]._id,
      recipientType: 'artisan',
      artisanId: artisans[0]._id,
      periodStart: new Date(Date.now() - 7 * 86400000),
      periodEnd: new Date(),
      approvedUnits: 20,
      ratePerUnit: 150,
      baseWageAmount: 3000,
      totalAmount: 3000,
      calculationBreakdown: '20 approved units × ₹150/unit = ₹3000',
      status: 'paid',
      paidAt: new Date(),
      simulatedTransactionRef: 'SIM-UPI-DEMO001',
      isDemoData: true,
    },
    {
      paymentNumber: 'PAY-2026-DEMO02',
      clusterId: clusters[0]._id,
      recipientType: 'artisan',
      artisanId: artisans[1]._id,
      periodStart: new Date(Date.now() - 7 * 86400000),
      periodEnd: new Date(),
      approvedUnits: 18,
      ratePerUnit: 150,
      baseWageAmount: 2700,
      overtimeHours: 2,
      overtimeAmount: 220,
      totalAmount: 2920,
      calculationBreakdown: '18 approved units × ₹150/unit = ₹2700 + 2h OT × ₹110/h = ₹220',
      status: 'pending_approval',
      isDemoData: true,
    },
  ]);

  await Invoice.create({
    invoiceNumber: 'INV-2026-DEMO01',
    clusterId: clusters[0]._id,
    orderId: orders[0]._id,
    customerId: customers[0]._id,
    subtotal: orders[0].totalAmount,
    taxRatePercent: 5,
    taxAmount: Math.round(orders[0].totalAmount * 0.05),
    totalAmount: Math.round(orders[0].totalAmount * 1.05),
    dueDate: new Date(Date.now() + 15 * 86400000),
    isDemoData: true,
  });

  // 12. Waste-to-Wealth
  const waste1 = await WasteMaterial.create({
    clusterId: clusters[0]._id,
    wasteCode: 'WST-2026-01',
    materialType: 'cotton_scraps',
    name: 'Organic Cotton Kurta Cutting Scraps',
    quantityKg: 42,
    reusableKg: 35,
    utilizedKg: 12,
    verifiedSavingsInr: 4800,
    estimatedPotentialSavingsInr: 18900,
    isDemoData: true,
  });
  await WasteRecommendation.create({
    clusterId: clusters[0]._id,
    wasteMaterialId: waste1._id,
    recommendedProduct: 'Upcycled Patchwork Tote Handbags',
    requiredMaterialType: 'cotton_scraps',
    requiredSkills: ['Tailoring', 'Patchwork'],
    producibleQuantity: 140,
    estimatedManufacturingCost: 6300,
    estimatedSellingPrice: 25200,
    potentialProfit: 18900,
    wasteReductionKg: 35,
    savingsClassification: 'estimated',
    rationale: 'Matches Erode cluster tailoring skills; profit is estimated pending sales.',
    isDemoData: true,
  });

  await WasteMaterial.insertMany([
    {
      clusterId: clusters[1]._id, wasteCode: 'SAMPLE-WST-KNC-01', materialType: 'silk_scraps',
      name: 'Silk sari border offcuts', quantityKg: 8.4, reusableKg: 6.2, qualityGrade: 'A', isDemoData: true,
    },
    {
      clusterId: clusters[2]._id, wasteCode: 'SAMPLE-WST-MDU-01', materialType: 'yarn_ends',
      name: 'Natural-dye yarn ends', quantityKg: 5.7, reusableKg: 4.1, qualityGrade: 'B', isDemoData: true,
    },
  ]);

  // 13. Digital Twin & Digital Product Passport
  await DigitalTwinSimulation.create({
    clusterId: clusters[0]._id,
    simulationName: '1,000 Garments — Single Cluster vs Collaborative Plan',
    parameters: {
      artisanCount: 10,
      demandUnits: 1000,
      availableMaterialUnits: 1050,
      dailyCapacityPerArtisan: 12,
      machineAvailabilityPercent: 94,
      artisanAbsenceRatePercent: 6,
      delayProbabilityPercent: 5,
      materialShortageUnits: 0,
      defectRatePercent: 3,
      deliveryDeadlineDays: 10,
    },
    baselinePlan: { estimatedDays: 9, expectedOutput: 1000, deadlineRisk: 'Low', estimatedProfit: 165000 },
    simulatedResult: {
      estimatedCompletionDate: new Date(Date.now() + 11 * 86400000),
      estimatedDays: 11,
      expectedOutput: 970,
      bottlenecks: ['Single-cluster capacity takes 11 days vs 10-day deadline.'],
      materialRequirements: 1000,
      estimatedExpenses: 276450,
      deadlineRisk: 'High',
      expectedProfit: 160050,
      recommendedActions: ['Distribute 400 overflow garments to Kanchipuram and Madurai clusters.'],
      dailyProgressSeries: [
        { day: 1, baselineCumulative: 120, simulatedCumulative: 98 },
        { day: 3, baselineCumulative: 360, simulatedCumulative: 295 },
        { day: 5, baselineCumulative: 600, simulatedCumulative: 492 },
        { day: 7, baselineCumulative: 840, simulatedCumulative: 690 },
        { day: 10, baselineCumulative: 1000, simulatedCumulative: 910 },
      ],
    },
    engineMode: 'simpy_discrete_event_simulation',
    isDemoData: true,
  });

  const verificationUrl = `${env.corsOrigin}/verify/GF-PASS-DEMO01`;
  const qrDataUrl = await QRCode.toDataURL(verificationUrl);
  await ProductPassport.create({
    passportId: 'GF-PASS-DEMO01',
    clusterId: clusters[0]._id,
    orderId: orders[0]._id,
    productId: products[0]._id,
    productName: orders[0].productName,
    batchNumber: 'BATCH-1000GAR-01',
    quantityInBatch: 100,
    manufacturingVillage: 'Chennimalai, Erode',
    materialsUsed: ['Organic Cotton Yarn 40s', 'Natural Indigo Dye'],
    productionStages: [
      { stage: 'Raw Material Sourcing', completedAt: new Date(Date.now() - 4 * 86400000), status: 'Verified' },
      { stage: 'Handloom Weaving', completedAt: new Date(Date.now() - 2 * 86400000), status: 'Verified' },
      { stage: 'Quality Inspection', completedAt: new Date(), status: 'Passed' },
    ],
    qualityInspectionStatus: 'Passed',
    authenticityHash: crypto.createHash('sha256').update('GF-PASS-DEMO01').digest('hex').slice(0, 24).toUpperCase(),
    consentedArtisanNames: [artisans[0].fullName],
    qrCodeDataUrl: qrDataUrl,
    verificationUrl,
    isDemoData: true,
  });

  // 14. 9 AI Agents + Recommendations + Procurement
  const agentDefs = [
    ['master_coordinator', 'Master Coordinator Agent', 'Coordinates all 8 specialized agents & consolidates insights'],
    ['order_intelligence', 'Order Intelligence Agent', 'Analyzes incoming orders, demand & deadline risks'],
    ['inventory_intelligence', 'Inventory Intelligence Agent', 'Monitors stock thresholds & predicts shortages'],
    ['production_optimization', 'Production Optimization Agent', 'Schedules tasks with OR-Tools without overloading artisans'],
    ['quality_monitoring', 'Quality Monitoring Agent', 'Flags textile defects & recommends human-reviewed rework'],
    ['finance_intelligence', 'Finance Intelligence Agent', 'Audits margins & detects unusual wage/expense patterns'],
    ['waste_management', 'Waste Management Agent', 'Matches scrap material to profitable upcycled products'],
    ['collaboration_agent', 'Collaboration Agent', 'Identifies partner village clusters for overflow orders'],
    ['artisan_assistance', 'Artisan Assistance Agent', 'Tamil & English voice/chat assistant for artisans'],
  ];

  await AiAgent.create(
    agentDefs.map(([agentKey, name, roleDescription]) => ({
      agentKey,
      name,
      roleDescription,
      status: 'idle',
      currentTask: 'Monitoring cluster operations (Demo)',
      lastExecutionTime: new Date(),
      lastConfidence: 0.9,
      executionCount: 12,
      isDemoData: true,
    }))
  );

  await AiRecommendation.create([
    {
      clusterId: clusters[0]._id,
      agentKey: 'inventory_intelligence',
      category: 'inventory',
      title: 'Restock Mulberry Silk Thread & Zari Gold Thread',
      description: 'Current stock is below minimum threshold. Raise procurement quotation request.',
      priority: 'critical',
      confidence: 0.94,
      requiresApproval: true,
      isDemoData: true,
    },
    {
      clusterId: clusters[0]._id,
      agentKey: 'waste_management',
      category: 'waste',
      title: 'Upcycle 35 kg Cotton Scraps into Patchwork Tote Handbags',
      description: 'Estimated additional cluster profit of ₹18,900 using existing tailoring skills.',
      priority: 'medium',
      confidence: 0.88,
      isDemoData: true,
    },
  ]);

  const pr = await ProcurementRequest.create({
    requestNumber: 'PR-2026-DEMO01',
    clusterId: clusters[0]._id,
    rawMaterialId: rawMaterials[2]._id,
    materialName: rawMaterials[2].name,
    requestedQuantity: 150,
    unit: 'kg',
    urgency: 'high',
    status: 'quoted',
    isDemoData: true,
  });

  await SupplierQuotation.create({
    procurementRequestId: pr._id,
    clusterId: clusters[0]._id,
    supplierId: suppliers[1]._id,
    unitPrice: 2450,
    totalPrice: 367500,
    deliveryDays: 3,
    notes: 'Grade-A mulberry yarn ready for dispatch (Demo)',
    isDemoData: true,
  });

  await AgentExecutionLog.create({
    clusterId: clusters[0]._id,
    agentKey: 'master_coordinator',
    agentName: 'Master Coordinator Agent',
    triggerEvent: 'demo_seed_workflow',
    status: 'success',
    summary: 'Coordinated 1,000-garment order across Erode, Kanchipuram, and Madurai clusters.',
    confidence: 0.92,
    operatingMode: 'langgraph_hybrid',
    isDemoData: true,
  });

  // 15. GramaForge AI 2.0 Collections
  const skillDocs = [];
  for (const art of artisans.slice(0, 15)) {
    for (const sk of art.skills) {
      skillDocs.push({
        clusterId: art.clusterId,
        artisanId: art._id,
        skillName: sk,
        proficiencyLevel: art.skillLevel === 'master' ? 'verified_master' : 'verified_intermediate',
        completedUnitsWithSkill: art.totalCompletedUnits,
        avgQualityScore: art.qualityScore,
        verifiedFromWorkHistory: true,
        isDemoData: true,
      });
    }
  }
  await ArtisanSkill.insertMany(skillDocs);

  await MaterialExchangeListing.create([
    {
      listingCode: 'CIR-2026-01',
      sourceClusterId: clusters[0]._id,
      wasteMaterialId: waste1._id,
      materialType: 'cotton_scraps',
      title: 'Grade-A Organic Cotton Cutting Scraps (Erode)',
      dimensions: '20cm × 45cm clean offcuts',
      qualityGrade: 'A',
      availableKg: 25,
      askingPricePerKgInr: 32,
      suitableProducts: ['Upcycled Patchwork Tote Handbags', 'Quilted Trivets'],
      status: 'listed',
      isDemoData: true,
    },
  ]);

  await RiskAssessment.create([
    {
      riskCode: 'RSK-MAT-DEMO01',
      clusterId: clusters[0]._id,
      riskCategory: 'raw_material_shortage',
      severity: 'high',
      riskScore: 78,
      scoringMethod: 'rule_based_score',
      affectedOrderIds: [orders[0]._id],
      supportingEvidence: 'Mulberry Silk Thread and Zari Gold Thread are below minimum stock thresholds.',
      estimatedImpact: 'Potential 2-day delay on finishing batches.',
      recommendedPreventiveAction: 'Approve pending supplier quotation PR-2026-DEMO01.',
      dataSource: 'MongoDB RawMaterial Stock Levels',
      isDemoData: true,
    },
  ]);

  const demoDisruption = await DisruptionEvent.create({
    eventCode: 'DSP-2026-DEMO01',
    clusterId: clusters[0]._id,
    disruptionType: 'machine_breakdown',
    severity: 'high',
    title: 'Jacquard Loom Drive Fault at Erode Shed #2 (Demo)',
    description: '400 garment capacity temporarily offline; Self-Healing Engine activated.',
    lostCapacityUnits: 400,
    durationDays: 3,
    affectedOrderIds: [orders[0]._id],
    estimatedFinancialImpactInr: 74000,
    estimatedDelayDays: 3,
    source: 'demo',
    status: 'plan_generated',
    isDemoData: true,
  });

  await RecoveryPlan.create({
    planCode: 'REC-2026-DEMO01',
    disruptionEventId: demoDisruption._id,
    clusterId: clusters[0]._id,
    strategyType: 'livelihood_friendly',
    rank: 1,
    feasible: true,
    recoveredUnits: 400,
    unrecoveredShortageUnits: 0,
    expectedDelayDays: 0,
    additionalCostInr: 6800,
    livelihoodImpactInr: 60000,
    fairnessScore: 94,
    solverUsed: 'google_ortools_cpsat',
    explanation: 'OR-Tools CP-SAT transferred 200 garments to Kanchipuram and 200 to Madurai within 10-day deadline.',
    tradeOffSummary: 'Preserves ₹60,000 in artisan wages across 3 villages with zero deadline slippage.',
    actions: [
      { actionType: 'transfer_to_cluster', targetClusterId: clusters[1]._id, targetClusterName: clusters[1].name, unitsCovered: 200, distanceKm: 298.4, roadDistanceKm: 382.0, description: 'Transfer 200 units to Kanchipuram Heritage Looms.' },
      { actionType: 'transfer_to_cluster', targetClusterId: clusters[2]._id, targetClusterName: clusters[2].name, unitsCovered: 200, distanceKm: 105.6, roadDistanceKm: 135.2, description: 'Transfer 200 units to Madurai Sungudi Craft Guild.' },
    ],
    approvalStatus: 'pending',
    isDemoData: true,
  });

  await AiDecisionLedger.create({
    decisionId: 'DEC-2026-DEMO01',
    clusterId: clusters[0]._id,
    triggerEvent: 'Disruption DSP-2026-DEMO01 (machine_breakdown)',
    agentName: 'Self-Healing Master Coordinator',
    whatHappened: 'Jacquard Loom Drive Fault reduced Erode capacity by 400 garments.',
    whyIdentified: 'Affected flagship order ORD-2026-1000GAR with ₹74,000 revenue at risk.',
    inputRecordRefs: ['DSP-2026-DEMO01', 'CL-KNC-02', 'CL-MDU-03'],
    optimizationObjective: 'Multi-objective OR-Tools CP-SAT (Fairness + Zero Delay)',
    constraints: ['Verified cluster spare capacity', 'Haversine + road distance', 'Artisan piece-rate preservation'],
    selectedRecommendation: 'livelihood_friendly (REC-2026-DEMO01)',
    explanation: 'Transferred 200 units to Kanchipuram and 200 units to Madurai to meet 10-day deadline.',
    expectedCostInr: 6800,
    expectedProductionImpact: 'Recovers 400/400 disrupted units',
    expectedArtisanIncomeImpact: 'Protects ₹60,000 in artisan wages',
    assumptions: ['Road distance estimated at 1.28x Haversine straight-line distance'],
    remainingRisks: ['Requires administrator approval before execution'],
    requiresHumanApproval: true,
    approvalStatus: 'pending',
    isDemoData: true,
  });

  console.log('[Seed] Successfully seeded 3 clusters, 30 artisans, 10 customers, 5 suppliers, 20 products, 25 materials, 50 orders, 100 tasks, 90d logs, and full 2.0 innovation workflow.');
}

if (require.main === module) {
  connectDB()
    .then(seedAll)
    .then(() => disconnectDB())
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('[Seed Error]', err);
      process.exit(1);
    });
}

module.exports = { seedAll };
