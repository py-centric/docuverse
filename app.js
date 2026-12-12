// Phusion Passenger entrypoint for Afrihost.
// Build the server first with: bun run build:server
process.env.NODE_ENV = process.env.NODE_ENV || 'production';
await import('./dist-server/server.mjs');