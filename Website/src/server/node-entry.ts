import "dotenv/config";
import { serve } from "@hono/node-server";
import { getSqlite } from "../../db/client";
import { ensureDatabasePopulated } from "../../db/seed";
import { createUnifiedApp } from "./app";

const port = Number(process.env.PORT ?? 3000);
const host = process.env.HOST ?? (process.env.RENDER ? "0.0.0.0" : "127.0.0.1");

const sqlite = getSqlite();
ensureDatabasePopulated(sqlite);
const app = createUnifiedApp(sqlite);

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
