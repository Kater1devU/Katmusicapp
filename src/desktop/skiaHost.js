// The base of the drawing library's objects on a computer, in place of its own (metro.config.js). There the drawing code
// has a memory of its own that JavaScript does not look after: a paint, a path or a recording that nobody uses any more
// stayed in it for good. The scenes make a few of them for every frame, and after some minutes of music that memory was
// full: the player and the theme went black together (28/12). Here what is made for one frame is freed with that frame
// (skiaView.tsx says when), and everything else once JavaScript has dropped it.
import { Host, getEnum, optEnum, throwNotImplementedOnRNWeb } from '@shopify/react-native-skia/lib/module/skia/web/Host';

export { Host, getEnum, optEnum, throwNotImplementedOnRNWeb };

// the kinds that are never shared between two of these objects, and that the drawing code does not free by itself
const OURS = new Set(['Paint', 'Path', 'PathBuilder', 'PictureRecorder', 'Picture', 'Shader', 'ImageFilter', 'ColorFilter', 'MaskFilter', 'PathEffect']);
const free = (box) => {
  const r = box.ref;
  if (r && typeof r === 'object' && typeof r.delete === 'function' && !(typeof r.isDeleted === 'function' && r.isDeleted())) r.delete();
};
const gone = new FinalizationRegistry((box) => {
  try {
    free(box);
  } catch {}
});

// what is made while a frame is being recorded. Recording never waits for anything: when the code that called it is done,
// so is the frame, also when it failed half-way
let making = null;
export function startFrame() {
  if (!making) queueMicrotask(() => (making = null));
  const outer = making;
  making = [];
  return outer;
}
export function endFrame(outer) {
  const made = making;
  making = outer;
  return made ?? [];
}

export class BaseHostObject extends Host {
  constructor(CanvasKit, ref, typename) {
    super(CanvasKit);
    this.__typename__ = typename;
    this.box = { ref }; // apart from the object, so that it is still at hand when the object is gone; a paint changes its ref
    if (OURS.has(typename)) {
      gone.register(this, this.box);
      making?.push(this);
    }
  }
  get ref() {
    return this.box.ref;
  }
  set ref(v) {
    this.box.ref = v;
  }
  dispose() {
    this[Symbol.dispose]();
  }
  [Symbol.dispose]() {
    free(this.box);
  }
}
export class HostObject extends BaseHostObject {
  static fromValue(value) {
    return value.ref;
  }
}
