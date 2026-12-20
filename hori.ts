// Chromium on macOS, PS4 mode, D-pad in right-stick mode. This is a raw
// Gamepad layout. The pedal buttons (6/7) duplicate the independent axes.
export type WheelCamera = {
  x: number; y: number; step: boolean; seconds: number;
  expand: boolean; pan: number; rotateField: number; zoom: number; view?: 'Spotter' | 'Overhead'; reset: boolean;
};
const square = 1 << 0, cross = 1 << 1, circle = 1 << 2, triangle = 1 << 3;
const reverse = 1 << 4, forward = 1 << 5, l3 = 1 << 10, r3 = 1 << 11;
// Provisional raw PS4 button numbers, pending a physical check.
const share = 1 << 8, optionsIndex = 9;
const bindings = share | square | cross | circle | triangle | reverse | forward | l3 | r3;

export type Gear = 'Forward' | 'Reverse';
export type WheelInput = {
  steering?: number; throttle: number; brake: number; gear?: Gear; camera?: WheelCamera;
};

export function horiPad() {
  try {
    return Array.from(navigator.getGamepads?.() ?? []).find(p => p?.connected && !p.mapping &&
      /Vendor: 0f0d Product: 0156/i.test(p.id) && p.axes.length === 10 && p.buttons.length === 14);
  } catch {
    // A frame without Gamepad permission must still support ordinary controls.
    return null;
  }
}

// Untouched axes initially read exactly zero. Once sampled, an 8-bit axis
// can never encode exactly zero between -1 and 1. Released pedals read -1.
const pedal = (axis: number) => axis === 0 ? 0 : Math.max(0, (axis + .98) / 1.98);
const direction = (axis: number) => Math.abs(axis) > .5 ? Math.sign(axis) : 0;

export class Hori {
  private index?: number;
  private ready = false;
  private steering = false;
  private buttons = 0;
  private direction = 0;
  private gear: Gear = 'Forward';

  disconnect(index: number) {
    if (index === this.index) this.release();
  }

  release() {
    this.ready = this.steering = false;
    this.index = undefined;
    this.gear = 'Forward';
  }

  read(pad: Gamepad | null | undefined, seconds: number, manual: boolean): WheelInput | undefined {
    if (!pad || pad.index !== this.index) this.release();
    if (!pad) return;
    this.index = pad.index;
    const [turn,, horizontal, stop, gas, vertical] = pad.axes;
    if (![turn, horizontal, stop, gas, vertical].every(v => Number.isFinite(v) && Math.abs(v!) <= 1)) {
      this.release();
      return;
    }
    const brake = pedal(stop!), throttle = pedal(gas!);
    if (manual) {
      this.release();
      // Even during keyboard takeover, a physical brake defeats acceleration.
      return brake ? { brake, throttle: 0 } : undefined;
    }
    const x = direction(horizontal!), y = direction(-vertical!);
    const buttons = pad.buttons.reduce((mask, b, i) => mask | (Number(b.pressed) << i), 0) & bindings;
    const steering = Math.abs(turn!) < .015 ? 0 : -turn!;
    const directionCode = x + 3 * y;
    const step = directionCode !== this.direction;
    this.direction = directionCode;
    const pressed = buttons & ~this.buttons;
    this.buttons = buttons;
    if (!this.ready) {
      this.ready = !(steering || throttle || brake || buttons || x || y);
      return;
    }
    if (steering) this.steering = true;
    // Require a fresh shift with the accelerator released. Never infer gear
    // from a pedal, and ignore simultaneous paddle presses.
    if (!throttle && (buttons & (reverse | forward)) !== (reverse | forward)) {
      if (pressed & reverse) this.gear = 'Reverse';
      if (pressed & forward) this.gear = 'Forward';
    }
    const pan = Number(!!(buttons & circle)) - Number(!!(buttons & square));
    const zoom = Number(!!(buttons & triangle)) - Number(!!(buttons & cross));
    const rotateField = pressed & (square | circle) ? pan : 0;
    const expand = !!(pressed & share);
    const view = pressed & l3 ? 'Spotter' : pressed & r3 ? 'Overhead' : undefined;
    return {
      gear: this.gear, steering: this.steering ? steering : undefined, brake,
      throttle: brake ? 0 : this.gear === 'Reverse' ? -throttle : throttle,
      camera: x || y || pan || zoom || view || expand ?
        { x, y, seconds, step, expand, pan, rotateField, zoom, view, reset: !!(pressed & triangle) } : undefined,
    };
  }
}

// Exclude all driving, camera and duplicate pedal buttons from assignment.
export function availableRestartButton(index: number) {
  return Number.isInteger(index) && index >= 8 && index < 14 && !(bindings & (1 << index));
}

function restartPressed(pad: Gamepad, extra?: number) {
  return pad.buttons[optionsIndex]?.pressed || (pad.buttons[4]?.pressed && pad.buttons[5]?.pressed) ||
    (extra !== undefined && availableRestartButton(extra) && pad.buttons[extra]?.pressed);
}

// The results screen can poll this independently of the driving loop.
// Require release before arming, including after a remount or lost focus.
export class RestartHold {
  private index?: number;
  private since?: number;

  release() {
    this.index = this.since = undefined;
  }

  poll(pad: Gamepad | null | undefined, now: number, extra?: number): boolean {
    if (!pad || pad.index !== this.index) this.release();
    if (!pad) return false;
    if (!restartPressed(pad, extra)) {
      this.index = pad.index;
      this.since = undefined;
    } else if (this.index === pad.index) {
      this.since ??= now;
      if (now - this.since >= 800) {
        this.release();
        return true;
      }
    }
    return false;
  }
}
