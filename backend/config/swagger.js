const swaggerJsdoc = require('swagger-jsdoc');

const options = {
  definition: {
    openapi: '3.0.3',
    info: {
      title: 'GramaForge AI ERP API',
      version: '1.0.0',
      description:
        'Intelligent and Collaborative Rural Manufacturing ERP REST API covering clusters, orders, inventory, production, quality inspection, artisan wages, inter-village collaboration, waste-to-wealth, Digital Twin, QR passports, offline sync, and multi-agent AI.',
    },
    servers: [
      {
        url: '/api',
        description: 'GramaForge AI API Server',
      },
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
        },
        aiServiceKey: {
          type: 'apiKey',
          in: 'header',
          name: 'X-AI-Service-Key',
        },
      },
    },
    security: [{ bearerAuth: [] }],
  },
  apis: ['./routes/*.js'],
};

const swaggerSpec = swaggerJsdoc(options);

module.exports = swaggerSpec;
