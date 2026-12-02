import { appendFile, mkdtemp, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { LogWatcher } from './log-watcher';

async function waitFor(
  predicate: () => boolean,
  timeoutMs = 1500,
): Promise<void> {
  const started = Date.now();
  while (!predicate()) {
    if (Date.now() - started > timeoutMs) {
      throw new Error('Timed out waiting for log watcher state.');
    }
    await new Promise((resolve) => setTimeout(resolve, 15));
  }
}

describe('LogWatcher', () => {
  const temporaryDirectories: string[] = [];

  afterEach(async () => {
    await Promise.all(
      temporaryDirectories.splice(0).map((directory) =>
        rm(directory, { recursive: true, force: true }),
      ),
    );
  });

  it('reads appended complete lines without rereading the existing file', async () => {
    const directory = await mkdtemp(path.join(tmpdir(), 'exile-xp-tracker-'));
    temporaryDirectories.push(directory);
    const logPath = path.join(directory, 'Client.txt');
    await writeFile(logPath, 'already-read\n', 'utf8');
    const lines: string[] = [];
    let connected = false;
    const watcher = new LogWatcher(
      logPath,
      {
        onLine: (line) => lines.push(line),
        onConnected: () => {
          connected = true;
        },
        onMissing: () => undefined,
        onError: (error) => {
          throw error;
        },
        onPosition: () => undefined,
      },
      { pollIntervalMs: 20, initialTailBytes: 0 },
    );

    watcher.start();
    await waitFor(() => connected);
    await appendFile(logPath, 'Generating level 8 area "G1_2"\n', 'utf8');
    await waitFor(() => lines.includes('Generating level 8 area "G1_2"'));
    watcher.stop();

    expect(lines).toEqual(['Generating level 8 area "G1_2"']);
  });

  it('retains incomplete lines until the next newline arrives', async () => {
    const directory = await mkdtemp(path.join(tmpdir(), 'exile-xp-tracker-'));
    temporaryDirectories.push(directory);
    const logPath = path.join(directory, 'Client.txt');
    await writeFile(logPath, '', 'utf8');
    const lines: string[] = [];
    let connected = false;
    const watcher = new LogWatcher(
      logPath,
      {
        onLine: (line) => lines.push(line),
        onConnected: () => {
          connected = true;
        },
        onMissing: () => undefined,
        onError: () => undefined,
        onPosition: () => undefined,
      },
      { pollIntervalMs: 20, initialTailBytes: 0 },
    );

    watcher.start();
    await waitFor(() => connected);
    await appendFile(logPath, 'Generating level 8 area ', 'utf8');
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(lines).toEqual([]);
    await appendFile(logPath, '"G1_2"\n', 'utf8');
    await waitFor(() => lines.length === 1);
    watcher.stop();

    expect(lines[0]).toBe('Generating level 8 area "G1_2"');
  });

  it('recovers from truncation and file rotation', async () => {
    const directory = await mkdtemp(path.join(tmpdir(), 'exile-xp-tracker-'));
    temporaryDirectories.push(directory);
    const logPath = path.join(directory, 'Client.txt');
    const rotatedPath = `${logPath}.old`;
    await writeFile(logPath, 'first\n', 'utf8');
    const lines: string[] = [];
    const watcher = new LogWatcher(
      logPath,
      {
        onLine: (line) => lines.push(line),
        onConnected: () => undefined,
        onMissing: () => undefined,
        onError: () => undefined,
        onPosition: () => undefined,
      },
      { pollIntervalMs: 20, initialTailBytes: 0 },
    );

    watcher.start();
    await waitFor(() => watcher.getPosition().offset === 6);
    await writeFile(logPath, '', 'utf8');
    await waitFor(() => watcher.getPosition().offset === 0);
    await appendFile(logPath, 'truncated\n', 'utf8');
    await waitFor(() => lines.includes('truncated'));
    await rename(logPath, rotatedPath);
    await writeFile(logPath, 'rotated\n', 'utf8');
    await waitFor(() => lines.includes('rotated'));
    watcher.stop();

    expect(lines).toEqual(['truncated', 'rotated']);
  });
});
