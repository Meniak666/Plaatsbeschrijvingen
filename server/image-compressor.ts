import sharp from "sharp";
import fs from "fs/promises";
import path from "path";

export interface CompressionOptions {
  width?: number;
  height?: number;
  quality?: number;
  format?: "jpeg" | "png" | "webp";
}

export interface CompressionResult {
  success: boolean;
  originalSize: number;
  compressedSize: number;
  path: string;
  filename: string;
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
): Promise<CompressionResult> {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  let tempPath: string | null = null;
  
  try {
    const stats = await fs.stat(filePath);
    const originalSize = stats.size;
    
    const ext = path.extname(filePath);
    const basename = path.basename(filePath, ext);
    const dirname = path.dirname(filePath);
    
    // Use the same base filename but with .jpeg extension
    const finalPath = path.join(dirname, `${basename}.${opts.format}`);
    tempPath = path.join(dirname, `${basename}_temp_${Date.now()}.${opts.format}`);
    
    // Compress to temporary file first
    await sharp(filePath)
      .resize(opts.width, opts.height, {
        fit: "cover",
        position: "center",
      })
      .jpeg({ quality: opts.quality })
      .toFile(tempPath);
    
    const compressedStats = await fs.stat(tempPath);
    const compressedSize = compressedStats.size;
    
    // Atomically move temp file to final location
    await fs.rename(tempPath, finalPath);
    tempPath = null; // Mark as successfully renamed
    
    // Only delete original after successful compression and rename
    // Skip deletion if original path is the same as final path (e.g., .jpeg files)
    if (filePath !== finalPath) {
      try {
        await fs.unlink(filePath);
      } catch (unlinkError) {
        // Log but don't fail if original can't be deleted
        console.error("Warning: Could not delete original file:", unlinkError);
      }
    }
    
    return {
      success: true,
      originalSize,
      compressedSize,
      path: finalPath,
      filename: path.basename(finalPath),
    };
  } catch (error) {
    // Clean up temp file if it exists
    if (tempPath) {
      try {
        await fs.unlink(tempPath);
      } catch (cleanupError) {
        console.error("Warning: Could not clean up temp file:", cleanupError);
      }
    }
    
    console.error("Error compressing image:", error);
    throw error;
  }
}
