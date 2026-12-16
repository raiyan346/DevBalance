import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { FILE_NAMES, LIMITS } from '../config/constants';
import type { Logger } from '../utils/logger';

export interface WaterDeadline {
  at: number;
  minutes: number;
  snoozed: boolean;
}
interface LockRecord {
  water?: WaterDeadline;
  ownerId: string;
  pid: number;
  heartbeatAt: number;
}

function isProcessAlive(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0) {
    return false;
  }
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    return code === 'EPERM';
  }
}

export class SchedulerCoordinator {
  readonly ownerId = randomUUID();
  private ownsLock = false;
  private heartbeatTimer: NodeJS.Timeout | null = null;
  private readonly lockPath: string;
  private readonly cleanupLockPath: string;
  private readonly onOwnershipChange?: (isOwner: boolean) => void;

  constructor(
    private readonly storageDir: string,
    private readonly logger: Logger,
    onOwnershipChange?: (isOwner: boolean) => void,
    private readonly leaseTtlMs = LIMITS.SCHEDULER_LEASE_TTL_MS,
    private readonly heartbeatMs = LIMITS.SCHEDULER_HEARTBEAT_MS
  ) {
    this.lockPath = path.join(this.storageDir, FILE_NAMES.LOCK);
    this.cleanupLockPath = path.join(this.storageDir, FILE_NAMES.LOCK_CLEANUP);
    this.onOwnershipChange = onOwnershipChange;
  }

  isOwner(): boolean {
    if (this.ownsLock && this.readLock()?.ownerId !== this.ownerId) this.setOwnership(false);
    return this.ownsLock;
  }

  // VS Code windows have separate extension hosts. Transfer the existing deadline
  // with the lease rather than starting another interval in the focused window.
  focus(): boolean {
    try {
      fs.mkdirSync(this.storageDir, { recursive: true });
      const current = this.readLock();
      if (current?.ownerId === this.ownerId && this.ownsLock) return false;
      this.writeLockAtomic({
        ownerId: this.ownerId,
        pid: process.pid,
        heartbeatAt: Date.now(),
        water: current?.water
      });
      this.setOwnership(true);
      return true;
    } catch (err) {
      this.logger.warn('Could not transfer scheduler: ' + String(err));
      return false;
    }
  }

  waterDeadline() {
    return this.readLock()?.water;
  }

  publishWater(water: WaterDeadline | undefined) {
    if (!this.ownsLock) return;
    const current = this.readLock();
    if (current?.ownerId !== this.ownerId) {
      this.setOwnership(false);
      return;
    }
    if (
      current.water?.at === water?.at &&
      current.water?.minutes === water?.minutes &&
      current.water?.snoozed === water?.snoozed
    )
      return;
    try {
      this.writeLockAtomic({ ...current, water });
    } catch (err) {
      this.logger.warn('Could not share hydration time: ' + String(err));
    }
  }

  start(): boolean {
    const acquired = this.tryAcquireOrRenew();
    if (!this.heartbeatTimer) {
      this.heartbeatTimer = setInterval(() => {
        this.tryAcquireOrRenew();
      }, this.heartbeatMs);
      this.heartbeatTimer.unref?.();
    }
    return acquired;
  }

  tryAcquireOrRenew(nowMs = Date.now()): boolean {
    try {
      fs.mkdirSync(this.storageDir, { recursive: true });

      if (this.ownsLock) {
        const current = this.readLock();
        if (current && current.ownerId === this.ownerId) {
          this.writeLockAtomic({
            water: current.water,
            ownerId: this.ownerId,
            pid: process.pid,
            heartbeatAt: nowMs
          });
          return true;
        }
        // Lost lock unexpectedly
        this.setOwnership(false);
      }

      if (this.tryCreateExclusiveLock(nowMs)) {
        this.setOwnership(true);
        return true;
      }

      const existing = this.readLock();
      const stale =
        !existing ||
        nowMs - existing.heartbeatAt > this.leaseTtlMs ||
        !isProcessAlive(existing.pid);

      if (stale && this.tryReclaimStaleLock(nowMs)) {
        this.setOwnership(true);
        return true;
      }

      this.setOwnership(false);
      return false;
    } catch (err) {
      this.logger.warn(`Scheduler lock coordination check error: ${String(err)}`);
      return this.ownsLock;
    }
  }

  release(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.ownsLock) {
      try {
        const current = this.readLock();
        if (current?.ownerId === this.ownerId) {
          fs.unlinkSync(this.lockPath);
        }
      } catch {
        // Ignore cleanup failure on shutdown
      }
      this.setOwnership(false);
    }
  }

  private tryCreateExclusiveLock(nowMs: number): boolean {
    let fd: number | null = null;
    try {
      fd = fs.openSync(this.lockPath, 'wx');
      const payload: LockRecord = {
        ownerId: this.ownerId,
        pid: process.pid,
        heartbeatAt: nowMs
      };
      fs.writeFileSync(fd, JSON.stringify(payload), 'utf8');
      return true;
    } catch (err) {
      if ((err as NodeJS.ErrnoException)?.code === 'EEXIST') {
        return false;
      }
      throw err;
    } finally {
      if (fd !== null) {
        fs.closeSync(fd);
      }
    }
  }

  private tryReclaimStaleLock(nowMs: number): boolean {
    let cleanupFd: number | null = null;
    try {
      cleanupFd = fs.openSync(this.cleanupLockPath, 'wx');
      const current = this.readLock();
      const stillStale =
        !current || nowMs - current.heartbeatAt > this.leaseTtlMs || !isProcessAlive(current.pid);
      if (stillStale) {
        try {
          fs.unlinkSync(this.lockPath);
        } catch (err) {
          if ((err as NodeJS.ErrnoException)?.code !== 'ENOENT') {
            return false;
          }
        }
        return this.tryCreateExclusiveLock(nowMs);
      }
      return false;
    } catch (err) {
      if ((err as NodeJS.ErrnoException)?.code === 'EEXIST') {
        // Check if cleanup lock itself is stale (> 10s)
        try {
          const stat = fs.statSync(this.cleanupLockPath);
          if (nowMs - stat.mtimeMs > 10_000) {
            fs.unlinkSync(this.cleanupLockPath);
          }
        } catch {
          // Ignore
        }
        return false;
      }
      return false;
    } finally {
      if (cleanupFd !== null) {
        fs.closeSync(cleanupFd);
        try {
          fs.unlinkSync(this.cleanupLockPath);
        } catch {
          // Ignore
        }
      }
    }
  }

  private readLock(): LockRecord | null {
    try {
      const raw = fs.readFileSync(this.lockPath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<LockRecord>;
      if (
        typeof parsed.ownerId === 'string' &&
        typeof parsed.pid === 'number' &&
        typeof parsed.heartbeatAt === 'number'
      ) {
        return parsed as LockRecord;
      }
      return null;
    } catch {
      return null;
    }
  }

  private writeLockAtomic(record: LockRecord): void {
    const tmp = `${this.lockPath}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(record), 'utf8');
    fs.renameSync(tmp, this.lockPath);
  }

  private setOwnership(next: boolean): void {
    if (this.ownsLock !== next) {
      this.ownsLock = next;
      this.logger.info(
        next ? 'Acquired active scheduler lock' : 'Scheduler running in standby mode'
      );
      this.onOwnershipChange?.(next);
    }
  }
}
