import sharp from "sharp";
import fs from "fs/promises";
import path from "path";

export interface CompressionOptions {
  width?: number;
  height?: number;
  quality?: number;
  format?: "jpeg" | "png" | "webp";
}

const DEFAULT_OPTIONS: CompressionOptions = {
  width: 800,
  height: 600,
  quality: 70,
  format: "jpeg",
};

export async function compressImage(
  filePath: string,
  options: CompressionOptions = {}
): Promise<{ success: boolean; originalSize: number; compressedSize: number; path: string }> {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  
  try {
    const stats = await fs.stat(filePath);
    const originalSize = stats.size;
    
    const ext = path.extname(filePath);
    const basename = path.basename(filePath, ext);
    const dirname = path.dirname(filePath);
    const tempPath = path.join(dirname, `${basename}_temp.${opts.format}`);
    
    await sharp(filePath)
      .resize(opts.width, opts.height, {
        fit: "cover",
        position: "center",
      })
      .jpeg({ quality: opts.quality })
      .toFile(tempPath);
    
    const compressedStats = await fs.stat(tempPath);
    const compressedSize = compressedStats.size;
    
    await fs.unlink(filePath);
    
    const finalPath = path.join(dirname, `${basename}.${opts.format}`);
    await fs.rename(tempPath, finalPath);
    
    return {
      success: true,
      originalSize,
      compressedSize,
      path: finalPath,
    };
  } catch (error) {
    console.error("Error compressing image:", error);
    throw error;
  }
}
