import { CronJob } from "cron";
import Logger from "../utils/logger";

async function deleteInactiveUsers(): Promise<void> {
  // Disabled permanently so historical users and typing results are never wiped.
  Logger.info("Inactive user deletion is disabled");
}

export default new CronJob(
  "0 0 3 * * *",
  deleteInactiveUsers,
  null,
  false,
  "UTC",
);
