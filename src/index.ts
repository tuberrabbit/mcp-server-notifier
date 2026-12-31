#!/usr/bin/env node

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport, } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { loadConfig } from "./config/index.js";
import { NotificationMessage } from "./config/types.js";
import { WebhookFormatterFactory } from "./webhooks/index.js";
import { ImgurUploader } from "./utils/imgur.js";
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { listTemplateNames } from './templates/notification.js';

// Get package.json version
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const packageJsonPath = path.join(__dirname, '..', 'package.json');
const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));

// Check for --version flag
if (process.argv.includes('--version') || process.argv.includes('-v')) {
  console.log(packageJson.version);
  process.exit(0);
}

// Load configuration
const config = loadConfig();

// Validate configuration
if (!config.webhook.url) {
  console.error("Error: No webhook URL configured. Please set WEBHOOK_URL environment variable or create a config file.");
  process.exit(1);
}

// Create Imgur uploader if configured
const imgurUploader = config.imgur ? new ImgurUploader(config.imgur) : undefined;

// Create webhook formatter
const webhookFormatter = WebhookFormatterFactory.createFormatter(config.webhook);

// Create MCP server
const server = new McpServer({
  name: "mcp-server-notifier",
  version: packageJson.version
});

// Get list of template names
const templateNames = listTemplateNames();
const templateEnum = templateNames.length > 0 
  ? z.union([z.enum(templateNames as [string, ...string[]]), z.undefined()])
  : z.undefined();

// Provider-agnostic notification tool
server.tool(
  "notify",
  "Send a notification to configured webhook services (Discord, Slack, Teams, Feishu, ntfy, custom)",
  {
    message: z.string().describe("The main content of the notification message"),
    title: z.string().optional().describe("Optional title for the notification"),
    link: z.string().url().optional().describe("Optional URL to include in the notification"),
    imageUrl: z.string().url().regex(/^https?:\/\//i).optional().describe("HTTP(S) image URL passed directly to the notification provider"),
    image: z.string().optional().describe("PNG, JPEG, GIF or WebP file (up to 10 MiB) in the configured upload directory"),
    priority: z.number().int().min(1).max(5).optional().describe("Notification priority level from 1-5 (5=highest)"),
    attachments: z.array(z.string().url()).optional().describe("List of URLs to attach to the notification"),
    actions: z.array(z.object({
      action: z.enum(['view', 'http']).describe("Type of action: 'view' opens URL, 'http' makes a request"),
      label: z.string().describe("Text label for the action button"),
      url: z.string().url().describe("URL to open or send request to"),
      method: z.enum(['GET', 'POST', 'PUT', 'DELETE']).optional().describe("HTTP method for http action type"),
      headers: z.record(z.string()).optional().describe("Custom headers for http action"),
      body: z.string().optional().describe("Request body for http action"),
      clear: z.boolean().optional().describe("Whether to clear notification after action")
    })).optional().describe("Interactive action buttons for the notification")
  },
  async ({ 
    message, 
    title, 
    link, 
    imageUrl, 
    image, 
    priority, 
    attachments,
    actions 
  }) => {
    // Remote URLs are webhook data only. Never fetch a caller-supplied URL here.
    let finalImageUrl = imageUrl;
    if (image && imgurUploader) {
      try {
        finalImageUrl = await imgurUploader.uploadImageFromFile(image);
      } catch {
        console.error("Local image rejected or upload failed. Sending notification without image.");
        finalImageUrl = undefined;
      }
    }

    // Construct the notification message object
    const notificationMessage: NotificationMessage = {
      title,
      body: message,
      link,
      imageUrl: finalImageUrl, 
      priority,
      attachments,
      actions
    };

    // Send webhook using the formatter's prepareRequest method
    const request = webhookFormatter.prepareRequest(notificationMessage);
    const response = await fetch(request.url, {
      method: request.method,
      headers: request.headers,
      body: request.body
    });

    const data = await response.text();
    return {
      content: [{ type: "text", text: data }]
    };
  }
);

// Start receiving messages on stdin and sending messages on stdout
const transport = new StdioServerTransport();
await server.connect(transport);
