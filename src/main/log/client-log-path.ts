import { constants } from 'node:fs';
import { access, readFile, readdir } from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';

const DEFAULT_WINDOWS_LOG_PATHS = [
  path.join(
    'C:\\Program Files (x86)',
    'Grinding Gear Games',
    'Path of Exile 2 - poe2_production',
    'logs',
    'Client.txt',
  ),
  path.join(
    'C:\\Program Files (x86)',
    'Grinding Gear Games',
    'Path of Exile 2',
    'logs',
    'Client.txt',
  ),
  path.join(
    'C:\\Program Files (x86)',
    'Steam',
    'steamapps',
    'common',
    'Path of Exile 2',
    'logs',
    'Client.txt',
  ),
  path.join(
    'C:\\Users',
    process.env.USERNAME ?? 'Public',
    'Documents',
    'My Games',
    'Path of Exile 2',
    'logs',
    'Client.txt',
  ),
];

function uniquePaths(paths: string[]): string[] {
  const seen = new Set<string>();
  return paths.filter((candidate) => {
    const normalized = path.normalize(candidate).toLowerCase();
    if (seen.has(normalized)) {
      return false;
    }
    seen.add(normalized);
    return true;
  });
}

export function normalizeClientLogPath(input: string): string {
  const trimmed = input.trim().replace(/^["']|["']$/g, '');
  if (!trimmed) {
    return '';
  }

  return path.extname(trimmed).toLowerCase() === '.txt'
    ? path.normalize(trimmed)
    : path.join(path.normalize(trimmed), 'Client.txt');
}

async function canReadFile(candidate: string): Promise<boolean> {
  try {
    await access(candidate, constants.F_OK | constants.R_OK);
    return true;
  } catch {
    return false;
  }
}

async function steamLibraryPaths(steamRoots: string[]): Promise<string[]> {
  const libraries: string[] = [];

  for (const steamRoot of steamRoots) {
    libraries.push(steamRoot);
    const manifestPath = path.join(steamRoot, 'steamapps', 'libraryfolders.vdf');
    try {
      const manifest = await readFile(manifestPath, 'utf8');
      for (const match of manifest.matchAll(/"path"\s+"((?:[^"\\]|\\.)*)"/gi)) {
        libraries.push(match[1].replace(/\\\\/g, '\\'));
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        continue;
      }
    }
  }

  return uniquePaths(libraries);
}

async function standaloneCandidates(roots: string[]): Promise<string[]> {
  const candidates: string[] = [];
  for (const root of roots) {
    const gggRoot = path.join(root, 'Grinding Gear Games');
    try {
      const directories = await readdir(gggRoot, { withFileTypes: true });
      for (const directory of directories) {
        if (
          directory.isDirectory() &&
          directory.name.toLowerCase().startsWith('path of exile 2')
        ) {
          candidates.push(path.join(gggRoot, directory.name, 'logs', 'Client.txt'));
        }
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        continue;
      }
    }
  }
  return candidates;
}

export async function findClientLogPath(
  configuredPath = '',
  environment: NodeJS.ProcessEnv = process.env,
): Promise<string | null> {
  const configured = normalizeClientLogPath(configuredPath);
  const programFilesX86 = environment['ProgramFiles(x86)'];
  const programFiles = environment.ProgramFiles;
  const localAppData = environment.LOCALAPPDATA;
  const systemDrive = environment.SystemDrive || 'C:';
  const steamRoots = [
    programFilesX86 ? path.join(programFilesX86, 'Steam') : '',
    programFiles ? path.join(programFiles, 'Steam') : '',
    path.join(systemDrive, 'Steam'),
    path.join(homedir(), 'Steam'),
  ].filter(Boolean);
  const steamLibraries = await steamLibraryPaths(steamRoots);
  const standaloneRoots = [
    programFilesX86 ?? '',
    programFiles ?? '',
    localAppData ?? '',
  ].filter(Boolean);
  const candidates = [
    configured,
    ...DEFAULT_WINDOWS_LOG_PATHS,
    environment.USERPROFILE
      ? path.join(
          environment.USERPROFILE,
          'Documents',
          'My Games',
          'Path of Exile 2',
          'logs',
          'Client.txt',
        )
      : '',
    ...(await standaloneCandidates(standaloneRoots)),
    ...steamLibraries.map((library) =>
      path.join(library, 'steamapps', 'common', 'Path of Exile 2', 'logs', 'Client.txt'),
    ),
  ].filter(Boolean);

  for (const candidate of uniquePaths(candidates)) {
    if (await canReadFile(candidate)) {
      return candidate;
    }
  }

  return null;
}
