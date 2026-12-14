import { getDb } from "./client";
import { migrate } from "./migrate";

migrate(getDb()).then(() => {
  console.log("Migrations applied");
  process.exit(0);
});
