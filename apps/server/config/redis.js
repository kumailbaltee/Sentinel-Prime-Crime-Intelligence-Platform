const Redis = require('ioredis');

// Node resolves `localhost` to ::1 first on some Windows setups while the
// bundled Redis build listens on 127.0.0.1 only. Pin the loopback address so
// OTP storage, refresh-token blacklisting and session revocation keep working.
const configuredUrl = process.env.REDIS_URL || 'redis://localhost:6379';
const redisUrl = configuredUrl.replace(/\/\/localhost(?=[:/]|$)/, '//127.0.0.1');

const redis = new Redis(redisUrl, {
    // Don't queue commands when Redis is offline — reject immediately
    enableOfflineQueue: false,
    // Stop retrying after 1 attempt so commands fail fast
    maxRetriesPerRequest: 1,
    // Give up connecting after 5 seconds
    connectTimeout: 5000,
    // Retry strategy: stop retrying after 3 attempts
    retryStrategy(times) {
        if (times > 3) return null; // stop retrying
        return Math.min(times * 200, 1000);
    }
});

redis.on('error', (err) => console.error('Redis Client Error', err.message));
redis.on('connect', () => console.log('Connected to Redis'));

module.exports = redis;
