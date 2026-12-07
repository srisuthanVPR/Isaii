const { body } = require('express-validator');

const createOrderValidator = [
  body('productId').isMongoId().withMessage('Valid productId is required'),
  body('quantity').isInt({ min: 1 }).withMessage('Quantity must be at least 1'),
  body('deliveryDeadline').isISO8601().withMessage('Valid deliveryDeadline date is required'),
  body('priority').optional().isIn(['low', 'medium', 'high', 'urgent']),
];

const stockMovementValidator = [
  body('rawMaterialId').isMongoId().withMessage('Valid rawMaterialId is required'),
  body('type').isIn(['stock_in', 'stock_out', 'damaged', 'adjustment']).withMessage('Invalid movement type'),
  body('quantity').isFloat({ gt: 0 }).withMessage('Quantity must be > 0'),
];

const createTaskValidator = [
  body('orderId').isMongoId().withMessage('Valid orderId is required'),
  body('productId').isMongoId().withMessage('Valid productId is required'),
  body('title').trim().notEmpty().withMessage('Task title is required'),
  body('targetQuantity').isInt({ min: 1 }).withMessage('Target quantity must be >= 1'),
  body('deadline').isISO8601().withMessage('Valid deadline is required'),
];

module.exports = { createOrderValidator, stockMovementValidator, createTaskValidator };
