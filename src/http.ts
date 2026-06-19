import "dotenv/config";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { createMcpExpressApp } from "@modelcontextprotocol/sdk/server/express.js";
import type { Request, Response } from "express";
import { config } from "./config.js";
import { testConnection } from "./db.js";
import { createMcpServer } from "./serverFactory.js";

const app = createMcpExpressApp({
  host: config.mcpHttpHost,
});

app.post("/mcp", async (req: Request, res: Response) => {
  const server = createMcpServer();

  try {
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
    });

    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);

    res.on("close", () => {
      void transport.close();
      void server.close();
    });
  } catch (error) {
    console.error("Error handling MCP request:", error);

    if (!res.headersSent) {
      res.status(500).json({
        jsonrpc: "2.0",
        error: {
          code: -32603,
          message: "Internal server error",
        },
        id: null,
      });
    }
  }
});

app.get("/mcp", async (_req: Request, res: Response) => {
  res.status(405).json({
    jsonrpc: "2.0",
    error: {
      code: -32000,
      message: "Method not allowed.",
    },
    id: null,
  });
});

app.delete("/mcp", async (_req: Request, res: Response) => {
  res.status(405).json({
    jsonrpc: "2.0",
    error: {
      code: -32000,
      message: "Method not allowed.",
    },
    id: null,
  });
});

app.get("/health", (_req: Request, res: Response) => {
  res.json({
    ok: true,
    service: "vn-strategy-postgres-mcp-server",
  });
});

app.get("/health/db", async (_req: Request, res: Response) => {
  try {
    const result = await testConnection();
    res.json({
      ok: true,
      service: "vn-strategy-postgres-mcp-server",
      database: result.currentDatabase,
      version: result.version,
      time: result.now,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown database error";
    res.status(500).json({
      ok: false,
      service: "vn-strategy-postgres-mcp-server",
      error: message,
    });
  }
});

app.listen(config.mcpHttpPort, config.mcpHttpHost, (error?: Error) => {
  if (error) {
    console.error("Failed to start HTTP MCP server:", error);
    process.exit(1);
  }

  console.log(`HTTP MCP server listening at http://${config.mcpHttpHost}:${config.mcpHttpPort}/mcp`);
});
