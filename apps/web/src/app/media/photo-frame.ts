export type PhotoFrame = { left: number; top: number; size: number };
export type FramedPhoto = { frame: PhotoFrame; width: number; height: number };

export function frameStyle({ frame, width, height }: FramedPhoto) {
  return {
    width: width / frame.size * 100 + "%",
    height: height / frame.size * 100 + "%",
    left: -frame.left / frame.size * 100 + "%",
    top: -frame.top / frame.size * 100 + "%",
  };
}
