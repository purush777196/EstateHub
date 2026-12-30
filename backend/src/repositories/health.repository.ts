import { checkDatabaseReadiness } from '../config/database.js';

export const healthRepository = {
  async pingDatabase(): Promise<boolean> {
    return checkDatabaseReadiness();
  },
};
