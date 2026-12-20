import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Hori, RestartHold } from './hori.ts';

function fixture() {
  const axes = [1/255, 0, 1/255, -1, -1, 1/255, 0, 0, 0, 0];
  const buttons = Array.from({ length: 14 }, () => ({ pressed: false }));
  const pad = { index: 0, axes, buttons };
  const wheel = new Hori();
  const read = () => wheel.read(pad, 1/60, false);
  read();
  return { axes, buttons, wheel, read };
}

test('untouched axes stay idle and steering tracks absolute travel', () => {
  const { axes, read } = fixture();
  axes.fill(0);
  assert.equal(read().throttle, 0);
  assert.equal(read().brake, 0);
  for (const value of [-1, -.5, 1/255, .5, 1]) {
    axes[0] = value;
    assert.equal(read().steering, value === 1/255 ? 0 : -value);
  }
});

test('lift to shift, brake wins and reconnect requires neutral', () => {
  const { buttons, axes, wheel, read } = fixture();
  buttons[4].pressed = true;
  assert.equal(read().gear, 'Reverse');
  buttons[4].pressed = false;
  axes[4] = 1;
  assert.equal(read().throttle, -1);
  buttons[5].pressed = true;
  axes[3] = 1;
  assert.equal(read().throttle, 0);
  assert.equal(read().brake, 1);
  axes[3] = -1;
  assert.equal(read().gear, 'Reverse');
  wheel.disconnect(0);
  assert.equal(read(), undefined);
  axes[4] = -1;
  buttons[5].pressed = false;
  read();
  assert.equal(read().throttle, 0);
});

test('face buttons hold, view changes and map turns fire once', () => {
  const { buttons, axes, read } = fixture();
  buttons[0].pressed = buttons[3].pressed = buttons[10].pressed = true;
  axes[5] = -1;
  const first = read().camera;
  assert.equal(first.rotateField, -1);
  assert.equal(first.view, 'Spotter');
  const held = read().camera;
  assert.equal(held.rotateField, 0);
  assert.equal(held.view, undefined);
  assert.equal(held.y, 1);
  assert.equal(held.pan, -1);
  assert.equal(held.zoom, 1);
  buttons.forEach(b => b.pressed = false);
  axes[5] = 1/255;
  assert.equal(read().camera, undefined);
});

test('restart requires release and a fresh hold after focus loss or disconnect', () => {
  const pad = { index: 0, buttons: Array.from({ length: 14 }, () => ({ pressed: false })) };
  const hold = new RestartHold();
  const poll = now => hold.poll(pad, now);
  poll(0);
  pad.buttons[4].pressed = pad.buttons[5].pressed = true;
  assert.equal(poll(10), false);
  assert.equal(poll(809), false);
  assert.equal(poll(810), true);
  assert.equal(poll(2000), false);
  pad.buttons[4].pressed = pad.buttons[5].pressed = false;
  poll(2100);
  pad.buttons[4].pressed = pad.buttons[5].pressed = true;
  poll(2200);
  hold.release();
  assert.equal(poll(3200), false);
  hold.poll(null, 3300);
  assert.equal(poll(4400), false);
});

test('rays toggles once per tap and only a deliberate hamburger hold restarts', () => {
  const { buttons, read } = fixture();
  const hold = new RestartHold();
  const pad = { index: 0, buttons };
  hold.poll(pad, 0);
  buttons[8].pressed = true;
  assert.equal(read().camera.expand, true);
  assert.equal(read().camera, undefined);
  assert.equal(hold.poll(pad, 1000, 8), false);
  assert.equal(hold.poll(pad, 1900, 8), false);
  buttons[8].pressed = false;
  buttons[9].pressed = true;
  assert.equal(read().camera, undefined);
  assert.equal(hold.poll(pad, 2000), false);
  assert.equal(hold.poll(pad, 2800), true);
  assert.equal(hold.poll(pad, 3800), false);
});
