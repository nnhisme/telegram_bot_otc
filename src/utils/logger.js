/**
 * Logger utilities
 */

function log(message, ...args) {
  console.log(`[${new Date().toISOString()}]`, message, ...args);
}

function error(message, ...args) {
  console.error(`[${new Date().toISOString()}] ERROR:`, message, ...args);
}

function warn(message, ...args) {
  console.warn(`[${new Date().toISOString()}] WARN:`, message, ...args);
}

function info(message, ...args) {
  console.info(`[${new Date().toISOString()}] INFO:`, message, ...args);
}

module.exports = {
  log,
  error,
  warn,
  info,
};
