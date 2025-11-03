/**
 * Compress an image by cropping to exact dimensions and reducing quality
 * All images are cropped to 4:3 aspect ratio (8cm x 6cm equivalent)
 * This ensures consistent sizing in PDFs and reduces file size for faster uploads
 */
export async function compressImage(
  blob: Blob,
  targetWidth: number = 800,
  targetHeight: number = 600,
  quality: number = 0.7
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(blob);
    
    img.onload = () => {
      URL.revokeObjectURL(url);
      
      // Calculate scaling to fill target dimensions (cover, not contain)
      const scaleX = targetWidth / img.width;
      const scaleY = targetHeight / img.height;
      const scale = Math.max(scaleX, scaleY); // Use larger scale to fill
      
      // Calculate scaled dimensions
      const scaledWidth = img.width * scale;
      const scaledHeight = img.height * scale;
      
      // Calculate crop offset to center the image
      const cropX = (scaledWidth - targetWidth) / 2;
      const cropY = (scaledHeight - targetHeight) / 2;
      
      // Create canvas with exact target dimensions
      const canvas = document.createElement('canvas');
      canvas.width = targetWidth;
      canvas.height = targetHeight;
      
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Failed to get canvas context'));
        return;
      }
      
      // Draw image with high quality settings, cropped to center
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(
        img,
        -cropX, // x offset (negative to crop from left)
        -cropY, // y offset (negative to crop from top)
        scaledWidth,
        scaledHeight
      );
      
      // Convert to blob with compression
      canvas.toBlob(
        (compressedBlob) => {
          if (compressedBlob) {
            resolve(compressedBlob);
          } else {
            reject(new Error('Failed to compress image'));
          }
        },
        'image/jpeg',
        quality
      );
    };
    
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Failed to load image'));
    };
    
    img.src = url;
  });
}

/**
 * Get the size of a blob in human-readable format
 */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
}
