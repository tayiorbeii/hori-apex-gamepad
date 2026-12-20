# HORI Apex Gamepad adapter

Read the wired HORI Racing Wheel Apex in a browser game using the Gamepad API. This dependency-free TypeScript module is the input adapter used by Reverse Run. The game already includes it. Players need no downloads, driver, browser extension or local service.

## Play

1. Select PS4 mode before plugging in the wheel. Use the right-stick D-pad setting.
2. Open the game over HTTPS or localhost, focus it, and tap a wheel button. Center the wheel and release all inputs to arm the controls.
3. Lift off the accelerator and tap the left paddle for Reverse or the right paddle for Forward. The brake takes priority. Releasing the gas slows the truck.

Tested on Apple Silicon macOS in Burrow (Chromium) with USB `0f0d:0156`, an empty Gamepad mapping, 10 axes and 14 buttons. Other layouts and browsers are unverified.

| Input | Browser index | Reverse Run action |
| --- | --- | --- |
| Steering | Axis 0 | Left −1, center about 0.004, right +1. Adapter output is positive left. |
| Gas / brake | Axes 4 / 3 | Released −1, increasing with pressure. Ignore duplicate buttons 7 / 6. |
| Left / right paddle | Buttons 4 / 5 | Reverse / Forward. L1 and R1 send the same events. |
| D-pad | Axes 2 / 5 | Orbit in Spotter. Rotate hitch camera in Overhead. |
| Square / Circle | Buttons 0 / 2 | Pan left / right in Spotter. Rotate the playfield in Overhead. |
| Triangle / Cross | Buttons 3 / 1 | Zoom in / out in Spotter. Triangle resets both Overhead rotations. |
| Rays (Share) | Button 8, provisional | Toggle the expanded desktop view on press via `camera.expand`. |
| ☰ (Options) | Button 9, provisional | Hold for 0.8 seconds to restart. |
| L3 / R3 | Buttons 10 / 11 | Spotter / Overhead. L3 in Spotter changes sides. |

## Integrate

Copy [hori.ts](./hori.ts) into a TypeScript browser project. Poll from the game's existing animation loop. Pass elapsed seconds and whether keyboard or touch driving controls are active.

```ts
import { Hori, horiPad } from './hori';

const wheel = new Hori();
window.addEventListener('gamepaddisconnected', e => wheel.disconnect(e.gamepad.index));
window.addEventListener('blur', () => wheel.release());

function poll(seconds: number, manual: boolean) {
  return wheel.read(horiPad(), seconds, manual);
}
```

Use a fresh result each frame. An absent result clears wheel commands. Call `wheel.release()` on pause, reset and visibility loss, and suspend polling until play resumes. Clear any held host controls separately. Steering is an optional absolute fraction of lock. Throttle is signed target speed as a fraction of the selected gear's maximum. Brake is a pressure fraction. The host applies physics, renders views and handles camera commands. Continuous camera actions use elapsed time. Discrete actions fire once.

## Check

Run `npm test` with Node.js 24 or newer. Tests use synthetic data. No hardware or installation is required.

## Restart a level

Hold ☰ or both paddles for 0.8 seconds. Release before trying again. The Share and Options numbers still need hardware confirmation. To support this on a results screen, create a `RestartHold` instance and poll `hold.poll(horiPad(), performance.now())` about every 50 ms while focused, even when the physics loop stops. A true result requests one restart. Call `hold.release()` on blur, disconnect or visibility change.
