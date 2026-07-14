import mitt, { type Emitter } from "mitt";

type SizeEvents = {
  resize: void;
};

export default class Sizes {
  readonly emitter: Emitter<SizeEvents>;

  width: number;
  height: number;
  pixelRatio: number;

  constructor() {
    this.emitter = mitt<SizeEvents>();

    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.pixelRatio = this.getPixelRatio();

    window.addEventListener("resize", this.handleResize);
  }

  private readonly getPixelRatio = (): number => {
    return Math.min(window.devicePixelRatio, 2);
  };

  private readonly handleResize = (): void => {
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.pixelRatio = this.getPixelRatio();

    this.emitter.emit("resize");
  };

  destroy(): void {
    window.removeEventListener("resize", this.handleResize);
    this.emitter.all.clear();
  }
}
