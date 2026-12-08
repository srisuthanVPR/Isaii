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

const isAiHealthResponse = (data) => data?.service === 'gramaforge-ai-service' && data.status === 'ok';

const checkAiHealth = async () => {
  const timeout = env.isVercel ? 8000 : 3000;
  const options = { timeout, signal: AbortSignal.timeout(timeout) };
  let authError;
  try {
    const { data } = await aiHttp.get('/ai/health', { ...options, headers: authenticatedHeaders() });
    if (isAiHealthResponse(data)) return { ...data, online: true, authenticated: true };
    authError = 'Unexpected authenticated AI health response';
  } catch (err) {
    authError = describeFailure(err);
  }

  if (options.signal.aborted) return { online: false, authenticated: false, error: authError };
  try {
    const { data } = await aiHttp.get('/health', options);
    if (isAiHealthResponse(data)) return { ...data, online: true, authenticated: false, authError };
    return { online: false, authenticated: false, error: 'Unexpected AI health response' };
  } catch (err) {
    return { online: false, authenticated: false, error: describeFailure(err) };
  }
};

module.exports = { callAiService, checkAiHealth };
