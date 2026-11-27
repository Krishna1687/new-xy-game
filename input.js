export const COMBINATION_WINDOW = 70;
const bufferedKeys = new Set(['KeyJ', 'KeyK', 'KeyU', 'KeyI']);
const gameplayKeys = new Set(['KeyA', 'KeyD', 'KeyW', 'KeyS', 'KeyL', ...bufferedKeys]);

// Only fresh J/K presses may transform. Modifiers can be held in advance,
// or arrive after an action key while that action is still buffered.
export class ArenaInput {
  constructor(game, now = () => performance.now()) {
    this.game = game;
    this.now = now;
    this.pending = new Map();
    this.slashHeld = false;
  }

  accepts(event) {
    return !event.defaultPrevented && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey &&
      !event.target?.closest?.('input, select, textarea, button, a, [contenteditable], [role="dialog"]');
  }

  keydown(event) {
    if (!this.accepts(event)) return;
    if (event.code === 'Escape' || event.code === 'KeyP') {
      if (event.repeat) return;
      if (this.game.mode === 'playing') { event.preventDefault(); this.game.pause(); }
      else if (this.game.mode === 'paused') { event.preventDefault(); this.game.resume(); }
      return;
    }
    if (this.game.mode !== 'playing' || !gameplayKeys.has(event.code)) return;
    event.preventDefault();
    if (event.repeat || this.game.keys.has(event.code)) return;
    this.press(event.code);
  }

  press(code) {
    const now = this.now();
    this.flush(now);
    this.game.keys.add(code);
    if (bufferedKeys.has(code)) this.pending.set(code, now);
    const keys = this.game.keys;
    if (this.pending.has('KeyJ') && this.pending.has('KeyK') && keys.has('KeyJ') && keys.has('KeyK')) {
      this.pending.delete('KeyJ');
      this.pending.delete('KeyK');
      this.slashHeld = false;
      this.game.useAbility('transform');
      return;
    }
    for (const [actionKey, modifier, action] of [
      ['KeyJ', 'KeyS', 'orbit'], ['KeyK', 'KeyS', 'drop'],
      ['KeyI', 'KeyS', 'laser'], ['KeyI', 'KeyW', 'burst'], ['KeyU', 'KeyW', 'cross-up'],
    ]) {
      if ((code === actionKey || code === modifier) && this.pending.has(actionKey) && keys.has(modifier)) {
        this.pending.delete(actionKey);
        this.game.useAbility(action);
      }
    }
    if (code === 'KeyS') this.game.syncGuard();
    if (code === 'KeyL') this.game.useAbility('dash');
  }

  keyup(event) {
    this.game.keys.delete(event.code);
    if (event.code === 'KeyJ') this.slashHeld = false;
    if (event.code === 'KeyK') this.game.releaseJump();
    if (event.code === 'KeyS') this.game.syncGuard();
  }

  flush(now = this.now()) {
    for (const [code, pressedAt] of this.pending) {
      if (now - pressedAt < COMBINATION_WINDOW) continue;
      this.pending.delete(code);
      if (code === 'KeyJ') {
        this.slashHeld = this.game.keys.has(code);
        this.game.useAbility('slash');
      } else if (code === 'KeyK') {
        this.game.jump();
        if (!this.game.keys.has(code)) this.game.releaseJump();
      } else this.game.useAbility(code === 'KeyU' ? 'cross' : 'nova');
    }
  }

  clear() {
    this.pending.clear();
    this.slashHeld = false;
  }
}
