import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import type * as vscode from 'vscode';
import type { Logger } from '../utils/logger';

export interface KeyValueStore {
  get<T>(key: string): T | undefined;
  update(key: string, value: unknown): Promise<void>;
}

export class StorageManager {
  constructor(
    private readonly globalState: KeyValueStore,
    private readonly storageDir: string,
    private readonly logger: Logger
  ) {}

  static fromExtensionContext(context: vscode.ExtensionContext, logger: Logger): StorageManager {
    const kv: KeyValueStore = {
      get: <T>(key: string) => context.globalState.get<T>(key),
      update: async (key: string, value: unknown) => {
        await context.globalState.update(key, value);
      }
    };
    return new StorageManager(kv, context.globalStorageUri.fsPath, logger);
  }

  getStorageDir(): string {
    return this.storageDir;
  }

  getFilePath(relativePath: string): string {
    return path.join(this.storageDir, relativePath);
  }

  async ensureStorageDir(): Promise<void> {
    await fs.mkdir(this.storageDir, { recursive: true });
  }

  getState<T>(key: string): T | undefined {
    return this.globalState.get<T>(key);
  }

  async setState(key: string, value: unknown): Promise<void> {
    await this.globalState.update(key, value);
  }

  async readJsonFile<T>(relativePath: string): Promise<{ data: T | null; corrupted: boolean }> {
    const filePath = this.getFilePath(relativePath);
    try {
      const raw = await fs.readFile(filePath, 'utf8');
      const parsed = JSON.parse(raw) as T;
      return { data: parsed, corrupted: false };
    } catch (err) {
      const code = (err as NodeJS.ErrnoException)?.code;
      if (code === 'ENOENT') {
        return { data: null, corrupted: false };
      }
      this.logger.error(`Corrupted or unreadable storage file: ${relativePath}`, err);
      await this.backupCorruptedFile(filePath);
      return { data: null, corrupted: true };
    }
  }

  async writeJsonFileAtomic(relativePath: string, data: unknown): Promise<void> {
    await this.ensureStorageDir();
    const targetPath = this.getFilePath(relativePath);
    await fs.mkdir(path.dirname(targetPath), { recursive: true });
    const tempPath = `${targetPath}.${process.pid}.${Date.now()}.tmp`;
    const serialized = JSON.stringify(data, null, 2);
    await fs.writeFile(tempPath, serialized, 'utf8');
    await fs.rename(tempPath, targetPath);
  }

  async deleteFileIfExists(relativePath: string): Promise<void> {
    const targetPath = this.getFilePath(relativePath);
    try {
      await fs.unlink(targetPath);
    } catch (err) {
      if ((err as NodeJS.ErrnoException)?.code !== 'ENOENT') {
        this.logger.warn(`Failed to delete storage file ${relativePath}`);
      }
    }
  }

  private async backupCorruptedFile(filePath: string): Promise<void> {
    try {
      const backupPath = `${filePath}.corrupted.${Date.now()}`;
      await fs.rename(filePath, backupPath);
    } catch {
      // Ignore if rename fails
    }
  }
}
