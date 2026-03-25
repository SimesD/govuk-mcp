#!/usr/bin/env node
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";

import { transportTools, handleTransportTool } from "./tools/transport.js";
import { parliamentTools, handleParliamentTool } from "./tools/parliament.js";
import { companiesTools, handleCompaniesTool } from "./tools/companies.js";
import { healthTools, handleHealthTool } from "./tools/health.js";
import { safetyTools, handleSafetyTool } from "./tools/safety.js";
import { locationTools, handleLocationTool } from "./tools/location.js";

const allTools = [
    ...transportTools,
    ...parliamentTools,
    ...companiesTools,
    ...healthTools,
    ...safetyTools,
    ...locationTools,
];

const transportNames = new Set(transportTools.map(t => t.name));
const parliamentNames = new Set(parliamentTools.map(t => t.name));
const companiesNames = new Set(companiesTools.map(t => t.name));
const healthNames = new Set(healthTools.map(t => t.name));
const safetyNames = new Set(safetyTools.map(t => t.name));
const locationNames = new Set(locationTools.map(t => t.name));

async function dispatch(name: string, args: any): Promise<string> {
    if (transportNames.has(name)) return handleTransportTool(name, args);
    if (parliamentNames.has(name)) return handleParliamentTool(name, args);
    if (companiesNames.has(name)) return handleCompaniesTool(name, args);
    if (healthNames.has(name)) return handleHealthTool(name, args);
    if (safetyNames.has(name)) return handleSafetyTool(name, args);
    if (locationNames.has(name)) return handleLocationTool(name, args);
    return JSON.stringify({ error: `Unknown tool: ${name}` });
}

const server = new Server(
    { name: "govuk-mcp", version: "1.0.0" },
    { capabilities: { tools: {} } }
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: allTools,
}));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params;
    try {
        const result = await dispatch(name, args ?? {});
        return { content: [{ type: "text", text: result }] };
    } catch (e: any) {
        return { content: [{ type: "text", text: JSON.stringify({ error: e.message }) }] };
    }
});

const transport = new StdioServerTransport();
await server.connect(transport);
