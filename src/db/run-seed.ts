import { getDb } from "./client";
import { seed } from "./seed";

seed(getDb()).then(() => {
  console.log("Seeded");
  process.exit(0);
});
