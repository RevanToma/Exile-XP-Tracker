import { open, stat } from 'node:fs/promises';
import { StringDecoder } from 'node:string_decoder';

export interface LogWatcherPosition {
  offset: number;
  size: number;
}

export interface LogWatcherCallbacks {
  onLine(line: string): void;
  onConnected(position: LogWatcherPosition): void;
  onMissing(): void;
  onError(error: Error): void;
  onPosition(position: LogWatcherPosition): void;
}

export interface LogWatcherOptions {
  pollIntervalMs?: number;
  initialTailBytes?: number;
  maxPartialLineBytes?: number;
  maxReadBytesPerPoll?: number;
}

const DEFAULT_OPTIONS: Required<LogWatcherOptions> = {
  pollIntervalMs: 250,
  initialTailBytes: 1024 * 1024,
  maxPartialLineBytes: 1024 * 1024,
  maxReadBytesPerPoll: 256 * 1024,
};

export class LogWatcher {
  private readonly callbacks: LogWatcherCallbacks;
  private readonly options: Required<LogWatcherOptions>;
  private timer: NodeJS.Timeout | null = null;
  private polling = false;
  private offset = 0;
  private fileIdentity: string | null = null;
  private partialLine = '';
  private decoder = new StringDecoder('utf8');
  private discardUntilNewline = false;
  private connected = false;
  private currentSize = 0;
  private stopped = true;
  private filePath: string;

  constructor(
    filePath: string,
    callbacks: LogWatcherCallbacks,
    options: LogWatcherOptions = {},
  ) {
    this.filePath = filePath;
    this.callbacks = callbacks;
    this.options = { ...DEFAULT_OPTIONS, ...options };
  }

  start(): void {
    if (!this.stopped) {
      return;
    }

    this.stopped = false;
    void this.poll();
    this.timer = setInterval(() => void this.poll(), this.options.pollIntervalMs);
    this.timer.unref?.();
  }

  stop(): void {
    this.stopped = true;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  updatePath(filePath: string): void {
    this.filePath = filePath;
    this.fileIdentity = null;
    this.offset = 0;
    this.partialLine = '';
    this.decoder = new StringDecoder('utf8');
    this.discardUntilNewline = false;
    this.connected = false;
    void this.poll();
  }

  getPosition(): LogWatcherPosition {
    return {
      offset: this.offset,
      size: this.currentSize,
    };
  }

  private async poll(): Promise<void> {
    if (this.stopped || this.polling) {
      return;
    }

    this.polling = true;
    try {
      await this.readAvailableData();
    } catch (error) {
      const normalizedError =
        error instanceof Error ? error : new Error(String(error));
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        this.callbacks.onError(normalizedError);
      }
    } finally {
      this.polling = false;
    }
  }

  private async readAvailableData(): Promise<void> {
    let details;
    try {
      details = await stat(this.filePath);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        this.handleMissingFile();
        return;
      }
      throw error;
    }

    if (!details.isFile()) {
      this.handleMissingFile();
      return;
    }

    const identity = `${details.dev}:${details.ino}:${details.birthtimeMs}`;
    if (identity !== this.fileIdentity) {
      const isReconnect = this.fileIdentity !== null || this.connected;
      this.fileIdentity = identity;
      this.offset = isReconnect
        ? 0
        : Math.max(0, details.size - this.options.initialTailBytes);
      this.partialLine = '';
      this.connected = true;
      this.currentSize = details.size;
      this.decoder = new StringDecoder('utf8');
      this.discardUntilNewline =
        !isReconnect && this.offset > 0 && details.size > this.offset;
      this.callbacks.onConnected({
        offset: this.offset,
        size: details.size,
      });
    } else if (details.size < this.offset) {
      this.offset = 0;
      this.partialLine = '';
      this.decoder = new StringDecoder('utf8');
      this.discardUntilNewline = false;
    }
    this.currentSize = details.size;

    if (details.size <= this.offset) {
      this.callbacks.onPosition({ offset: this.offset, size: details.size });
      return;
    }

    const startOffset = this.offset;
    const handle = await open(this.filePath, 'r');
    try {
      const dataLength = Math.min(
        details.size - startOffset,
        this.options.maxReadBytesPerPoll,
      );
      const buffer = Buffer.allocUnsafe(dataLength);
      const { bytesRead } = await handle.read(buffer, 0, dataLength, startOffset);
      this.offset = startOffset + bytesRead;
      this.consumeChunk(buffer.subarray(0, bytesRead));
    } finally {
      await handle.close();
    }

    this.callbacks.onPosition({ offset: this.offset, size: details.size });
  }

  private consumeChunk(bytes: Buffer): void {
    let chunk = this.decoder.write(bytes);
    if (this.discardUntilNewline) {
      const newline = chunk.indexOf('\n');
      if (newline === -1) {
        return;
      }
      chunk = chunk.slice(newline + 1);
      this.discardUntilNewline = false;
    }

    this.partialLine += chunk;
    const lines = this.partialLine.split(/\r?\n/);
    this.partialLine = lines.pop() ?? '';

    for (const line of lines) {
      if (line.length) {
        this.callbacks.onLine(line);
      }
    }

    if (Buffer.byteLength(this.partialLine) > this.options.maxPartialLineBytes) {
      const error = new Error(
        `Client.txt contains an unterminated line larger than ${this.options.maxPartialLineBytes} bytes.`,
      );
      this.partialLine = '';
      this.callbacks.onError(error);
    }
  }

  private handleMissingFile(): void {
    if (this.connected || this.fileIdentity !== null) {
      this.fileIdentity = null;
      this.offset = 0;
      this.partialLine = '';
      this.decoder = new StringDecoder('utf8');
      this.discardUntilNewline = false;
    }
    this.currentSize = 0;
    this.connected = false;
    this.callbacks.onMissing();
  }
}
