/* eslint-disable no-console */
import config from "./app/config";
import app, { connectDB } from "./app";

async function main() {
  try {
    await connectDB();
    if (!process.env.VERCEL) {
      app.listen(config.port, () => {
        console.log(`app is listening on port ${config.port}`);
      });
    }
  } catch (err) {
    console.log(err);
  }
}

if (!process.env.VERCEL) {
  main();
}

export default app;
