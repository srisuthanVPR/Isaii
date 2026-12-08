const http = require('node:http');

jest.mock('../config/env', () => ({ aiTimeoutMs: 250, aiServiceApiKey: 'test-key' }));

let upstream;
let callAiService;
let observedRequests = 0;

beforeAll(async () => {
  upstream = http.createServer((req, res) => {
    observedRequests += 1;
    req.resume();
    if (req.url === '/ai/unauthorized') {
      res.writeHead(401).end('private upstream detail');
      return;
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.write('{');
    const trickle = setInterval(() => res.write(' '), 20);
    res.once('close', () => clearInterval(trickle));
  });
  await new Promise((resolve, reject) => {
    upstream.once('error', reject);
    upstream.listen(0, '127.0.0.1', resolve);
  });
  require('../config/env').aiServiceUrl = 'http://127.0.0.1:' + upstream.address().port;
  ({ callAiService } = require('../services/aiClient'));
});

afterAll(async () => {
  const closed = new Promise((resolve) => upstream.close(resolve));
  upstream.closeAllConnections();
  await closed;
});

test('AI request deadlines abort a response that keeps sending data', async () => {
  const priorRequests = observedRequests;
  const fallback = jest.fn(() => ({ recommendations: [] }));

  await expect(callAiService('/ai/agents/execute', {}, fallback)).resolves.toEqual({
    recommendations: [],
    serviceSource: 'backend_deterministic_fallback',
    fallbackReason: 'AI service request timed out',
  });
  expect(observedRequests).toBe(priorRequests + 1);
  expect(fallback).toHaveBeenCalledTimes(1);
});

test('AI errors without a fallback expose only safe upstream status information', async () => {
  await expect(callAiService('/ai/unauthorized', {})).rejects.toMatchObject({
    message: 'AI service returned HTTP 401',
    upstreamStatus: 401,
  });
});
