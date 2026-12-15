export interface AudioPlaybackHandle {
  ready?: Promise<void>;
  stop(): Promise<void>;
  onComplete(callback: (error?: Error) => void): void;
}

export interface AudioAdapter {
  readonly platformName: string;
  isAvailable(): Promise<{ available: boolean; reason?: string }>;
  play(filePath: string, volume01: number): Promise<AudioPlaybackHandle>;
}
