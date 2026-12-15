import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { LIMITS } from '../config/constants';

export interface AudioFileInspection {
  valid: boolean;
  format: 'mp3' | 'wav' | 'unknown';
  durationSeconds: number | null;
  byteLength: number;
  error?: string;
}

const BITRATES_V1_L3 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0];
const BITRATES_V2_L3 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0];
const SAMPLE_RATES_V1 = [44100, 48000, 32000, 0];
const SAMPLE_RATES_V2 = [22050, 24000, 16000, 0];
const SAMPLE_RATES_V25 = [11025, 12000, 8000, 0];

function getId3v2Size(buf: Buffer): number {
  if (buf.length < 10 || buf.toString('ascii', 0, 3) !== 'ID3') {
    return 0;
  }
  const size =
    ((buf[6] & 0x7f) << 21) |
    ((buf[7] & 0x7f) << 14) |
    ((buf[8] & 0x7f) << 7) |
    (buf[9] & 0x7f);
  const flags = buf[5];
  const footer = (flags & 0x10) !== 0 ? 10 : 0;
  return Math.min(buf.length, 10 + size + footer);
}

function parseMp3Duration(buf: Buffer): { valid: boolean; durationSeconds: number | null } {
  let offset = getId3v2Size(buf);
  let totalDuration = 0;
  let validFrames = 0;

  while (offset + 4 <= buf.length) {
    if (buf[offset] !== 0xff || (buf[offset + 1] & 0xe0) !== 0xe0) {
      offset += 1;
      continue;
    }

    const header = buf.readUInt32BE(offset);
    const versionBits = (header >> 19) & 0x03;
    const layerBits = (header >> 17) & 0x03;
    const bitrateIdx = (header >> 12) & 0x0f;
    const sampleRateIdx = (header >> 10) & 0x03;
    const paddingBit = (header >> 9) & 0x01;

    // Layer III = 01, valid version != 01, valid bitrate & sample rate
    if (versionBits === 1 || layerBits !== 1 || bitrateIdx === 0 || bitrateIdx === 15 || sampleRateIdx === 3) {
      offset += 1;
      continue;
    }

    const isMpeg1 = versionBits === 3;
    const sampleRate = isMpeg1
      ? SAMPLE_RATES_V1[sampleRateIdx]
      : versionBits === 2
        ? SAMPLE_RATES_V2[sampleRateIdx]
        : SAMPLE_RATES_V25[sampleRateIdx];
    const bitrateKbps = isMpeg1 ? BITRATES_V1_L3[bitrateIdx] : BITRATES_V2_L3[bitrateIdx];

    if (!sampleRate || !bitrateKbps) {
      offset += 1;
      continue;
    }

    const samplesPerFrame = isMpeg1 ? 1152 : 576;
    const frameSize = Math.floor(((samplesPerFrame / 8) * bitrateKbps * 1000) / sampleRate) + paddingBit;

    if (frameSize < 21 || offset + frameSize > buf.length) {
      break;
    }

    validFrames += 1;
    totalDuration += samplesPerFrame / sampleRate;
    offset += frameSize;
  }

  if (validFrames < 3) {
    return { valid: false, durationSeconds: null };
  }

  return {
    valid: true,
    durationSeconds: Number(totalDuration.toFixed(2))
  };
}

function parseWavDuration(buf: Buffer): { valid: boolean; durationSeconds: number | null } {
  if (
    buf.length < 44 ||
    buf.toString('ascii', 0, 4) !== 'RIFF' ||
    buf.toString('ascii', 8, 12) !== 'WAVE'
  ) {
    return { valid: false, durationSeconds: null };
  }

  let offset = 12;
  let byteRate = 0;
  let dataSize = 0;

  while (offset + 8 <= buf.length) {
    const chunkId = buf.toString('ascii', offset, offset + 4);
    const chunkSize = buf.readUInt32LE(offset + 4);
    if (chunkId === 'fmt ' && offset + 24 <= buf.length) {
      byteRate = buf.readUInt32LE(offset + 16);
    } else if (chunkId === 'data') {
      dataSize = chunkSize;
      break;
    }
    offset += 8 + chunkSize + (chunkSize % 2);
  }

  if (byteRate <= 0 || dataSize <= 0) {
    return { valid: false, durationSeconds: null };
  }

  return {
    valid: true,
    durationSeconds: Number((dataSize / byteRate).toFixed(2))
  };
}

export async function inspectAudioFile(filePath: string): Promise<AudioFileInspection> {
  try {
    const stat = await fs.stat(filePath);
    if (!stat.isFile()) {
      return {
        valid: false,
        format: 'unknown',
        durationSeconds: null,
        byteLength: 0,
        error: 'Path is not a file.'
      };
    }
    if (stat.size === 0) {
      return {
        valid: false,
        format: 'unknown',
        durationSeconds: null,
        byteLength: 0,
        error: 'Audio file is empty.'
      };
    }
    if (stat.size > LIMITS.MAX_AUDIO_FILE_BYTES) {
      return {
        valid: false,
        format: 'unknown',
        durationSeconds: null,
        byteLength: stat.size,
        error: `Audio file exceeds maximum size limit (${Math.round(LIMITS.MAX_AUDIO_FILE_BYTES / (1024 * 1024))} MB).`
      };
    }

    const ext = path.extname(filePath).toLowerCase();
    if (ext !== '.mp3' && ext !== '.wav') {
      return {
        valid: false,
        format: 'unknown',
        durationSeconds: null,
        byteLength: stat.size,
        error: 'Unsupported audio format. Only MP3 and WAV files are supported.'
      };
    }

    const buf = await fs.readFile(filePath);
    if (ext === '.wav') {
      const wav = parseWavDuration(buf);
      return {
        valid: wav.valid,
        format: 'wav',
        durationSeconds: wav.durationSeconds,
        byteLength: stat.size,
        error: wav.valid ? undefined : 'Invalid WAV RIFF header.'
      };
    }

    const mp3 = parseMp3Duration(buf);
    return {
      valid: mp3.valid,
      format: 'mp3',
      durationSeconds: mp3.durationSeconds,
      byteLength: stat.size,
      error: mp3.valid ? undefined : 'Invalid or unreadable MP3 audio frames.'
    };
  } catch (err) {
    return {
      valid: false,
      format: 'unknown',
      durationSeconds: null,
      byteLength: 0,
      error: err instanceof Error ? err.message : String(err)
    };
  }
}
