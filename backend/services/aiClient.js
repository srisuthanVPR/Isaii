const axios = require('axios');
const env = require('../config/env');

const aiHttp = axios.create({
  baseURL: env.aiServiceUrl,
  timeout: env.aiTimeoutMs,
  maxRedirects: 0,
});

const authenticatedHeaders = () => {
  if (!env.aiServiceApiKey) throw new Error('AI_SERVICE_API_KEY is not configured');
  return { 'X-AI-Service-Key': env.aiServiceApiKey };
};

const describeFailure = (err) => {
  if (err.response?.status) return 'AI service returned HTTP ' + err.response.status;
  if (err.code === 'ECONNABORTED' || err.code === 'ETIMEDOUT' || err.code === 'ERR_CANCELED') return 'AI service request timed out';
  if (err.message === 'AI_SERVICE_API_KEY is not configured') return err.message;
  return 'AI service could not be reached';
};

const callAiService = async (endpoint, payload, fallbackFn) => {
  try {
    const response = await aiHttp.post(endpoint, payload, {
      headers: authenticatedHeaders(),
      signal: AbortSignal.timeout(env.aiTimeoutMs),
    });
    return { ...response.data, serviceSource: 'python_ai_microservice' };
  } catch (err) {
    const message = describeFailure(err);
    const safeError = Object.assign(new Error(message), { code: err.code, upstreamStatus: err.response?.status });
    if (typeof fallbackFn === 'function') {
      const fallbackData = await fallbackFn(payload, safeError);
      return { ...fallbackData, serviceSource: 'backend_deterministic_fallback', fallbackReason: message };
    }
    throw safeError;
  }
};

const checkAiHealth = async () => {
  const timeout = 3000;
  let health;
  try {
    const { data } = await aiHttp.get('/health', { timeout, signal: AbortSignal.timeout(timeout) });
    if (data?.service !== 'gramaforge-ai-service' || data.status !== 'ok') {
      return { online: false, authenticated: false, error: 'Unexpected AI health response' };
    }
    health = data;
  } catch (err) {
    return { online: false, authenticated: false, error: describeFailure(err) };
  }

  try {
    const { data } = await aiHttp.get('/ai/health', { timeout, signal: AbortSignal.timeout(timeout), headers: authenticatedHeaders() });
    const authenticated = data?.service === 'gramaforge-ai-service' && data.status === 'ok';
    return { ...health, online: true, authenticated };
  } catch (err) {
    return { ...health, online: true, authenticated: false, authError: describeFailure(err) };
  }
};

module.exports = { callAiService, checkAiHealth };
