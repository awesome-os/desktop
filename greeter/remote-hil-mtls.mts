/* SPDX-License-Identifier: BSD-3-Clause */
/**
 * greeter/remote-hil-mtls.mts
 *
 * Zero-SSH Remote HIL Display Transport (`sectium-cloud-control-plane` mTLS framing
 * around `B8GF` RLE video frames and `M`/`C`/`K` input packets).
 *
 * Envelope Layout (16-byte header, little-endian, B8G_ABI_MAGIC_V3 = 0x33564742):
 *   offset  0: u32 magic        = 0x33564742 ("BGV3")
 *   offset  4: u16 version      = 1
 *   offset  6: u16 msgType      = 1 (B8GF_FRAME) | 2 (INPUT_MOVE) | 3 (INPUT_CLICK) | 4 (INPUT_KEY) | 5 (HEARTBEAT)
 *   offset  8: u32 seq          = monotonic frame/event sequence number
 *   offset 12: u32 payloadBytes = byte length of payload following this header
 *
 * Transport:
 *   - LAN / WAN / Cloud: TLS 1.3 mutual authentication (`requestCert: true`, `rejectUnauthorized: true`)
 *     over TCP — zero `sshd`, zero VNC, zero RDP, zero X11.
 *   - Local VM / Host IPC: `\\.\pipe\sectium-b8gf` / `/dev/ttyS1` / `AF_VSOCK` (B8G016 zero HTTP).
 */

import tls from 'node:tls';

export const B8G_ABI_MAGIC_V3 = 0x33564742;
export const HIL_ENVELOPE_HEADER_BYTES = 16;
export const HIL_PROTOCOL_VERSION = 1;
export const MAX_HIL_PAYLOAD_BYTES = 16 * 1024 * 1024;

export const HilMsgType = {
  B8GF_FRAME: 1,
  INPUT_MOVE: 2,
  INPUT_CLICK: 3,
  INPUT_KEY: 4,
  HEARTBEAT: 5,
} as const;

export type HilMsgTypeValue = (typeof HilMsgType)[keyof typeof HilMsgType];

export interface HilEnvelope {
  readonly magic: number;
  readonly version: number;
  readonly msgType: HilMsgTypeValue;
  readonly seq: number;
  readonly payload: Buffer;
}

export interface HilMtlsCredentials {
  readonly ca: string | Buffer;
  readonly cert: string | Buffer;
  readonly key: string | Buffer;
}

export function encodeHilEnvelope(
  msgType: HilMsgTypeValue,
  seq: number,
  payload: Uint8Array,
): Buffer {
  if (payload.byteLength > MAX_HIL_PAYLOAD_BYTES) {
    throw new Error(`HIL payload exceeds ${MAX_HIL_PAYLOAD_BYTES} bytes`);
  }
  const out = Buffer.allocUnsafe(HIL_ENVELOPE_HEADER_BYTES + payload.byteLength);
  out.writeUInt32LE(B8G_ABI_MAGIC_V3, 0);
  out.writeUInt16LE(HIL_PROTOCOL_VERSION, 4);
  out.writeUInt16LE(msgType, 6);
  out.writeUInt32LE(seq >>> 0, 8);
  out.writeUInt32LE(payload.byteLength >>> 0, 12);
  Buffer.from(payload.buffer, payload.byteOffset, payload.byteLength).copy(out, HIL_ENVELOPE_HEADER_BYTES);
  return out;
}

export function encodeInputPacket(
  kind: 'M' | 'C' | 'K',
  xOrChar: number,
  y = 0,
): Buffer {
  if (kind === 'K') {
    return Buffer.from([0x4b, xOrChar & 0xff]);
  }
  const buf = Buffer.allocUnsafe(5);
  buf[0] = kind === 'M' ? 0x4d : 0x43;
  buf.writeUInt16LE(xOrChar & 0xffff, 1);
  buf.writeUInt16LE(y & 0xffff, 3);
  return buf;
}

export function decodeHilEnvelopes(chunk: Buffer): { frames: HilEnvelope[]; remainder: Buffer } {
  const frames: HilEnvelope[] = [];
  let offset = 0;

  while (chunk.byteLength - offset >= HIL_ENVELOPE_HEADER_BYTES) {
    const magic = chunk.readUInt32LE(offset);
    if (magic !== B8G_ABI_MAGIC_V3) {
      throw new Error(`Invalid HIL envelope magic: 0x${magic.toString(16)} (expected 0x33564742)`);
    }
    const version = chunk.readUInt16LE(offset + 4);
    const msgType = chunk.readUInt16LE(offset + 6) as HilMsgTypeValue;
    const seq = chunk.readUInt32LE(offset + 8);
    const payloadBytes = chunk.readUInt32LE(offset + 12);
    if (payloadBytes > MAX_HIL_PAYLOAD_BYTES) {
      throw new Error(`HIL envelope payloadBytes ${payloadBytes} exceeds max ${MAX_HIL_PAYLOAD_BYTES}`);
    }
    const total = HIL_ENVELOPE_HEADER_BYTES + payloadBytes;
    if (chunk.byteLength - offset < total) break;

    const payload = Buffer.from(chunk.subarray(offset + HIL_ENVELOPE_HEADER_BYTES, offset + total));
    frames.push({ magic, version, msgType, seq, payload });
    offset += total;
  }

  return { frames, remainder: chunk.subarray(offset) };
}

export function createRemoteHilMtlsServer(
  creds: HilMtlsCredentials,
  onEnvelope: (env: HilEnvelope, socket: tls.TLSSocket) => void,
): tls.Server {
  return tls.createServer(
    {
      ca: creds.ca,
      cert: creds.cert,
      key: creds.key,
      requestCert: true,
      rejectUnauthorized: true,
      minVersion: 'TLSv1.3',
    },
    (socket) => {
      let pending: Buffer = Buffer.alloc(0);
      socket.on('data', (data: Buffer) => {
        pending = Buffer.concat([pending, data]);
        const { frames, remainder } = decodeHilEnvelopes(pending);
        pending = Buffer.from(remainder);
        for (const frame of frames) {
          onEnvelope(frame, socket);
        }
      });
    },
  );
}

export function connectRemoteHilMtlsClient(
  port: number,
  host: string,
  creds: HilMtlsCredentials,
  servername?: string,
): tls.TLSSocket {
  return tls.connect({
    port,
    host,
    ca: creds.ca,
    cert: creds.cert,
    key: creds.key,
    rejectUnauthorized: true,
    minVersion: 'TLSv1.3',
    ...(servername ? { servername } : {}),
  });
}
