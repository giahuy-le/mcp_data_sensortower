import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import {
  handleDescribeTable,
  handleExecuteReadonlySql,
  handleFindGames,
  handleGetGameRevenueByYear,
  handleGetTopGamesByRevenue,
  handleListTables,
  handleResolveEntity,
  handleTestConnection,
  toolDefinitions,
} from "./tools.js";

export function createMcpServer(): Server {
  const server = new Server(
    {
      name: "vn-strategy-postgres",
      version: "0.1.0",
    },
    {
      capabilities: {
        tools: {},
      },
    },
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => {
    return {
      tools: [...toolDefinitions],
    };
  });

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params;

    try {
      let payload: object;

      switch (name) {
        case "test_connection":
          payload = await handleTestConnection();
          break;
        case "list_tables":
          payload = await handleListTables(args);
          break;
        case "describe_table":
          payload = await handleDescribeTable(args);
          break;
        case "execute_readonly_sql":
          payload = await handleExecuteReadonlySql(args);
          break;
        case "get_top_games_by_revenue":
          payload = await handleGetTopGamesByRevenue(args);
          break;
        case "get_game_revenue_by_year":
          payload = await handleGetGameRevenueByYear(args);
          break;
        case "resolve_entity":
          payload = await handleResolveEntity(args);
          break;
        case "find_games":
          payload = await handleFindGames(args);
          break;
        default:
          throw new Error(`Unknown tool: ${name}`);
      }

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(payload, null, 2),
          },
        ],
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown error";
      return {
        isError: true,
        content: [
          {
            type: "text",
            text: message,
          },
        ],
      };
    }
  });

  return server;
}
