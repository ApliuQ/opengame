// Input: keyboard + mouse (pointer lock) + standard gamepad, mapped to camera-relative sim input.
const KEYMAP = {
  light: ['KeyJ'], heavy: ['KeyK'], dodge: ['Space'], sprint: ['ShiftLeft', 'ShiftRight'], heal: ['KeyR'], spell: ['KeyQ', 'Digit1'],
  lock: ['Tab', 'KeyL'], interact: ['KeyE', 'KeyF'], pause: ['Escape', 'KeyP']
};
const EDGE = ['light', 'dodge', 'heal', 'spell', 'lock', 'interact', 'pause'];
// Standard gamepad layout: A0 B1 X2 Y3 LB4 RB5 LT6 RT7 Back8 Start9 L3 10 R3 11 Dpad 12-15
const PAD = { light: [2, 5], heavy: [3, 7], dodge: [0], sprint: [1], heal: [12, 6], spell: [4], lock: [11], interact: [13], pause: [9, 8] };

export class Input {
  constructor(canvas) {
    this.canvas = canvas; this.keys = new Set(); this.mouse = { l: false, r: false };
    this.prev = {}; this.cur = {}; this.look = { dx: 0, dy: 0 }; this.sens = 1; this.invertY = false;
    this.locked = false; this.padActive = false; this.lastDevice = 'kbm'; this.enabled = true;
    addEventListener('keydown', (e) => { if (e.code === 'Tab') e.preventDefault(); this.keys.add(e.code); this.lastDevice = 'kbm'; });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => { this.keys.clear(); this.mouse.l = this.mouse.r = false; });
    canvas.addEventListener('mousedown', (e) => {
      this.lastDevice = 'kbm';
      if (!this.locked && this.enabled && this.wantLock) { canvas.requestPointerLock?.(); }
      if (e.button === 0) this.mouse.l = true; if (e.button === 2) this.mouse.r = true; if (e.button === 1) { this.mouse.m = true; e.preventDefault(); }
    });
    addEventListener('mouseup', (e) => { if (e.button === 0) this.mouse.l = false; if (e.button === 2) this.mouse.r = false; if (e.button === 1) this.mouse.m = false; });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('pointerlockchange', () => {
      const was = this.locked; this.locked = document.pointerLockElement === canvas;
      // Browsers swallow the first Esc to release pointer lock, so treat a lost lock as a pause request.
      if (was && !this.locked && this.wantLock) this.onLockLost?.();
    });
    addEventListener('mousemove', (e) => { if (this.locked) { this.look.dx += e.movementX * 0.0024 * this.sens; this.look.dy += e.movementY * 0.0024 * this.sens * (this.invertY ? -1 : 1); } });
  }
  lock() { this.wantLock = true; if (!this.locked) this.canvas.requestPointerLock?.(); }
  unlock() { this.wantLock = false; if (document.pointerLockElement) document.exitPointerLock(); }
  readPad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const g of pads) if (g && g.connected && g.mapping === 'standard') return g;
    for (const g of pads) if (g && g.connected) return g;
    return null;
  }
  // Raw button state for this frame (also used by UI navigation)
  sample(dt) {
    const k = (n) => KEYMAP[n].some((c) => this.keys.has(c));
    const s = {
      light: k('light') || this.mouse.l, heavy: k('heavy') || this.mouse.r, dodge: k('dodge'), sprint: k('sprint'), heal: k('heal'), spell: k('spell'),
      lock: k('lock') || !!this.mouse.m, interact: k('interact'), pause: k('pause'),
      up: this.keys.has('KeyW') || this.keys.has('ArrowUp'), down: this.keys.has('KeyS') || this.keys.has('ArrowDown'),
      left: this.keys.has('KeyA') || this.keys.has('ArrowLeft'), right: this.keys.has('KeyD') || this.keys.has('ArrowRight'),
      confirm: this.keys.has('Enter'), mx: 0, my: 0
    };
    s.mx = (s.right ? 1 : 0) - (s.left ? 1 : 0); s.my = (s.up ? 1 : 0) - (s.down ? 1 : 0);
    const g = this.readPad();
    if (g) {
      const b = (i) => g.buttons[i] && (g.buttons[i].pressed || g.buttons[i].value > 0.5);
      const dz = (v) => (Math.abs(v) < 0.18 ? 0 : (v - Math.sign(v) * 0.18) / 0.82);
      const lx = dz(g.axes[0] || 0), ly = dz(g.axes[1] || 0), rx = dz(g.axes[2] || 0), ry = dz(g.axes[3] || 0);
      let any = Math.abs(lx) + Math.abs(ly) + Math.abs(rx) + Math.abs(ry) > 0;
      for (const n in PAD) if (PAD[n].some(b)) { s[n] = true; any = true; }
      if (b(14)) { s.left = true; } if (b(15)) { s.right = true; }
      if (b(0)) s.confirm = true;
      if (lx || ly) { s.mx = lx; s.my = -ly; }
      if (b(12)) s.up = true; if (b(13)) s.down = true;
      if (ly < -0.6) s.up = true; if (ly > 0.6) s.down = true; if (lx < -0.6) s.left = true; if (lx > 0.6) s.right = true;
      this.look.dx += rx * 3.2 * dt * this.sens; this.look.dy += ry * 2.2 * dt * this.sens * (this.invertY ? -1 : 1);
      if (any) this.lastDevice = 'pad';
      this.padActive = true;
    } else this.padActive = false;
    this.prev = this.cur; this.cur = s;
    return s;
  }
  pressed(n) { return !!this.cur[n] && !this.prev[n]; }
  takeLook() { const l = this.look; this.look = { dx: 0, dy: 0 }; return l; }
  // Build sim input; camYaw = direction the camera looks (forward = (sin, cos)).
  simInput(camYaw) {
    const s = this.cur, fx = Math.sin(camYaw), fz = Math.cos(camYaw), rx = -Math.cos(camYaw), rz = Math.sin(camYaw);
    const o = { mx: fx * s.my + rx * s.mx, mz: fz * s.my + rz * s.mx, sprint: !!s.sprint, heavy: !!s.heavy, camYaw };
    for (const n of EDGE) if (n !== 'pause') o[n] = this.pressed(n);
    if (o.lock && this.mouse.m) this.mouse.m = false;
    return o;
  }
}
