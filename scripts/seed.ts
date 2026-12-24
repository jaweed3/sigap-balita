import { resetAndSeed } from "../src/server/modules/demo/service/seedService";

const result = await resetAndSeed();
console.log("Seed selesai:", result);
