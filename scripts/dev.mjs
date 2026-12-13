#!/usr/bin/env node
/** Local dev server for visual QA. Not part of the deployed worker. */
import { createServer } from "node:http";
import worker from "../dist/worker.mjs";

const port = Number(process.env.PORT || 8787);
const env = {
  REFERRAL_ACCOUNT: process.env.REFERRAL_ACCOUNT || "",
  MONI_THROTTLE: process.env.MONI_THROTTLE || "0",
  PUBLIC_ORIGIN: process.env.PUBLIC_ORIGIN || `http://localhost:${port}`,
};

createServer(async (req, res) => {
  try {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = chunks.length ? Buffer.concat(chunks) : undefined;
    const request = new Request(`http://localhost:${port}${req.url}`, {
      method: req.method,
      headers: req.headers,
      body: req.method === "GET" || req.method === "HEAD" ? undefined : body,
    });
    const response = await worker.fetch(request, env, {});
    const headers = {};
    response.headers.forEach((value, key) => { headers[key] = value; });
    res.writeHead(response.status, headers);
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch (error) {
    res.writeHead(500, { "content-type": "text/plain" });
    res.end(String(error && error.stack ? error.stack : error));
  }
}).listen(port, () => {
  console.log(`moni-swap dev server: http://localhost:${port}`);
  console.log(`referral: ${env.REFERRAL_ACCOUNT || "(unset — fee-free preview)"}`);
});
