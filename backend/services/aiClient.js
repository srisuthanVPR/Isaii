const axios = require('axios');
const env = require('../config/env');

const aiHttp = axios.create({
  baseURL: env.aiServiceUrl,
  timeout: 15000,
  headers: {
    'X-AI-Service-Key': env.aiServiceApiKey,
    'Content-Type': 'application/json',
  },
});

const callAiService = async (endpoint, payload, fallbackFn) => {
  try {
    const response = await aiHttp.post(endpoint, payload);
    return {
      ...response.data,
      serviceSource: 'python_ai_microservice',
    };
  } catch (err) {
    if (typeof fallbackFn === 'function') {
      const fallbackData = await fallbackFn(payload, err);
      return {
        ...fallbackData,
        serviceSource: 'backend_deterministic_fallback',
        fallbackReason: err.message,
      };
    }
    throw err;
  }
};

const checkAiHealth = async () => {
  try {
    const response = await aiHttp.get('/health', { timeout: 3000 });
    return { online: true, ...response.data };
  } catch (err) {
    return { online: false, error: err.message };
  }
};

module.exports = { callAiService, checkAiHealth };
