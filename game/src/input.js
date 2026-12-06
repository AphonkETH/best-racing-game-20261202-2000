// Keyboard and mouse: arrows/WASD to drive, Space to drift, Shift to spend
// boost, R to restart, M to mute, Enter to start. Clicks land on menu buttons
// through the hit areas render.js reports.

export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.pressed = new Set();
    this.clicks = [];
    this.canvas = canvas;
    this.onKeyDown = (event) => {
      const gameKeys = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '];
      if (gameKeys.includes(event.key)) event.preventDefault();
      if (!event.repeat) this.pressed.add(event.key.toLowerCase());
      this.keys.add(event.key.toLowerCase());
    };
    this.onKeyUp = (event) => {
      this.keys.delete(event.key.toLowerCase());
    };
    this.onMouseDown = (event) => {
      const rect = canvas.getBoundingClientRect();
      const scaleX = canvas.width / rect.width;
      const scaleY = canvas.height / rect.height;
      this.clicks.push({
        x: (event.clientX - rect.left) * scaleX,
        y: (event.clientY - rect.top) * scaleY,
      });
    };
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    canvas.addEventListener('mousedown', this.onMouseDown);
  }

  held(key) {
    return this.keys.has(key);
  }

  wasPressed(key) {
    return this.pressed.has(key);
  }

  // Driving input for the player car this frame.
  drive() {
    return {
      up: this.held('arrowup') || this.held('w'),
      down: this.held('arrowdown') || this.held('s'),
      left: this.held('arrowleft') || this.held('a'),
      right: this.held('arrowright') || this.held('d'),
      handbrake: this.held(' '),
      boost: this.held('shift'),
    };
  }

  takeClicks() {
    const taken = this.clicks;
    this.clicks = [];
    return taken;
  }

  endFrame() {
    this.pressed.clear();
  }
}
