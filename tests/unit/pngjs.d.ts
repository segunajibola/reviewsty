// Minimal types for the parts of pngjs the unit tests use (decoding QR PNGs).
declare module "pngjs" {
  export const PNG: {
    sync: {
      read(buffer: Buffer): { width: number; height: number; data: Buffer };
    };
  };
}
