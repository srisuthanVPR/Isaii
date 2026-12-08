jest.mock('axios', () => {
  const axios = jest.requireActual('axios');
  return {
    ...axios,
    create(config) {
      const httpAdapter = axios.getAdapter(axios.defaults.adapter);
      return axios.create({
        ...config,
        adapter: (requestConfig) => {
          if (process.env.RUN_LOCAL_AI_INTEGRATION === '1'
            && /^http:\/\/127\.0\.0\.1:\d+$/.test(requestConfig.baseURL)
            && ['/ai/recommend-waste-products', '/ai/digital-twin/crisis'].includes(requestConfig.url)) {
            return httpAdapter(requestConfig);
          }
          return Promise.reject(new axios.AxiosError('AI unavailable in isolated test', 'ECONNREFUSED'));
        },
      });
    },
  };
});

const { randomUUID } = require('node:crypto');
const request = require('supertest');
const mongoose = require('mongoose');
const { app, io } = require('../server');
const { connectDB, disconnectDB } = require('../config/db');
const { seedAll } = require('../seeds/seedData');
const {
  Cluster,
  Order,
  RawMaterial,
  Product,
  Customer,
  Artisan,
  Supplier,
  CollaborationRequest,
} = require('../models');

const testDatabase = 'gramaforge_test_' + randomUUID().replace(/-/g, '');
let superAdminToken;
let erodeAdminToken;
let kanchiAdminToken;
let artisan1Token;
let customer1Token;
let supplier1Token;

beforeAll(async () => {
  const testUri = process.env.MONGO_TEST_URI;
  if (!testUri) throw new Error('Run npm test to configure the isolated MongoDB instance.');
  await connectDB(testUri, { dbName: testDatabase });
  if (mongoose.connection.name !== testDatabase) throw new Error('Incorrect test database');
  await seedAll();

  const loginAs = async (email) => {
    const res = await request(app).post('/api/auth/login').send({ email, password: 'Demo@123' });
    expect(res.status).toBe(200);
    return res.body.data.token;
  };

  superAdminToken = await loginAs('superadmin@gramaforge.demo');
  erodeAdminToken = await loginAs('admin.erode@gramaforge.demo');
  kanchiAdminToken = await loginAs('admin.kanchi@gramaforge.demo');
  artisan1Token = await loginAs('artisan1@gramaforge.demo');
  customer1Token = await loginAs('customer1@gramaforge.demo');
  supplier1Token = await loginAs('supplier1@gramaforge.demo');
}, 60000);

afterAll(async () => {
  try {
    await io.close();
    if (mongoose.connection.readyState === 1 && mongoose.connection.name === testDatabase) {
      await mongoose.connection.dropDatabase();
    }
  } finally {
    await disconnectDB();
  }
});

describe('GramaForge AI ERP End-to-End & Security Tests', () => {
  test.each(['/api/artisans', '/api/products', '/api/inventory'])('Cluster-scoped creation validates the selected cluster at %s', async (route) => {
    const auth = { Authorization: 'Bearer ' + superAdminToken };
    await request(app).post(route).set(auth).send({}).expect(400);
    await request(app).post(route).set(auth).send({ clusterId: String(new mongoose.Types.ObjectId()) }).expect(404);
  });
  test('Suppliers can read and update their own catalogue and malformed updates leave it intact', async () => {
    const auth = { Authorization: 'Bearer ' + supplier1Token };
    const list = await request(app).get('/api/suppliers').set(auth).expect(200);
    expect(list.body.data).toHaveLength(1);
    const [own] = list.body.data;
    const other = await Supplier.findOne({ _id: { $ne: own._id } });
    const route = '/api/suppliers/' + own._id + '/catalogue';
    await request(app).put(route).set(auth).send({ catalogue: {} }).expect(400);
    await request(app).put('/api/suppliers/' + other._id + '/catalogue').set(auth).send({ catalogue: [] }).expect(403);
    const catalogue = [...own.catalogue, { materialName: 'Catalogue regression fixture', unitPrice: 25 }];
    await request(app).put(route).set(auth).send({ catalogue }).expect(200);
    const saved = await request(app).get('/api/suppliers').set(auth).expect(200);
    expect(saved.body.data[0].catalogue.at(-1)).toMatchObject(catalogue.at(-1));
    expect(saved.body.data[0].catalogue).toHaveLength(catalogue.length);
    await request(app).put(route).set(auth).send({ catalogue: own.catalogue }).expect(200);
  });
  test('Order demand forecast requires administrative access and keeps cluster history scoped', async () => {
    const path = '/api/analytics/demand-forecast';
    const get = (token) => request(app).get(path).set('Authorization', 'Bearer ' + token);
    expect((await get(customer1Token)).status).toBe(403);
    const isolated = await get(kanchiAdminToken).query({ clusterId: String((await Cluster.findOne({ code: 'CL-ERD-01' }))._id) });
    expect(isolated.status).toBe(403);
    const emptyClusterId = String(new mongoose.Types.ObjectId());
    const result = await get(superAdminToken).query({ clusterId: emptyClusterId });
    expect(result.status).toBe(200);
    expect(result.body.data).toMatchObject({ history: [], status: 'insufficient_history', forecast: [] });
  });

  test('Notification read access follows the same ownership rules as notification listing', async () => {
    const { Notification, User } = require('../models');
    const recipient = await User.findOne({ email: 'admin.kanchi@gramaforge.demo' });
    const notification = await Notification.create({
      userId: recipient._id, clusterId: recipient.clusterId, targetRole: 'cluster_admin',
      title: 'Private sample notification', message: 'Tenant authorization regression check',
    });
    const url = '/api/notifications/' + notification.id + '/read';
    const mark = (token) => request(app).patch(url).set('Authorization', 'Bearer ' + token);
    expect((await mark(erodeAdminToken)).status).toBe(404);
    expect((await Notification.findById(notification.id)).isRead).toBe(false);
    expect((await mark(kanchiAdminToken)).body.data.isRead).toBe(true);
  });

  test('User directory search treats text literally and respects cluster permissions', async () => {
    const requestUsers = (token, query) => request(app).get('/api/users')
      .set('Authorization', 'Bearer ' + token).query(query);
    const search = await requestUsers(superAdminToken, { search: 'admin.kanchi@' });
    expect(search.status).toBe(200);
    expect(search.body.data.map((account) => account.email)).toEqual(['admin.kanchi@gramaforge.demo']);
    const scoped = await requestUsers(erodeAdminToken, { search: 'admin.kanchi@' });
    expect(scoped.body.data).toEqual([]);
    const literal = await requestUsers(superAdminToken, { search: '.*' });
    expect(literal.body.data).toEqual([]);
    expect((await requestUsers(customer1Token, {})).status).toBe(403);
  });

  test('Public registration and AI credentials cannot grant backend administrator access', async () => {
    const signup = await request(app).post('/api/auth/register').send({
      name: 'Unauthorised Admin',
      email: 'unauthorised-admin@example.test',
      password: 'Demo@123',
      role: 'cluster_admin',
    });
    expect(signup.status).toBe(400);

    const aiClientKey = require('../config/env').aiServiceApiKey;
    const access = await request(app).get('/api/orders')
      .set('X-AI-Service-Key', aiClientKey || 'not-a-session-token');
    expect(access.status).toBe(401);
  });

  test('Waste recording validates references and weights and preserves a record when AI is unavailable', async () => {
    const { WasteMaterial } = require('../models');
    const env = require('../config/env');
    const originalKey = env.aiServiceApiKey;
    env.aiServiceApiKey = null;
    try {
      const erode = await Cluster.findOne({ code: 'CL-ERD-01' });
      const kanchi = await Cluster.findOne({ code: 'CL-KNC-02' });
      const otherOrder = await Order.findOne({ clusterId: kanchi._id });
      const payload = { materialType: 'cotton_scraps', quantityKg: 4.5, reusableKg: 3.25 };
      const post = (token, fields, query = '') => request(app).post('/api/waste' + query)
        .set('Authorization', 'Bearer ' + token).send(fields);
      const before = await WasteMaterial.countDocuments();
      expect((await post(superAdminToken, payload)).body.message).toMatch(/select a cluster/i);
      expect((await post(superAdminToken, { ...payload, clusterId: 'invalid' })).status).toBe(400);
      expect((await post(superAdminToken, { ...payload, clusterId: String(new mongoose.Types.ObjectId()) })).status).toBe(404);
      expect((await post(erodeAdminToken, { ...payload, materialType: undefined })).status).toBe(400);
      expect((await post(erodeAdminToken, { ...payload, quantityKg: true })).status).toBe(400);
      expect((await post(erodeAdminToken, { ...payload, reusableKg: 5 })).status).toBe(400);
      expect((await post(erodeAdminToken, { ...payload, sourceOrderId: String(otherOrder._id) })).status).toBe(404);
      expect((await post(erodeAdminToken, { ...payload, clusterId: String(kanchi._id) }, '?clusterId=' + erode.id)).status).toBe(403);
      expect((await post(artisan1Token, payload)).status).toBe(403);
      expect(await WasteMaterial.countDocuments()).toBe(before);

      const saved = await post(superAdminToken, { ...payload, clusterId: erode.id });
      expect(saved.status).toBe(201);
      expect(saved.body.data).toMatchObject({
        waste: { clusterId: erode.id, quantityKg: 4.5, reusableKg: 3.25 },
        recommendations: [],
        recommendationStatus: 'unavailable',
      });
      const zero = await post(erodeAdminToken, { ...payload, reusableKg: 0 });
      expect(zero.status).toBe(201);
      expect(zero.body.data.recommendationStatus).toBe('none');
      expect(zero.body.data.waste.wasteCode).not.toBe(saved.body.data.waste.wasteCode);

      await WasteMaterial.findByIdAndUpdate(saved.body.data.waste._id, { utilizedKg: 1 });
      const list = await request(app).get('/api/waste').set('Authorization', 'Bearer ' + superAdminToken);
      expect(list.status).toBe(200);
      const availableKg = list.body.data.materials.filter((waste) => waste.status === 'available')
        .reduce((sum, waste) => sum + Math.max(0, waste.reusableKg - waste.utilizedKg), 0);
      expect(list.body.data.summary.totalAvailableWasteKg).toBeCloseTo(availableKg);
      expect(list.body.data.materials.some((waste) => waste._id === saved.body.data.waste._id)).toBe(true);
    } finally {
      env.aiServiceApiKey = originalKey;
    }
  });

  test('Quality photographs survive serverless requests and remain protected by report scope', async () => {
    const env = require('../config/env');
    const { ProductionTask } = require('../models');
    const originalVercel = env.isVercel;
    const originalKey = env.aiServiceApiKey;
    env.isVercel = true;
    env.aiServiceApiKey = null;
    try {
      const task = await ProductionTask.findOne({ artisanId: { $ne: null } });
      const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aAdkAAAAASUVORK5CYII=', 'base64');
      const auth = 'Bearer ' + superAdminToken;
      const inspect = await request(app).post('/api/quality/inspect').set('Authorization', auth)
        .field('taskId', task.id).attach('image', png, { filename: 'inspection.png', contentType: 'image/png' });
      expect(inspect.status).toBe(201);
      const report = inspect.body.data.report;
      expect(report.approvedUnits).toBe(0);
      expect(report.inspectionImage).toBeUndefined();
      expect((await request(app).get(report.imageUrl)).status).toBe(401);
      expect((await request(app).get(report.imageUrl).set('Authorization', 'Bearer ' + customer1Token)).status).toBe(403);
      const image = await request(app).get(report.imageUrl).set('Authorization', auth);
      expect(image.status).toBe(200);
      expect(image.body).toEqual(png);
      const repairUrl = '/api/quality/' + report._id + '/post-repair';
      const missing = await request(app).post(repairUrl).set('Authorization', auth).send({});
      expect(missing.status).toBe(400);
      const repair = await request(app).post(repairUrl).set('Authorization', auth)
        .attach('image', png, { filename: 'repair.png', contentType: 'image/png' });
      expect(repair.status).toBe(200);
      expect(repair.body.data.report.repairImage).toBeUndefined();
      const repaired = await request(app).get(repair.body.data.report.postRepairImageUrl).set('Authorization', auth);
      expect(repaired.body).toEqual(png);
    } finally {
      env.isVercel = originalVercel;
      env.aiServiceApiKey = originalKey;
    }
  });

  test('Crisis simulations let super admins select a cluster and preserve cluster-admin isolation', async () => {
    const cluster = await Cluster.findOne({ code: 'CL-KNC-02' });
    const url = '/api/digital-twin/crisis';
    const post = (token, body) => request(app).post(url).set('Authorization', 'Bearer ' + token).send(body);

    expect((await post(superAdminToken, {})).status).toBe(400);
    expect((await post(superAdminToken, { clusterId: 'invalid' })).status).toBe(400);
    expect((await post(superAdminToken, { clusterId: String(new mongoose.Types.ObjectId()) })).status).toBe(404);
    expect((await post(erodeAdminToken, { clusterId: cluster.id })).status).toBe(403);

    const result = await post(superAdminToken, { clusterId: cluster.id, orderDemandUnits: 1000 });
    expect(result.status).toBe(201);
    expect(result.body.data).toMatchObject({ clusterId: cluster.id, isIsolatedSimulation: true });
    if (process.env.RUN_LOCAL_AI_INTEGRATION === '1') {
      expect(result.body.data.engineMode).toBe('simpy_ortools_isolated');
    }
    const history = await request(app).get(url).query({ clusterId: cluster.id })
      .set('Authorization', 'Bearer ' + superAdminToken);
    expect(history.body.data.some((scenario) => scenario._id === result.body.data._id)).toBe(true);
    expect(history.body.data.every((scenario) => scenario.clusterId === cluster.id)).toBe(true);
  });

  test('Super Admin optimization selects a cluster and reservations infer the order cluster', async () => {
    const cluster = await Cluster.findOne({ code: 'CL-KNC-02' });
    const auth = (token, path, body) => request(app).post(path).set('Authorization', 'Bearer ' + token).send(body);
    const optimize = '/api/production/optimize';
    expect((await auth(superAdminToken, optimize, {})).status).toBe(400);
    expect((await auth(superAdminToken, optimize, { clusterId: String(new mongoose.Types.ObjectId()) })).status).toBe(404);
    expect((await auth(erodeAdminToken, optimize, { clusterId: cluster.id })).status).toBe(403);
    expect((await auth(superAdminToken, optimize, { clusterId: cluster.id })).status).toBe(200);

    const order = await Order.findOne({ clusterId: cluster._id });
    const material = await RawMaterial.findOne({ clusterId: cluster._id });
    const reserve = '/api/inventory/reserve';
    const body = { orderId: order.id, rawMaterialId: material.id, quantity: 1 };
    expect((await auth(erodeAdminToken, reserve, body)).status).toBe(404);
    const response = await auth(superAdminToken, reserve, body);
    expect(response.status).toBe(201);
    expect(response.body.data.clusterId).toBe(cluster.id);
  });

  test('Super Admin quotations and production tasks resolve their cluster without weakening tenant checks', async () => {
    const cluster = await Cluster.findOne({ code: 'CL-KNC-02' });
    const quote = (body) => request(app).post('/api/quotations/simulate')
      .set('Authorization', 'Bearer ' + superAdminToken).send(body);
    expect((await quote({})).status).toBe(400);
    expect((await quote({ clusterId: String(new mongoose.Types.ObjectId()) })).status).toBe(404);
    const createdQuote = await quote({ clusterId: cluster.id, productName: 'QA sample' });
    expect(createdQuote.status).toBe(201);
    expect(createdQuote.body.data.clusterId).toBe(cluster.id);

    const order = await Order.findOne({ clusterId: cluster._id });
    const fields = { orderId: String(order._id), productId: String(order.productId),
      title: 'QA production task', targetQuantity: 8, deadline: new Date(Date.now() + 86400000).toISOString() };
    const task = (token, body) => request(app).post('/api/production/tasks')
      .set('Authorization', 'Bearer ' + token).send(body);
    expect((await task(erodeAdminToken, fields)).status).toBe(404);
    expect((await task(superAdminToken, { ...fields, productId: String(new mongoose.Types.ObjectId()) })).status).toBe(400);
    const createdTask = await task(superAdminToken, fields);
    expect(createdTask.status).toBe(201);
    expect(createdTask.body.data.clusterId).toBe(cluster.id);
  });

  test('Digital twin accepts an explicit cluster and never produces stock from zero materials', async () => {
    const env = require('../config/env');
    const originalKey = env.aiServiceApiKey;
    env.aiServiceApiKey = null;
    try {
      const cluster = await Cluster.findOne();
      const post = (fields) => request(app).post('/api/simulation/digital-twin')
        .set('Authorization', 'Bearer ' + superAdminToken).send(fields);
      expect((await post({})).status).toBe(400);
      expect((await post({ clusterId: cluster.id, deliveryDeadlineDays: 0 })).status).toBe(400);
      const result = await post({ clusterId: cluster.id, availableMaterialUnits: 0 });
      expect(result.status).toBe(201);
      expect(result.body.data.simulatedResult).toMatchObject({ expectedOutput: 0, deadlineRisk: 'High' });
    } finally {
      env.aiServiceApiKey = originalKey;
    }
  });

  test('Dashboard and action centre enforce admin permissions and remain available to cluster admins', async () => {
    for (const path of ['dashboard', 'action-centre']) {
      const url = '/api/analytics/' + path;
      expect((await request(app).get(url).set('Authorization', 'Bearer ' + customer1Token)).status).toBe(403);
      expect((await request(app).get(url).set('Authorization', 'Bearer ' + erodeAdminToken)).status).toBe(200);
    }
  });

  test('Quality reports use approved units and exclude repaired batches from first-pass yield', async () => {
    const { QualityReport } = require('../models');
    const cluster = await Cluster.findOne({ code: 'CL-ERD-01' });
    const approved = await QualityReport.findOne({ clusterId: cluster._id, humanDecision: 'approved', postRepairImageUrl: '' });
    expect(approved).not.toBeNull();
    const auth = 'Bearer ' + erodeAdminToken;
    const before = await request(app).get('/api/reports/summary').set('Authorization', auth);
    expect(before.status).toBe(200);
    const prior = before.body.data.qualitySummary;
    expect(prior.passedUnits).toBeGreaterThan(0);
    await QualityReport.findByIdAndUpdate(approved._id, { postRepairImageUrl: '/uploads/repaired-test.png' });
    try {
      const after = await request(app).get('/api/reports/summary').set('Authorization', auth);
      expect(after.body.data.qualitySummary.passedUnits).toBe(prior.passedUnits);
      expect(after.body.data.qualitySummary.firstPassYieldPercent).toBeLessThan(prior.firstPassYieldPercent);
    } finally {
      await QualityReport.findByIdAndUpdate(approved._id, { postRepairImageUrl: '' });
    }
  });

  test('Procurement infers the material cluster and rejects cross-cluster or premature writes', async () => {
    const { Supplier } = require('../models');
    const kanchi = await Cluster.findOne({ code: 'CL-KNC-02' });
    const material = await RawMaterial.findOne({ clusterId: kanchi._id });
    const supplier = await Supplier.findOne();
    const auth = 'Bearer ' + superAdminToken;
    const created = await request(app).post('/api/procurement').set('Authorization', auth)
      .send({ rawMaterialId: material.id, requestedQuantity: 5 });
    expect(created.status).toBe(201);
    expect(created.body.data.clusterId).toBe(kanchi.id);
    const url = '/api/procurement/' + created.body.data._id;
    expect((await request(app).post(url + '/quotations').set('Authorization', 'Bearer ' + erodeAdminToken)
      .send({ supplierId: supplier.id, unitPrice: 20 })).status).toBe(404);
    expect((await request(app).patch(url + '/delivery').set('Authorization', auth).send({ status: 'delivered' })).status).toBe(409);
    const quote = await request(app).post(url + '/quotations').set('Authorization', auth)
      .send({ supplierId: supplier.id, unitPrice: 20 });
    expect(quote.status).toBe(201);
    expect((await request(app).post('/api/procurement/quotations/' + quote.body.data._id + '/approve')
      .set('Authorization', auth)).status).toBe(200);
    for (let i = 0; i < 2; i += 1) {
      expect((await request(app).patch(url + '/delivery').set('Authorization', auth).send({ status: 'delivered' })).status).toBe(200);
    }
    expect((await RawMaterial.findById(material.id)).stockQuantity).toBe(material.stockQuantity + 5);
  });

  test('Malformed JSON responses omit request contents', async () => {
    const response = await request(app).post('/api/auth/login').type('json').send('{"sensitive_marker": x}');
    expect(response.status).toBe(400);
    expect(response.body.message).toBe('Request body contains invalid JSON');
    expect(response.text).not.toContain('sensitive_marker');
  });

  test('Super admins can record movements and issue reservations using the selected resource ID', async () => {
    const cluster = await Cluster.findOne({ code: 'CL-ERD-01' });
    const material = await RawMaterial.findOne({ clusterId: cluster._id, stockQuantity: { $gte: 10 } });
    const order = await Order.findOne({ clusterId: cluster._id });
    const auth = 'Bearer ' + superAdminToken;
    const move = await request(app).post('/api/inventory/movements').set('Authorization', auth)
      .send({ rawMaterialId: material.id, type: 'stock_in', quantity: 3 });
    expect(move.status).toBe(200);
    const reserve = await request(app).post('/api/inventory/reserve').set('Authorization', auth)
      .send({ clusterId: cluster.id, orderId: order.id, rawMaterialId: material.id, quantity: 2 });
    expect(reserve.status).toBe(201);
    const issue = await request(app).post('/api/inventory/issue').set('Authorization', auth)
      .send({ reservationId: reserve.body.data._id, quantity: 1 });
    expect(issue.status).toBe(200);
  });

  test('Agent execution records recommendations under cluster administrator scope', async () => {
    const auth = 'Bearer ' + erodeAdminToken;
    const denied = await request(app).post('/api/agents/execute').set('Authorization', 'Bearer ' + customer1Token).send({});
    expect(denied.status).toBe(403);
    const run = await request(app).post('/api/agents/execute').set('Authorization', auth).send({ triggerEvent: 'integration_review' });
    expect(run.status).toBe(200);
    expect(run.body.data.operatingMode).toBe('backend_rule_based_fallback');
    expect(run.body.data.results.length).toBeGreaterThan(0);
    const { AiRecommendation } = require('../models');
    const cluster = await Cluster.findOne({ code: 'CL-ERD-01' });
    expect(run.body.data.recommendations.length).toBeGreaterThan(0);
    const recommendationIds = run.body.data.recommendations.map(({ _id }) => _id);
    const persisted = await AiRecommendation.find({ _id: { $in: recommendationIds } });
    expect(persisted).toHaveLength(recommendationIds.length);
    expect(persisted.every((recommendation) => recommendation.clusterId.equals(cluster._id))).toBe(true);
    const overview = await request(app).get('/api/agents').set('Authorization', auth);
    expect(overview.status).toBe(200);
    expect(overview.body.data.logs.some((log) => log.triggerEvent === 'integration_review')).toBe(true);
  });

  const liveAiTest = process.env.RUN_LOCAL_AI_INTEGRATION === '1' ? test : test.skip;
  liveAiTest('Express records waste and persists recommendations returned by the authenticated FastAPI service', async () => {
    const { WasteRecommendation } = require('../models');
    const result = await request(app).post('/api/waste').set('Authorization', 'Bearer ' + erodeAdminToken)
      .send({ materialType: 'wood_scraps', quantityKg: 1, reusableKg: 0.61 });
    expect(result.status).toBe(201);
    expect(result.body.data.recommendationSource).toBe('python_ai_microservice');
    const saved = await WasteRecommendation.findOne({ wasteMaterialId: result.body.data.waste._id });
    expect(saved).toMatchObject({ producibleQuantity: 2, wasteReductionKg: 0.5 });
  });

  test('Quality inspections enforce cluster scope and image format', async () => {
    const kanchi = await Cluster.findOne({ code: 'CL-KNC-02' }).lean();
    const task = await require('../models').ProductionTask.findOne({ clusterId: kanchi._id }).lean();
    const crossCluster = await request(app).post('/api/quality/inspect')
      .set('Authorization', 'Bearer ' + erodeAdminToken)
      .send({ taskId: String(task._id) });
    expect(crossCluster.status).toBe(404);

    const upload = await request(app).post('/api/quality/inspect')
      .set('Authorization', 'Bearer ' + erodeAdminToken)
      .attach('image', Buffer.from('test content'), { filename: 'inspection.png', contentType: 'image/png' });
    expect(upload.status).toBe(400);
  });

  test('1. Authentication & Role-Based Access Control', async () => {
    const unauth = await request(app).get('/api/orders');
    expect(unauth.status).toBe(401);

    const artisanOrders = await request(app)
      .get('/api/orders')
      .set('Authorization', `Bearer ${artisan1Token}`);
    expect(artisanOrders.status).toBe(403);

    const customerInventory = await request(app)
      .get('/api/inventory')
      .set('Authorization', `Bearer ${customer1Token}`);
    expect(customerInventory.status).toBe(403);
  });

  test('2. Cross-Cluster Tenant Data Isolation', async () => {
    const kanchiCluster = await Cluster.findOne({ code: 'CL-KNC-02' }).lean();
    const crossClusterRead = await request(app)
      .get(`/api/orders?clusterId=${kanchiCluster._id}`)
      .set('Authorization', `Bearer ${erodeAdminToken}`);
    expect(crossClusterRead.status).toBe(403);

    const kanchiOrder = await Order.findOne({ clusterId: kanchiCluster._id }).lean();
    const crossClusterStatus = await request(app)
      .patch(`/api/orders/${kanchiOrder._id}/status`)
      .set('Authorization', `Bearer ${erodeAdminToken}`)
      .send({ status: 'Confirmed' });
    expect(crossClusterStatus.status).toBe(403);

    const erodeCluster = await Cluster.findOne({ code: 'CL-ERD-01' }).lean();
    const material = await RawMaterial.findOne({ clusterId: erodeCluster._id }).lean();
    const reservation = await request(app)
      .post('/api/inventory/reserve')
      .set('Authorization', 'Bearer ' + erodeAdminToken)
      .send({ orderId: String(kanchiOrder._id), rawMaterialId: String(material._id), quantity: 1 });
    expect(reservation.status).toBe(404);
    const updated = await RawMaterial.findById(material._id).lean();
    expect(updated.reservedQuantity).toBe(material.reservedQuantity);
  });

  test('3. Order Creation & Lifecycle History', async () => {
    const product = await Product.findOne().lean();
    const customer = await Customer.findOne().lean();
    const res = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${erodeAdminToken}`)
      .send({
        customerId: String(customer._id),
        productId: String(product._id),
        quantity: 60,
        deliveryDeadline: new Date(Date.now() + 10 * 86400000).toISOString(),
        priority: 'high',
      });
    expect(res.status).toBe(201);
    expect(res.body.data.status).toBe('Pending');
    expect(res.body.data.statusHistory.length).toBe(1);

    const update = await request(app)
      .patch(`/api/orders/${res.body.data._id}/status`)
      .set('Authorization', `Bearer ${erodeAdminToken}`)
      .send({ status: 'Confirmed' });
    expect(update.status).toBe(200);
    expect(update.body.data.statusHistory.length).toBe(2);
  });

  test('4. Inventory Deduction, Negative Stock Prevention & Duplicate Guard', async () => {
    const erodeCluster = await Cluster.findOne({ code: 'CL-ERD-01' }).lean();
    const material = await RawMaterial.findOne({ clusterId: erodeCluster._id }).lean();
    const refKey = `unique-deduct-${Date.now()}`;

    const okMove = await request(app)
      .post('/api/inventory/movements')
      .set('Authorization', `Bearer ${erodeAdminToken}`)
      .send({ rawMaterialId: String(material._id), type: 'stock_out', quantity: 5, referenceKey: refKey });
    expect(okMove.status).toBe(200);

    // Duplicate prevention
    const dupMove = await request(app)
      .post('/api/inventory/movements')
      .set('Authorization', `Bearer ${erodeAdminToken}`)
      .send({ rawMaterialId: String(material._id), type: 'stock_out', quantity: 5, referenceKey: refKey });
    expect(dupMove.status).toBe(409);

    // Negative stock prevention
    const overMove = await request(app)
      .post('/api/inventory/movements')
      .set('Authorization', `Bearer ${erodeAdminToken}`)
      .send({ rawMaterialId: String(material._id), type: 'stock_out', quantity: 999999 });
    expect(overMove.status).toBe(400);
  });

  test('Concurrent inventory receipts preserve balances and deductions protect reservations', async () => {
    const cluster = await Cluster.findOne({ code: 'CL-ERD-01' }).lean();
    const material = await RawMaterial.findOne({ clusterId: cluster._id }).lean();
    await RawMaterial.updateOne({ _id: material._id }, { stockQuantity: 20, reservedQuantity: 15 });

    const move = (type, quantity) => request(app)
      .post('/api/inventory/movements')
      .set('Authorization', 'Bearer ' + erodeAdminToken)
      .send({ rawMaterialId: String(material._id), type, quantity });

    const receipts = await Promise.all([move('stock_in', 5), move('stock_in', 10)]);
    expect(receipts.map((res) => res.status)).toEqual([200, 200]);
    const transactions = receipts.map((res) => res.body.data.transaction)
      .sort((left, right) => left.previousStock - right.previousStock);
    expect(transactions[0].previousStock).toBe(20);
    expect(transactions[1].previousStock).toBe(transactions[0].newStock);
    expect(transactions[1].newStock).toBe(35);

    expect((await move('stock_out', 21)).status).toBe(400);
    expect((await move('damaged', 21)).status).toBe(400);
    expect((await move('adjustment', 14)).status).toBe(400);
    expect((await move('stock_out', 20)).status).toBe(200);
    const updated = await RawMaterial.findById(material._id).lean();
    expect(updated.stockQuantity).toBe(15);
    expect(updated.reservedQuantity).toBe(15);
  });

  test('5. Material Reservation for Order', async () => {
    const erodeCluster = await Cluster.findOne({ code: 'CL-ERD-01' }).lean();
    const material = await RawMaterial.findOne({ clusterId: erodeCluster._id, stockQuantity: { $gt: 200 } }).lean();
    const order = await Order.findOne({ clusterId: erodeCluster._id }).lean();

    const res = await request(app)
      .post('/api/inventory/reserve')
      .set('Authorization', `Bearer ${erodeAdminToken}`)
      .send({ orderId: String(order._id), rawMaterialId: String(material._id), quantity: 25 });
    expect(res.status).toBe(201);
    expect(res.body.data.reservedQuantity).toBe(25);
  });

  test('6. Production Optimization & Deterministic Wage Calculation (20 × ₹150 = ₹3000)', async () => {
    const opt = await request(app)
      .post('/api/production/optimize')
      .set('Authorization', `Bearer ${erodeAdminToken}`)
      .send({});
    expect(opt.status).toBe(200);
    expect(Array.isArray(opt.body.data.assignments)).toBe(true);

    const erodeCluster = await Cluster.findOne({ code: 'CL-ERD-01' }).lean();
    const artisan = await Artisan.findOne({ clusterId: erodeCluster._id, wageType: 'piece_rate' }).lean();
    const pay = await request(app)
      .post('/api/payments/calculate')
      .set('Authorization', `Bearer ${erodeAdminToken}`)
      .send({ artisanId: String(artisan._id), approvedUnitsOverride: 20 });
    expect(pay.status).toBe(201);
    expect(pay.body.data.baseWageAmount).toBe(20 * artisan.pieceRatePerUnit);
    expect(pay.body.data.totalAmount).toBe(pay.body.data.baseWageAmount + pay.body.data.overtimeAmount);
    expect(pay.body.data.status).toBe('pending_approval');

    const approve = await request(app)
      .patch(`/api/payments/${pay.body.data._id}/approve`)
      .set('Authorization', `Bearer ${erodeAdminToken}`)
      .send({ action: 'pay' });
    expect(approve.status).toBe(200);
    expect(approve.body.data.status).toBe('paid');
  });

  test('7. Collaboration Approval & 1,000-Garment Flagship Distribution', async () => {
    const flagship = await CollaborationRequest.findOne({ requestNumber: 'COL-2026-DEMO01' }).lean();
    expect(flagship).toBeTruthy();
    expect(flagship.totalOrderQuantity).toBe(1000);
    expect(flagship.leadClusterCapacity + flagship.overflowQuantity).toBe(1000);

    const list = await request(app)
      .get('/api/collaboration')
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(list.status).toBe(200);
    expect(list.body.data.length).toBeGreaterThanOrEqual(1);
  });

  test('Production writes and offline logs enforce the assigned artisan and cluster', async () => {
    const { ProductionTask } = require('../models');
    const cluster = await Cluster.findOne({ code: 'CL-KNC-02' });
    const task = await ProductionTask.findOne({ clusterId: cluster._id, artisanId: { $ne: null } });
    const previous = task.completedQuantity;
    const send = (url, token, body) => request(app).post(url).set('Authorization', 'Bearer ' + token).send(body);
    expect((await send('/api/production/logs', erodeAdminToken, { taskId: task.id, unitsProduced: 1 })).status).toBe(403);
    expect((await send('/api/sync/batch', customer1Token, { operations: [] })).status).toBe(403);
    const result = await send('/api/sync/batch', artisan1Token, {
      operations: [{ type: 'production_log', idempotencyKey: randomUUID(), payload: { taskId: task.id, unitsProduced: 1 } }],
    });
    expect(result.body.data.results[0]).toMatchObject({ status: 'error', message: 'Assigned task not found' });
    expect((await ProductionTask.findById(task.id)).completedQuantity).toBe(previous);
  });

  test('8. Offline Sync Batch Idempotency & Attendance Tracking', async () => {
    const key = `offline-att-${Date.now()}`;
    const batch1 = await request(app)
      .post('/api/sync/batch')
      .set('Authorization', `Bearer ${artisan1Token}`)
      .send({
        operations: [
          {
            idempotencyKey: key,
            type: 'attendance',
            payload: { date: '2026-12-10', status: 'present' },
          },
        ],
      });
    expect(batch1.status).toBe(200);
    expect(batch1.body.data.results[0].status).toBe('synced');

    // Replay same key -> must deduplicate!
    const batch2 = await request(app)
      .post('/api/sync/batch')
      .set('Authorization', `Bearer ${artisan1Token}`)
      .send({
        operations: [
          {
            idempotencyKey: key,
            type: 'attendance',
            payload: { date: '2026-12-10', status: 'present' },
          },
        ],
      });
    expect(batch2.status).toBe(200);
    expect(batch2.body.data.results[0].status).toBe('deduplicated');
  });

  test('9. Public Product QR Verification (No Confidential ERP Leakage)', async () => {
    const res = await request(app).get('/api/passports/verify/GF-PASS-DEMO01');
    expect(res.status).toBe(200);
    expect(res.body.data.passportId).toBe('GF-PASS-DEMO01');
    expect(res.body.data.manufacturingVillage).toContain('Erode');
    expect(res.body.data.customerId).toBeUndefined();
    expect(res.body.data.totalAmount).toBeUndefined();
  });

  test('10. Self-Healing Engine: Report, Generate 3 Plans, Approval Gate & Idempotent Execution', async () => {
    const erodeCluster = await Cluster.findOne({ code: 'CL-ERD-01' }).lean();
    const rep = await request(app)
      .post('/api/disruptions/report')
      .set('Authorization', `Bearer ${erodeAdminToken}`)
      .send({
        clusterId: String(erodeCluster._id),
        disruptionType: 'machine_breakdown',
        title: 'Test Loom Breakdown',
        lostCapacityUnits: 300,
        durationDays: 2,
      });
    expect(rep.status).toBe(201);

    const gen = await request(app)
      .post('/api/recovery/generate')
      .set('Authorization', `Bearer ${erodeAdminToken}`)
      .send({ disruptionEventId: rep.body.data._id, priority: 'livelihood' });
    expect(gen.status).toBe(200);
    expect(gen.body.data.plans.length).toBe(3);

    const planId = gen.body.data.plans[0]._id;
    // Must reject execution before admin approval
    const unapprovedExec = await request(app)
      .post(`/api/recovery/${planId}/execute`)
      .set('Authorization', `Bearer ${erodeAdminToken}`)
      .send({ idempotencyKey: `key-${planId}` });
    expect(unapprovedExec.status).toBe(400);

    const appRes = await request(app)
      .post(`/api/recovery/${planId}/approve`)
      .set('Authorization', `Bearer ${erodeAdminToken}`)
      .send({ decision: 'approved' });
    expect(appRes.status).toBe(200);

    const exec1 = await request(app)
      .post(`/api/recovery/${planId}/execute`)
      .set('Authorization', `Bearer ${erodeAdminToken}`)
      .send({ idempotencyKey: `key-${planId}` });
    expect(exec1.status).toBe(200);

    // Idempotent duplicate execution replay
    const exec2 = await request(app)
      .post(`/api/recovery/${planId}/execute`)
      .set('Authorization', `Bearer ${erodeAdminToken}`)
      .send({ idempotencyKey: `key-${planId}` });
    expect(exec2.status).toBe(200);
    expect(exec2.body.message).toContain('idempotent');
  });

  test('11. Swarm Network, Livelihood Privacy, Skill Graph, Circular Marketplace, Risk, Negotiation, Crisis & Demo', async () => {
    const net = await request(app).get('/api/network/capacity').set('Authorization', `Bearer ${superAdminToken}`);
    expect(net.status).toBe(200);
    expect(net.body.data.nodes.length).toBe(3);

    // Artisan only sees own livelihood forecast
    const artLive = await request(app).get('/api/livelihood/forecast').set('Authorization', `Bearer ${artisan1Token}`);
    expect(artLive.status).toBe(200);
    expect(artLive.body.data.forecasts.length).toBe(1);

    const skillGraph = await request(app).get('/api/skills/graph').set('Authorization', `Bearer ${erodeAdminToken}`);
    expect(skillGraph.status).toBe(200);
    expect(skillGraph.body.data.nodes.length).toBeGreaterThan(5);

    const circ = await request(app).get('/api/circular-marketplace').set('Authorization', `Bearer ${superAdminToken}`);
    expect(circ.status).toBe(200);
    const listingId = circ.body.data.listings[0]._id;
    const matchRes = await request(app)
      .post('/api/circular-marketplace/match')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ listingId });
    expect(matchRes.status).toBe(201);

    const exId = matchRes.body.data.request._id;
    const approveEx = await request(app)
      .post(`/api/circular-marketplace/requests/${exId}/approve`)
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(approveEx.status).toBe(200);

    const risks = await request(app).get('/api/risks?refresh=true').set('Authorization', `Bearer ${erodeAdminToken}`);
    expect(risks.status).toBe(200);

    const neg = await request(app)
      .post('/api/quotations/simulate')
      .set('Authorization', `Bearer ${erodeAdminToken}`)
      .send({ productName: 'Test Kurta', quantity: 1000, targetDeadlineDays: 10, agreedArtisanWagePerUnit: 150 });
    expect(neg.status).toBe(201);
    expect(neg.body.data.options.length).toBe(3);

    const crisis = await request(app)
      .post('/api/digital-twin/crisis')
      .set('Authorization', `Bearer ${erodeAdminToken}`)
      .send({ orderDemandUnits: 1000, machineBreakdownPercent: 40 });
    expect(crisis.status).toBe(201);
    expect(crisis.body.data.isIsolatedSimulation).toBe(true);

    const decisions = await request(app).get('/api/ai-decisions').set('Authorization', `Bearer ${erodeAdminToken}`);
    expect(decisions.status).toBe(200);
    expect(decisions.body.data.length).toBeGreaterThanOrEqual(1);

    const impact = await request(app).get('/api/impact').set('Authorization', `Bearer ${superAdminToken}`);
    expect(impact.status).toBe(200);

    const bench = await request(app).post('/api/benchmarks/run').set('Authorization', `Bearer ${superAdminToken}`).send({});
    expect(bench.status).toBe(404);

    // Order Feasibility Analysis (BOM + capacity + profit)
    const prod = await Product.findOne().lean();
    const feas = await request(app)
      .post('/api/orders/feasibility')
      .set('Authorization', `Bearer ${erodeAdminToken}`)
      .send({
        productId: String(prod._id),
        quantity: 1000,
        deliveryDeadline: new Date(Date.now() + 10 * 86400000).toISOString(),
      });
    expect(feas.status).toBe(200);
    expect(feas.body.data.bomAnalysis.length).toBeGreaterThanOrEqual(2);
    expect(feas.body.data.financials.agreedArtisanWagesInr).toBeGreaterThan(0);

    // Confirming order reserves BOM materials & creates stage-dependent ProductionTasks
    const cust = await Customer.findOne().lean();
    const newOrd = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${erodeAdminToken}`)
      .send({
        customerId: String(cust._id),
        productId: String(prod._id),
        quantity: 25,
        deliveryDeadline: new Date(Date.now() + 10 * 86400000).toISOString(),
      });
    expect(newOrd.status).toBe(201);

    const confirmOrd = await request(app)
      .patch(`/api/orders/${newOrd.body.data._id}/status`)
      .set('Authorization', `Bearer ${erodeAdminToken}`)
      .send({ status: 'Confirmed' });
    expect(confirmOrd.status).toBe(200);
    expect(confirmOrd.body.data.lifecycleActions.createdTasksCount).toBe(3);

    // Duplicate wage prevention check
    const erodeCl = await Cluster.findOne({ code: 'CL-ERD-01' }).lean();
    const art = await Artisan.findOne({ clusterId: erodeCl._id, wageType: 'piece_rate' }).lean();
    const pKey = `unique-pay-${Date.now()}`;
    const pay1 = await request(app)
      .post('/api/payments/calculate')
      .set('Authorization', `Bearer ${erodeAdminToken}`)
      .send({ artisanId: String(art._id), approvedUnitsOverride: 10, periodKey: pKey });
    expect(pay1.status).toBe(201);
    const payDup = await request(app)
      .post('/api/payments/calculate')
      .set('Authorization', `Bearer ${erodeAdminToken}`)
      .send({ artisanId: String(art._id), approvedUnitsOverride: 10, periodKey: pKey });
    expect(payDup.status).toBe(409);

    // Quality analytics & Action Centre & Practical ERP Assistant
    const qAna = await request(app).get('/api/quality/analytics').set('Authorization', `Bearer ${erodeAdminToken}`);
    expect(qAna.status).toBe(200);

    const actRes = await request(app).get('/api/analytics/action-centre').set('Authorization', `Bearer ${erodeAdminToken}`);
    expect(actRes.status).toBe(200);
    expect(Array.isArray(actRes.body.data.actions)).toBe(true);

    const assist = await request(app)
      .post('/api/assistant/query')
      .set('Authorization', `Bearer ${erodeAdminToken}`)
      .send({ query: 'How much fabric is required for the next five orders?' });
    expect(assist.status).toBe(200);
    expect(assist.body.data.answer).toContain('fabric');
  });

  test('12. Product Edit, Reserved-to-Issued Inventory, Cluster Config, Customer Quotation Confirm, Artisan Opportunity & Reports', async () => {
    const erodeCluster = await Cluster.findOne({ code: 'CL-ERD-01' }).lean();
    const product = await Product.findOne({ clusterId: erodeCluster._id }).lean();

    // Edit product & BOM
    const updProd = await request(app)
      .put(`/api/products/${product._id}`)
      .set('Authorization', `Bearer ${erodeAdminToken}`)
      .send({ unitPrice: product.unitPrice + 10 });
    expect(updProd.status).toBe(200);
    expect(updProd.body.data.unitPrice).toBe(product.unitPrice + 10);

    // Reserve -> Issue material lifecycle
    const material = await RawMaterial.findOne({ clusterId: erodeCluster._id, stockQuantity: { $gt: 150 } }).lean();
    const cust = await Customer.findOne().lean();
    const ord = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${erodeAdminToken}`)
      .send({
        customerId: String(cust._id),
        productId: String(product._id),
        quantity: 10,
        deliveryDeadline: new Date(Date.now() + 12 * 86400000).toISOString(),
      });
    expect(ord.status).toBe(201);

    const resMat = await request(app)
      .post('/api/inventory/reserve')
      .set('Authorization', `Bearer ${erodeAdminToken}`)
      .send({ orderId: String(ord.body.data._id), rawMaterialId: String(material._id), quantity: 10 });
    expect(resMat.status).toBe(201);

    const issueMat = await request(app)
      .post('/api/inventory/issue')
      .set('Authorization', `Bearer ${erodeAdminToken}`)
      .send({ reservationId: String(resMat.body.data._id), quantity: 10 });
    expect(issueMat.status).toBe(200);
    expect(issueMat.body.data.reservation.status).toBe('consumed');

    // Cluster onboarding configuration
    const cfg = await request(app)
      .put(`/api/clusters/${erodeCluster._id}/config`)
      .set('Authorization', `Bearer ${erodeAdminToken}`)
      .send({
        onboardingConfig: {
          wageCalculationMethod: 'piece_rate',
          workingDaysPerWeek: 6,
          defaultMaterialUnit: 'meters',
          qualityStandard: 'TN Cooperative Export Grade',
        },
      });
    expect(cfg.status).toBe(200);
    expect(cfg.body.data.onboardingChecklist.qualityStandardSet).toBe(true);

    // Customer Quotation Approval + Customer Confirmation
    const simQ = await request(app)
      .post('/api/quotations/simulate')
      .set('Authorization', `Bearer ${erodeAdminToken}`)
      .send({ productName: product.name, quantity: 30, targetDeadlineDays: 10, agreedArtisanWagePerUnit: 150, customerId: String(cust._id), productId: String(product._id) });
    expect(simQ.status).toBe(201);
    const appQ = await request(app)
      .patch(`/api/quotations/${simQ.body.data._id}/approve`)
      .set('Authorization', `Bearer ${erodeAdminToken}`)
      .send({ status: 'approved', selectedOptionLabel: 'Option B (Standard)' });
    expect(appQ.status).toBe(200);
    const custConf = await request(app)
      .patch(`/api/quotations/${simQ.body.data._id}/customer-confirm`)
      .set('Authorization', `Bearer ${customer1Token}`)
      .send({ selectedOptionLabel: 'Option B (Standard)' });
    expect(custConf.status).toBe(200);
    expect(custConf.body.data.customerConfirmed).toBe(true);

    // Artisan accept open work opportunity
    const queuedTask = await request(app)
      .post('/api/production/tasks')
      .set('Authorization', `Bearer ${erodeAdminToken}`)
      .send({
        orderId: String(ord.body.data._id),
        productId: String(product._id),
        title: 'Extra Border Weaving',
        targetQuantity: 8,
        requiredSkill: 'Handloom Weaving',
        deadline: new Date(Date.now() + 7 * 86400000).toISOString(),
      });
    expect(queuedTask.status).toBe(201);
    const acceptOpp = await request(app)
      .post(`/api/livelihood/opportunities/${queuedTask.body.data._id}/respond`)
      .set('Authorization', `Bearer ${artisan1Token}`)
      .send({ decision: 'accept' });
    expect(acceptOpp.status).toBe(200);
    expect(acceptOpp.body.data.status).toBe('assigned');

    // Expanded Operational Reports endpoint
    const rep = await request(app).get('/api/reports/summary').set('Authorization', `Bearer ${erodeAdminToken}`);
    expect(rep.status).toBe(200);
    expect(rep.body.data.inventoryProcurementSummary).toBeDefined();
    expect(rep.body.data.productionSummary).toBeDefined();
    expect(rep.body.data.workforceAttendanceSummary).toBeDefined();
  });
});
