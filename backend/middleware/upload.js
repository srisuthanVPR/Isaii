const fs = require('node:fs');
const path = require('node:path');
const multer = require('multer');
const { randomUUID } = require('node:crypto');
const env = require('../config/env');
const { ApiError, asyncHandler } = require('./errorHandler');

const images = {
  'image/jpeg': { ext: '.jpg', matches: (bytes) => bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])) },
  'image/png': { ext: '.png', matches: (bytes) => bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')) },
  'image/webp': {
    ext: '.webp',
    matches: (bytes) => bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP',
  },
};

const parseImage = multer({
  storage: multer.memoryStorage(),
  fileFilter: (_req, file, callback) => {
    if (!Object.hasOwn(images, file.mimetype)) {
      return callback(new ApiError(400, 'Upload a JPEG, PNG, or WebP image'));
    }
    return callback(null, true);
  },
  limits: { fileSize: Math.min(env.maxUploadSizeMb, env.isVercel ? 3 : Infinity) * 1024 * 1024 },
}).single('image');

const storeImage = asyncHandler(async (req, _res, next) => {
  if (req.file) {
    const { ext, matches } = images[req.file.mimetype];
    if (!matches(req.file.buffer)) throw new ApiError(400, 'Image contents do not match the declared format');

    if (env.isVercel) return next();

    await fs.promises.mkdir(env.uploadDir, { recursive: true });
    const filename = randomUUID() + ext;
    const filePath = path.join(env.uploadDir, filename);
    await fs.promises.writeFile(filePath, req.file.buffer, { flag: 'wx' });
    req.file = { ...req.file, filename, path: filePath };
  }
  next();
});

module.exports = [parseImage, storeImage];
