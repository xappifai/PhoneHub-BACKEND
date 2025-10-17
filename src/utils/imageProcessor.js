const sharp = require('sharp');
const path = require('path');
const fs = require('fs').promises;

// Compress and resize image
exports.processImage = async (filePath, options = {}) => {
  const {
    width = 800,
    quality = 80,
    format = 'jpeg'
  } = options;
  
  try {
    const processedPath = filePath.replace(path.extname(filePath), `-processed${path.extname(filePath)}`);
    
    await sharp(filePath)
      .resize(width, null, {
        fit: 'inside',
        withoutEnlargement: true
      })
      .toFormat(format, { quality })
      .toFile(processedPath);
    
    // Delete original
    await fs.unlink(filePath);
    
    return processedPath;
  } catch (error) {
    console.error('Image processing error:', error);
    return filePath; // Return original if processing fails
  }
};

// Process multiple images
exports.processMultipleImages = async (files, options = {}) => {
  const processedPaths = [];
  
  for (const file of files) {
    const processed = await this.processImage(file.path, options);
    processedPaths.push(processed);
  }
  
  return processedPaths;
};

// Convert base64 to file
exports.base64ToFile = async (base64String, filename) => {
  const matches = base64String.match(/^data:image\/([a-zA-Z]+);base64,(.+)$/);
  
  if (!matches || matches.length !== 3) {
    throw new Error('Invalid base64 string');
  }
  
  const extension = matches[1];
  const data = matches[2];
  const buffer = Buffer.from(data, 'base64');
  
  const filepath = path.join('public/uploads/', `${filename}.${extension}`);
  await fs.writeFile(filepath, buffer);
  
  return filepath;
};

