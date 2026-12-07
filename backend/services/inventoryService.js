const { RawMaterial, InventoryTransaction, MaterialReservation, Order } = require('../models');
const { ApiError } = require('../middleware/errorHandler');
const { createNotification } = require('./auditService');

/**
 * Atomically adjusts stock, guarding against negative inventory and duplicate referenceKeys.
 */
const recordStockMovement = async ({
  clusterId,
  rawMaterialId,
  type,
  quantity,
  batchNumber = '',
  orderId = null,
  referenceKey = null,
  reason = '',
  performedBy = null,
}) => {
  const qty = Number(quantity);
  if (!Number.isFinite(qty) || qty <= 0) {
    throw new ApiError(400, 'Movement quantity must be greater than zero');
  }

  if (referenceKey) {
    const existing = await InventoryTransaction.findOne({ referenceKey }).lean();
    if (existing) {
      throw new ApiError(409, `Duplicate inventory transaction blocked for referenceKey: ${referenceKey}`);
    }
  }

  const filter = { _id: rawMaterialId, clusterId };
  const reserved = { $ifNull: ['$reservedQuantity', 0] };
  let update;
  let stockChange;

  if (type === 'stock_in') {
    stockChange = qty;
    update = {
      $inc: { stockQuantity: qty },
      $set: { lastRestockedAt: new Date(), ...(batchNumber && { batchNumber }) },
    };
  } else if (type === 'stock_out' || type === 'damaged') {
    stockChange = -qty;
    filter.$expr = { $gte: [{ $subtract: ['$stockQuantity', reserved] }, qty] };
    update = {
      $inc: { stockQuantity: stockChange, ...(type === 'damaged' && { damagedQuantity: qty }) },
    };
  } else if (type === 'adjustment') {
    filter.$expr = { $lte: [reserved, qty] };
    update = { $set: { stockQuantity: qty } };
  } else {
    throw new ApiError(400, 'Unsupported movement type: ' + type);
  }

  const material = await RawMaterial.findOneAndUpdate(filter, update, { returnDocument: 'before' });
  if (!material) {
    if (!(await RawMaterial.exists({ _id: rawMaterialId, clusterId }))) {
      throw new ApiError(404, 'Raw material not found in this cluster');
    }
    throw new ApiError(400, 'Movement exceeds stock available after order reservations');
  }

  const previousStock = material.stockQuantity;
  const newStock = type === 'adjustment' ? qty : previousStock + stockChange;

  const tx = await InventoryTransaction.create({
    clusterId,
    rawMaterialId,
    type,
    quantity: qty,
    previousStock,
    newStock,
    batchNumber: batchNumber || material.batchNumber,
    orderId,
    referenceKey: referenceKey || undefined,
    reason,
    performedBy,
  });

  if (newStock <= material.minimumThreshold) {
    await createNotification({
      clusterId,
      targetRole: 'cluster_admin',
      type: 'inventory',
      severity: 'warning',
      title: `Low Stock Alert: ${material.name}`,
      message: `${material.name} (${material.materialCode}) dropped to ${newStock} ${material.unit} (threshold: ${material.minimumThreshold}).`,
      link: '/admin/inventory',
    });
  }

  return { transaction: tx, currentStock: newStock, materialName: material.name };
};

const reserveMaterialForOrder = async ({ clusterId, orderId, rawMaterialId, quantity, userId }) => {
  const qty = Number(quantity);
  if (!Number.isFinite(qty) || qty <= 0) {
    throw new ApiError(400, 'Reservation quantity must be positive');
  }

  if (!clusterId || !(await Order.exists({ _id: orderId, clusterId }))) {
    throw new ApiError(404, 'Order not found in this cluster');
  }

  const existing = await MaterialReservation.findOne({ clusterId, orderId, rawMaterialId });
  if (existing) {
    return existing;
  }

  const material = await RawMaterial.findOne({ _id: rawMaterialId, clusterId });
  if (!material) {
    throw new ApiError(404, 'Raw material not found for reservation');
  }

  const available = material.stockQuantity - material.reservedQuantity;
  if (available < qty) {
    throw new ApiError(
      400,
      `Insufficient unreserved stock for ${material.name}. Available: ${available} ${material.unit}, needed: ${qty}`
    );
  }

  const updated = await RawMaterial.findOneAndUpdate(
    {
      _id: rawMaterialId,
      clusterId,
      $expr: { $gte: [{ $subtract: ['$stockQuantity', '$reservedQuantity'] }, qty] },
    },
    { $inc: { reservedQuantity: qty } },
    { new: true }
  );

  if (!updated) {
    throw new ApiError(400, `Material reservation conflict for ${material.name}`);
  }

  return MaterialReservation.create({
    clusterId,
    orderId,
    rawMaterialId,
    reservedQuantity: qty,
    reservedBy: userId,
  });
};

const issueReservedMaterial = async ({ clusterId, reservationId, quantity, userId }) => {
  const reservation = await MaterialReservation.findOne({ _id: reservationId, clusterId });
  if (!reservation) throw new ApiError(404, 'Material reservation not found');

  const remainingReserved = Math.max(0, reservation.reservedQuantity - (reservation.consumedQuantity || 0));
  const issueQty = Number(quantity !== undefined ? quantity : remainingReserved);
  if (!Number.isFinite(issueQty) || issueQty <= 0) {
    throw new ApiError(400, 'Issue quantity must be positive');
  }
  if (issueQty > remainingReserved) {
    throw new ApiError(400, `Cannot issue ${issueQty} units; only ${remainingReserved} reserved remaining`);
  }

  const material = await RawMaterial.findOneAndUpdate(
    {
      _id: reservation.rawMaterialId,
      clusterId,
      stockQuantity: { $gte: issueQty },
      reservedQuantity: { $gte: issueQty },
    },
    { $inc: { stockQuantity: -issueQty, reservedQuantity: -issueQty } },
    { new: true }
  );
  if (!material) {
    throw new ApiError(400, 'Stock or reservation balance changed concurrently');
  }

  reservation.consumedQuantity = (reservation.consumedQuantity || 0) + issueQty;
  reservation.status = reservation.consumedQuantity >= reservation.reservedQuantity ? 'consumed' : 'partially_consumed';
  await reservation.save();

  const tx = await InventoryTransaction.create({
    clusterId,
    rawMaterialId: material._id,
    type: 'stock_out',
    quantity: issueQty,
    previousStock: material.stockQuantity + issueQty,
    newStock: material.stockQuantity,
    batchNumber: material.batchNumber,
    orderId: reservation.orderId,
    reason: 'Issued from reservation to production',
    performedBy: userId,
  });

  return { reservation, material, transaction: tx };
};

module.exports = { recordStockMovement, reserveMaterialForOrder, issueReservedMaterial };
