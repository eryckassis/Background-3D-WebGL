import GUI from "lil-gui";

export default class Debug {
  readonly active: boolean;
  readonly ui: GUI | null;

  constructor() {
    this.active = window.location.hash === "#debug";
    this.ui = this.active ? new GUI() : null;
  }

  destroy(): void {
    this.ui?.destroy();
  }
}
