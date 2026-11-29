import "dotenv/config";
import { serve } from "@hono/node-server";
import { createUnifiedApp } from "./app";

const port = Number(process.env.PORT ?? 3000);
const host = process.env.HOST ?? "127.0.0.1";

const app = createUnifiedApp();

serve(
  {
    fetch: app.fetch,
    port,
    hostname: host,
  },
  (info) => {
    console.log(`====================================================`);
    console.log(`MUSAFIR CAFÉ — UNIFIED SERVER RUNNING`);
    console.log(`Website:  http://${host}:${info.port}/`);
    console.log(`Admin:    http://${host}:${info.port}/admin`);
    console.log(`API Menu: http://${host}:${info.port}/api/menu`);
    console.log(`AI Chat:  http://${host}:${info.port}/chat`);
    console.log(`====================================================`);
  }
);
