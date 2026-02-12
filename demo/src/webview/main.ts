import { WebviewMessenger } from '../../../src/webview/index.js';
import type { DemoSchema } from '../shared/schema.js';

const messenger = new WebviewMessenger<DemoSchema>({
  defaultTimeout: 5000,
});

// DOM elements
const counterEl = document.getElementById('counter')!;
const logEl = document.getElementById('log')!;
const inputEl = document.getElementById('input-value') as HTMLInputElement;

// Logging helper
function log(level: 'info' | 'warn' | 'error', message: string) {
  const entry = document.createElement('div');
  entry.className = `log-entry log-${level}`;
  entry.textContent = `[${new Date().toLocaleTimeString()}] [${level.toUpperCase()}] ${message}`;
  logEl.appendChild(entry);
  logEl.scrollTop = logEl.scrollHeight;
}

// Update counter display
function updateCounter(value: number) {
  counterEl.textContent = String(value);
}

// Setup notification handlers
messenger.onNotification('counterUpdated', ({ value }) => {
  log('info', `Received counterUpdated notification: ${value}`);
  updateCounter(value);
});

messenger.onNotification('log', ({ level, message }) => {
  log(level, `From extension: ${message}`);
});

// Setup request handler for extension-to-webview requests
messenger.onRequest('getInputValue', () => {
  const value = inputEl.value;
  log('info', `Extension requested input value, returning: "${value}"`);
  return { value };
});

// Button handlers
document.getElementById('btn-increment')!.addEventListener('click', async () => {
  log('info', 'Sending increment request (+1)...');
  try {
    const result = await messenger.request('increment', { amount: 1 });
    log('info', `Increment response: ${result.value}`);
  } catch (err) {
    log('error', `Increment failed: ${err}`);
  }
});

document.getElementById('btn-increment-5')!.addEventListener('click', async () => {
  log('info', 'Sending increment request (+5)...');
  try {
    const result = await messenger.request('increment', { amount: 5 });
    log('info', `Increment response: ${result.value}`);
  } catch (err) {
    log('error', `Increment failed: ${err}`);
  }
});

document.getElementById('btn-slow-ok')!.addEventListener('click', async () => {
  log('info', 'Sending slow operation (2s)...');
  try {
    const result = await messenger.request('slowOperation', { delayMs: 2000 });
    log('info', `Slow operation result: ${result.message}`);
  } catch (err) {
    log('error', `Slow operation failed: ${err}`);
  }
});

document.getElementById('btn-slow-timeout')!.addEventListener('click', async () => {
  log('info', 'Sending slow operation (10s) - will timeout at 5s...');
  try {
    const result = await messenger.request('slowOperation', { delayMs: 10000 });
    log('info', `Slow operation result: ${result.message}`);
  } catch (err) {
    log('error', `Slow operation failed: ${err}`);
  }
});

document.getElementById('btn-fail')!.addEventListener('click', async () => {
  log('info', 'Sending failing operation request...');
  try {
    await messenger.request('failingOperation', {});
    log('info', 'Operation succeeded (unexpected)');
  } catch (err) {
    log('error', `Operation failed as expected: ${err}`);
  }
});

document.getElementById('btn-get-input')!.addEventListener('click', () => {
  log('info', 'Asking extension to request our input value...');
  messenger.notify('triggerGetInput', {});
});

// Start the messenger and notify extension we're ready
messenger.start();
messenger.notify('webviewReady', {});
log('info', 'Webview initialized, sent webviewReady notification');
