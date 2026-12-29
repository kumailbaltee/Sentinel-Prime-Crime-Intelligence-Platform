const axios = require('axios');

/**
 * Shared client for the machine-learning service.
 *
 * The ML service protects every inference endpoint with an `x-api-key`
 * header. Centralising the client here guarantees the key is always sent —
 * previously the controllers called the service without it, so every model
 * call silently fell back to the SQL baseline.
 */

const ML_SERVICE_URL = process.env.ML_SERVICE_URL || 'http://127.0.0.1:8000';
// No hard-coded fallback: the key must come from apps/server/.env (fail closed).
const ML_API_KEY = process.env.ML_API_KEY || '';
if (!ML_API_KEY) {
    // eslint-disable-next-line no-console
    console.warn('[mlClient] ML_API_KEY is not set - machine-learning requests will be rejected with 401.');
}

const ml = axios.create({
    baseURL: ML_SERVICE_URL,
    // The first inference after a cold start has to deserialise the model
    // artefacts, so the timeout is generous.
    timeout: 60000,
    headers: {
        'x-api-key': ML_API_KEY,
        'Content-Type': 'application/json'
    }
});

/** True when the ML service answers and accepts the key. */
const checkHealth = async () => {
    try {
        const res = await ml.get('/health', { timeout: 4000 });
        return { up: true, detail: res.data };
    } catch (err) {
        return { up: false, error: err.message };
    }
};

module.exports = { ml, ML_SERVICE_URL, ML_API_KEY, checkHealth };
