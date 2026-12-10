import { resetAndSeed } from "../src/server/services/seedService";

const result = await resetAndSeed();
console.log("Seed selesai:", result);
