import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readGstin } from '../src/kit/gstin.ts';

test('the check character of real Indian GST numbers fits, and one changed character does not', () => {
  // The first is in the global LEI register with its holder; the second is the usual textbook example.
  for (const n of ['09ADBFS0463K1ZX', '27AAPFU0939F1ZV']) {
    assert.equal(readGstin(n)!.fits, true, n);
    assert.equal(readGstin(n.replace('F', 'G'))!.fits, false, n);
  }
  assert.equal(readGstin('GSTIN 27 AAPFU0939F 1ZV')!.state, 'Maharashtra');
  assert.equal(readGstin('99AAPFU0939F1ZV')!.state, undefined);
});

test('other numbers are not taken for Indian ones', () => {
  for (const s of ['IE6388047V', 'DE129274202', 'L22210MH1995PLC084781', '12-3456789', 'W38RGI023J3WT1HWRP32', '']) assert.equal(readGstin(s), null, s);
});
