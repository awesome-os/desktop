/* SPDX-License-Identifier: BSD-3-Clause */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  B8G_ABI_MAGIC_V3,
  HilMsgType,
  decodeHilEnvelopes,
  encodeHilEnvelope,
  encodeInputPacket,
} from './remote-hil-mtls.mts';
import { emitSectiumLinuxFbC11 } from './sectium-linux-fb.mts';

describe('awesome-os/desktop/greeter — #101 Boot-Display 3-Line Rule & Remote HIL mTLS Framing', () => {
  it('embeds the 3-line /sys/firmware/efi + /dev/dri/card0 + /dev/fb0 probe directly in sectium-fb', () => {
    const cSrc = emitSectiumLinuxFbC11();
    assert.ok(cSrc.includes('sys_path_exists("/sys/firmware/efi")'));
    assert.ok(cSrc.includes('sys_path_exists("/dev/dri/card0")'));
    assert.ok(cSrc.includes('sys_path_exists("/dev/fb0")'));
    assert.ok(cSrc.includes('TUI + Remote HIL (MBR / Legacy BIOS)'));
    assert.ok(cSrc.includes('Graphical Sectium (UEFI GOP / DRM / fb0)'));
    assert.ok(cSrc.includes('TUI fallback + Remote HIL (Headless UEFI)'));
  });

  it('frames and decodes B8GF RLE frames + M/C/K input packets under B8G_ABI_MAGIC_V3 across partial chunks', () => {
    const fakeB8gf = Buffer.from('B8GF\x00\x04\x00\x00\x00\x03\x00\x00', 'binary');
    const movePkt = encodeInputPacket('M', 512, 384);
    const clickPkt = encodeInputPacket('C', 200, 150);
    const keyPkt = encodeInputPacket('K', '1'.charCodeAt(0));

    const wire = Buffer.concat([
      encodeHilEnvelope(HilMsgType.B8GF_FRAME, 1, fakeB8gf),
      encodeHilEnvelope(HilMsgType.INPUT_MOVE, 2, movePkt),
      encodeHilEnvelope(HilMsgType.INPUT_CLICK, 3, clickPkt),
      encodeHilEnvelope(HilMsgType.INPUT_KEY, 4, keyPkt),
    ]);

    // Simulate split TCP/TLS read boundary mid-frame
    const part1 = wire.subarray(0, 22);
    const part2 = wire.subarray(22);

    const first = decodeHilEnvelopes(part1);
    assert.equal(first.frames.length, 0);
    assert.equal(first.remainder.byteLength, 22);

    const second = decodeHilEnvelopes(Buffer.concat([first.remainder, part2]));
    assert.equal(second.remainder.byteLength, 0);
    assert.equal(second.frames.length, 4);
    assert.equal(second.frames[0].magic, B8G_ABI_MAGIC_V3);
    assert.equal(second.frames[0].msgType, HilMsgType.B8GF_FRAME);
    assert.deepEqual(second.frames[0].payload, fakeB8gf);
    assert.equal(second.frames[1].msgType, HilMsgType.INPUT_MOVE);
    assert.equal(second.frames[1].payload[0], 0x4d);
    assert.equal(second.frames[2].msgType, HilMsgType.INPUT_CLICK);
    assert.equal(second.frames[2].payload[0], 0x43);
    assert.equal(second.frames[3].msgType, HilMsgType.INPUT_KEY);
    assert.deepEqual(second.frames[3].payload, Buffer.from([0x4b, 0x31]));
  });

  it('rejects corrupted magic headers immediately', () => {
    const bad = Buffer.alloc(20, 0xaa);
    assert.throws(() => decodeHilEnvelopes(bad), /Invalid HIL envelope magic/);
  });
});
