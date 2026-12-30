import { API_CONSTANTS } from '../constants/index.js';
import { healthRepository } from '../repositories/health.repository.js';

export const healthService = {
  getHealthStatus() {
    return {
      status: 'UP',
      service: API_CONSTANTS.SERVICE_NAME,
      timestamp: new Date().toISOString(),
    };
  },

  async getReadinessStatus() {
    const dbReady = await healthRepository.pingDatabase();
    return {
      ready: dbReady,
      payload: {
        status: dbReady ? 'READY' : 'UNAVAILABLE',
        database: dbReady ? 'CONNECTED' : 'DISCONNECTED',
        timestamp: new Date().toISOString(),
      },
    };
  },
};
