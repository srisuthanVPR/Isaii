const { Artisan, Cluster, Customer, Supplier, Product, User } = require('../models');
const { ApiError, asyncHandler } = require('../middleware/errorHandler');
const { getPagination, sendSuccess } = require('../utils/response');
const { logAudit } = require('../services/auditService');

// ---- Artisans ----
exports.listArtisans = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const filter = {};
  if (req.effectiveClusterId) filter.clusterId = req.effectiveClusterId;
  if (req.user.role === 'artisan') {
    if (!req.artisanProfile) throw new ApiError(403, 'Artisan profile required');
    filter._id = req.artisanProfile._id;
  }
  if (req.query.skill) filter.skills = { $in: [req.query.skill] };
  if (req.query.status) filter.availabilityStatus = req.query.status;

  const [artisans, total] = await Promise.all([
    Artisan.find(filter)
      .populate('clusterId', 'name village code')
      .sort({ fullName: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Artisan.countDocuments(filter),
  ]);

  return sendSuccess(res, artisans, 'Artisans fetched', 200, { page, limit, total });
});

exports.createArtisan = asyncHandler(async (req, res) => {
  const clusterId = req.effectiveClusterId || req.body.clusterId;
  if (!clusterId) throw new ApiError(400, 'Select a cluster for the artisan');
  if (!(await Cluster.exists({ _id: clusterId }))) throw new ApiError(404, 'Artisan cluster was not found');

  const { fullName, email, password, phone, village, skills, skillLevel, wageType, dailyWageRate, pieceRatePerUnit, dailyCapacityUnits } =
    req.body;

  let userId = req.body.userId;
  if (!userId) {
    const user = await User.create({
      name: fullName,
      email,
      password: password || 'Artisan@123',
      phone,
      role: 'artisan',
      clusterId,
      preferredLanguage: 'ta',
    });
    userId = user._id;
  }

  const artisan = await Artisan.create({
    userId,
    clusterId,
    artisanCode: `ART-${Date.now().toString().slice(-6)}`,
    fullName,
    village,
    skills: Array.isArray(skills) ? skills : ['Handloom Weaving'],
    skillLevel: skillLevel || 'intermediate',
    wageType: wageType || 'piece_rate',
    dailyWageRate: dailyWageRate || 550,
    pieceRatePerUnit: pieceRatePerUnit || 150,
    dailyCapacityUnits: dailyCapacityUnits || 12,
  });

  await logAudit({ req, action: 'ARTISAN_CREATED', resourceType: 'Artisan', resourceId: artisan._id, clusterId });
  return sendSuccess(res, artisan, 'Artisan created', 201);
});

exports.updateArtisan = asyncHandler(async (req, res) => {
  const artisan = await Artisan.findById(req.params.id);
  if (!artisan) throw new ApiError(404, 'Artisan not found');

  if (req.user.role === 'artisan' && String(artisan.userId) !== String(req.user._id)) {
    throw new ApiError(403, 'Artisans can only update their own profile');
  }
  if (req.user.role === 'cluster_admin' && String(artisan.clusterId) !== String(req.user.clusterId)) {
    throw new ApiError(403, 'Cross-cluster artisan modification forbidden');
  }

  const allowedFields =
    req.user.role === 'artisan'
      ? ['village', 'preferredLanguage', 'consentDisplayNameOnPassport', 'availabilityStatus']
      : [
          'fullName',
          'village',
          'skills',
          'skillLevel',
          'wageType',
          'dailyWageRate',
          'pieceRatePerUnit',
          'dailyCapacityUnits',
          'availabilityStatus',
          'maxWorkingHoursPerDay',
        ];

  for (const field of allowedFields) {
    if (req.body[field] !== undefined) artisan[field] = req.body[field];
  }
  await artisan.save();
  return sendSuccess(res, artisan, 'Artisan updated');
});

// ---- Customers ----
exports.listCustomers = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const filter = {};
  if (req.user.role === 'customer') {
    if (!req.customerProfile) throw new ApiError(403, 'Customer profile required');
    filter._id = req.customerProfile._id;
  } else if (req.effectiveClusterId) {
    filter.$or = [{ clusterId: req.effectiveClusterId }, { clusterId: null }];
  }

  const [customers, total] = await Promise.all([
    Customer.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Customer.countDocuments(filter),
  ]);
  return sendSuccess(res, customers, 'Customers fetched', 200, { page, limit, total });
});

exports.createCustomer = asyncHandler(async (req, res) => {
  const customer = await Customer.create({
    ...req.body,
    clusterId: req.effectiveClusterId || req.body.clusterId || null,
    customerCode: req.body.customerCode || `CUST-${Date.now().toString().slice(-6)}`,
  });
  return sendSuccess(res, customer, 'Customer created', 201);
});

// ---- Suppliers ----
exports.listSuppliers = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.user.role === 'supplier') {
    if (!req.supplierProfile) throw new ApiError(403, 'Supplier profile required');
    filter._id = req.supplierProfile._id;
  }
  const suppliers = await Supplier.find(filter).sort({ name: 1 }).lean();
  return sendSuccess(res, suppliers);
});

exports.updateSupplierCatalogue = asyncHandler(async (req, res) => {
  const supplier = await Supplier.findById(req.params.id);
  if (!supplier) throw new ApiError(404, 'Supplier not found');
  if (req.user.role === 'supplier' && String(supplier.userId) !== String(req.user._id)) {
    throw new ApiError(403, 'Can only edit your own supplier catalogue');
  }
  if (!Array.isArray(req.body.catalogue)) throw new ApiError(400, 'Provide a catalogue array');
  supplier.catalogue = req.body.catalogue;
  await supplier.save();
  return sendSuccess(res, supplier, 'Supplier catalogue updated');
});

// ---- Products ----
exports.listProducts = asyncHandler(async (req, res) => {
  const filter = { isActive: true };
  if (req.query.clusterId) filter.clusterId = req.query.clusterId;
  if (req.query.category) filter.category = req.query.category;
  if (req.query.search) {
    filter.name = { $regex: req.query.search, $options: 'i' };
  }

  const products = await Product.find(filter)
    .populate('clusterId', 'name village district code')
    .sort({ name: 1 })
    .lean();
  return sendSuccess(res, products);
});

exports.createProduct = asyncHandler(async (req, res) => {
  const clusterId = req.effectiveClusterId || req.body.clusterId;
  if (!clusterId) throw new ApiError(400, 'Select a cluster for the product');
  if (!(await Cluster.exists({ _id: clusterId }))) throw new ApiError(404, 'Product cluster was not found');

  const product = await Product.create({
    ...req.body,
    clusterId,
    sku: req.body.sku || `PRD-${Date.now().toString().slice(-5)}`,
  });
  return sendSuccess(res, product, 'Product created', 201);
});

exports.updateProduct = asyncHandler(async (req, res) => {
  const product = await Product.findById(req.params.id);
  if (!product) throw new ApiError(404, 'Product not found');
  if (req.user.role === 'cluster_admin' && String(product.clusterId) !== String(req.user.clusterId)) {
    throw new ApiError(403, 'Cannot modify another cluster product');
  }

  const allowed = [
    'name',
    'nameTa',
    'category',
    'description',
    'imageUrl',
    'unitPrice',
    'unitCostEstimate',
    'laborRatePerUnit',
    'requiredSkills',
    'billOfMaterials',
    'manufacturingStages',
    'estimatedHoursPerUnit',
    'certificationVerified',
    'certificationBody',
    'isActive',
  ];
  for (const k of allowed) {
    if (req.body[k] !== undefined) product[k] = req.body[k];
  }

  await product.save();
  await logAudit({ req, action: 'PRODUCT_UPDATED', resourceType: 'Product', resourceId: product._id, clusterId: product.clusterId });
  return sendSuccess(res, product, 'Product updated');
});
