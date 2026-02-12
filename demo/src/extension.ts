import * as vscode from 'vscode';
import { ExtensionMessenger } from '../../src/extension/index.js';
import { MessagingError, ErrorCode } from '../../src/shared/index.js';
import type { DemoSchema } from './shared/schema.js';

let counter = 0;

export function activate(context: vscode.ExtensionContext) {
  const command = vscode.commands.registerCommand('messagingDemo.showPanel', () => {
    DemoPanel.createOrShow(context.extensionUri);
  });

  context.subscriptions.push(command);
}

class DemoPanel {
  public static currentPanel: DemoPanel | undefined;
  private readonly panel: vscode.WebviewPanel;
  private readonly messenger: ExtensionMessenger<DemoSchema>;
  private readonly disposables: vscode.Disposable[] = [];

  public static createOrShow(extensionUri: vscode.Uri) {
    const column = vscode.window.activeTextEditor?.viewColumn ?? vscode.ViewColumn.One;

    if (DemoPanel.currentPanel) {
      DemoPanel.currentPanel.panel.reveal(column);
      return;
    }

    const panel = vscode.window.createWebviewPanel(
      'messagingDemo',
      'Messaging Demo',
      column,
      {
        enableScripts: true,
        localResourceRoots: [vscode.Uri.joinPath(extensionUri, 'dist')],
      }
    );

    DemoPanel.currentPanel = new DemoPanel(panel, extensionUri);
  }

  private constructor(panel: vscode.WebviewPanel, extensionUri: vscode.Uri) {
    this.panel = panel;
    this.messenger = new ExtensionMessenger<DemoSchema>(panel.webview, {
      defaultTimeout: 5000,
    });

    this.setupHandlers();
    this.panel.webview.html = this.getHtmlContent(extensionUri);

    this.panel.onDidDispose(() => this.dispose(), null, this.disposables);
  }

  private setupHandlers() {
    // Handle webview ready notification
    this.messenger.onNotification('webviewReady', () => {
      this.messenger.notify('log', { level: 'info', message: 'Extension received webviewReady' });
      this.messenger.notify('counterUpdated', { value: counter });
    });

    // Handle increment request
    this.messenger.onRequest('increment', ({ amount }) => {
      counter += amount;
      // Also send notification to demonstrate notifications
      this.messenger.notify('counterUpdated', { value: counter });
      return { value: counter };
    });

    // Handle slow operation (for timeout demo)
    this.messenger.onRequest('slowOperation', async ({ delayMs }) => {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      return { message: `Completed after ${delayMs}ms` };
    });

    // Handle failing operation (for error propagation demo)
    this.messenger.onRequest('failingOperation', () => {
      throw new MessagingError(
        ErrorCode.HandlerError,
        'This operation intentionally fails',
        { reason: 'demo' }
      );
    });

    // Handle trigger to request input value from webview
    this.messenger.onNotification('triggerGetInput', async () => {
      this.messenger.notify('log', { level: 'info', message: 'Extension sending getInputValue request to webview...' });
      try {
        const result = await this.messenger.request('getInputValue', {});
        this.messenger.notify('log', { level: 'info', message: `Extension got input value: "${result.value}"` });
      } catch (err) {
        this.messenger.notify('log', { level: 'error', message: `Failed to get input value: ${err}` });
      }
    });
  }

  private getHtmlContent(extensionUri: vscode.Uri): string {
    const webviewUri = this.panel.webview.asWebviewUri(
      vscode.Uri.joinPath(extensionUri, 'dist', 'webview.js')
    );

    const nonce = getNonce();

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}'; style-src 'unsafe-inline';">
  <title>Messaging Demo</title>
  <style>
    body {
      font-family: var(--vscode-font-family);
      padding: 20px;
      color: var(--vscode-foreground);
    }
    .section {
      margin-bottom: 24px;
      padding: 16px;
      border: 1px solid var(--vscode-panel-border);
      border-radius: 4px;
    }
    h2 {
      margin-top: 0;
      color: var(--vscode-textLink-foreground);
    }
    button {
      background: var(--vscode-button-background);
      color: var(--vscode-button-foreground);
      border: none;
      padding: 8px 16px;
      margin: 4px;
      cursor: pointer;
      border-radius: 2px;
    }
    button:hover {
      background: var(--vscode-button-hoverBackground);
    }
    .counter {
      font-size: 48px;
      font-weight: bold;
      text-align: center;
      margin: 16px 0;
    }
    .log {
      font-family: var(--vscode-editor-font-family);
      font-size: 12px;
      background: var(--vscode-editor-background);
      border: 1px solid var(--vscode-panel-border);
      padding: 8px;
      max-height: 200px;
      overflow-y: auto;
    }
    .log-entry { margin: 2px 0; }
    .log-info { color: var(--vscode-debugConsole-infoForeground); }
    .log-warn { color: var(--vscode-debugConsole-warningForeground); }
    .log-error { color: var(--vscode-debugConsole-errorForeground); }
    input {
      background: var(--vscode-input-background);
      color: var(--vscode-input-foreground);
      border: 1px solid var(--vscode-input-border);
      padding: 6px 8px;
      margin: 4px;
    }
  </style>
</head>
<body>
  <h1>Messaging Framework Demo</h1>

  <div class="section">
    <h2>Request/Response</h2>
    <p>Click buttons to send requests to the extension and receive typed responses.</p>
    <div class="counter" id="counter">0</div>
    <div style="text-align: center;">
      <button id="btn-increment">Increment +1</button>
      <button id="btn-increment-5">Increment +5</button>
    </div>
  </div>

  <div class="section">
    <h2>Timeout Handling</h2>
    <p>Test timeout behavior with a slow operation.</p>
    <button id="btn-slow-ok">Slow (2s) - Will succeed</button>
    <button id="btn-slow-timeout">Slow (10s) - Will timeout</button>
  </div>

  <div class="section">
    <h2>Error Propagation</h2>
    <p>Test error handling when the handler throws.</p>
    <button id="btn-fail">Trigger Failing Operation</button>
  </div>

  <div class="section">
    <h2>Extension-to-Webview Request</h2>
    <p>The extension can also send requests to the webview.</p>
    <input type="text" id="input-value" placeholder="Type something..." value="Hello from webview">
    <button id="btn-get-input">Ask Extension to Get Input</button>
  </div>

  <div class="section">
    <h2>Log</h2>
    <div class="log" id="log"></div>
  </div>

  <script nonce="${nonce}" src="${webviewUri}"></script>
</body>
</html>`;
  }

  private dispose() {
    DemoPanel.currentPanel = undefined;
    this.messenger.dispose();
    this.panel.dispose();
    this.disposables.forEach((d) => d.dispose());
  }
}

function getNonce(): string {
  let text = '';
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  for (let i = 0; i < 32; i++) {
    text += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return text;
}

export function deactivate() {}
