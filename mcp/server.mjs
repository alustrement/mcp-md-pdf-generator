#!/usr/bin/env node
// MCP server over stdio: reads and writes the files of the local machine.
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { chromePath } from '../lib/browser.mjs';
import { localFiles } from './files.mjs';
import { createServer } from './tools.mjs';

// stdout is reserved for the protocol: all logging goes to stderr.
console.log = console.info = (...a) => console.error(...a);

chromePath().catch((e) => console.error(e.message)); // downloads it now if needed, not during the first build
await createServer(localFiles()).connect(new StdioServerTransport());
