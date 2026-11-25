/* eslint-disable no-console */
import mongoose from "mongoose";
import config from "./app/config";
import app from "./app";
import { AuthServices } from "./app/modules/auth/auth.service";

async function main() {
  try {
    await mongoose.connect(config.db_url as string);
    await AuthServices.ensureAdmin().catch((e) =>
      console.error("[auth] ensureAdmin failed", e)
    );
    app.listen(config.port, () => {
      console.log(`app is listening on port ${config.port}`);
    });
  } catch (err) {
    console.log(err);
  }
}

main();

export default app;
