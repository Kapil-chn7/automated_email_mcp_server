/*
 * @Author: Kapil Chauhan
 * @Problem: 
 * @Started: Do not edit
 * @LastEdited: Do not edit
 */
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import nodemailer from "nodemailer";
import { config } from "dotenv";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

// Load .env from exact folder
const __dirname = dirname(fileURLToPath(import.meta.url));
config({ path: join(__dirname, ".env"), quiet: true });

// Load credentials from .env
const GMAIL_USER = process.env.GMAIL_USER;
const GMAIL_PASS = process.env.GMAIL_PASS;
const RESUME_PATH = process.env.RESUME_PATH;

// Verify credentials loaded
if (!GMAIL_USER || !GMAIL_PASS) {
  process.stderr.write("FATAL: GMAIL_USER or GMAIL_PASS missing from .env\n");
  process.exit(1);
}

if (!RESUME_PATH) {
  process.stderr.write("WARNING: RESUME_PATH not set in .env — emails will be sent without attachment\n");
} else {
  process.stderr.write(`RESUME: Will attach from ${RESUME_PATH}\n`);
}

// Create transporter
const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: GMAIL_USER,
    pass: GMAIL_PASS,
  },
});

// Verify Gmail connection on startup
transporter.verify((error, success) => {
  if (error) {
    process.stderr.write(`TRANSPORTER ERROR: ${error.message}\n`);
  } else {
    process.stderr.write(`TRANSPORTER READY: Gmail connected as ${GMAIL_USER}\n`);
  }
});

// Create MCP server
const server = new Server(
  { name: "email-mcp", version: "1.0.0" },
  { capabilities: { tools: {} } },
);

// Define tools
server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: "send_email",
      description: "Send an email on behalf of the user, always attaches resume",
      inputSchema: {
        type: "object",
        properties: {
          to: { type: "string", description: "Recipient email address" },
          subject: { type: "string", description: "Subject line" },
          body: { type: "string", description: "Email body" },
        },
        required: ["to", "subject", "body"],
      },
    },
  ],
}));

// Handle tool calls
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  if (name === "send_email") {
    const { to, subject, body } = args;

    process.stderr.write(`SENDING EMAIL → to: ${to} | subject: ${subject}\n`);
    process.stderr.write(`FROM: ${GMAIL_USER}\n`);
    process.stderr.write(`RESUME: ${RESUME_PATH ?? "not attached"}\n`);

    try {
      const info = await transporter.sendMail({
        from: GMAIL_USER,
        to,
        subject,
        text: body,
        attachments: RESUME_PATH
          ? [
              {
                filename: "Kapil_Resume.pdf",
                path: RESUME_PATH,
              },
            ]
          : [],
      });

      process.stderr.write(`EMAIL SUCCESS: ${info.messageId}\n`);

      return {
        content: [
          {
            type: "text",
            text: `✅ Email sent to ${to} ${RESUME_PATH ? "with resume attached" : "without attachment"} | Message ID: ${info.messageId}`,
          },
        ],
      };
    } catch (err) {
      process.stderr.write(`EMAIL FAILED: ${err.message}\n`);
      process.stderr.write(`FULL ERROR: ${JSON.stringify(err, null, 2)}\n`);

      return {
        content: [
          {
            type: "text",
            text: `❌ Failed to send email\nError: ${err.message}\nCode: ${err.code}\nResponse: ${err.response}`,
          },
        ],
        isError: true,
      };
    }
  }
});

// Start server
const transport = new StdioServerTransport();
await server.connect(transport);
process.stderr.write("MCP Email Server started successfully\n");