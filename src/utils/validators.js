/**
 * Custom validators for business logic
 */

// Validate Pakistani phone number
exports.isValidPakistaniPhone = (phone) => {
  const pakistaniPhoneRegex = /^(\+92|0)?[0-9]{10}$/;
  return pakistaniPhoneRegex.test(phone.replace(/[\s-]/g, ''));
};

// Validate IMEI number (15 digits with Luhn algorithm)
exports.isValidIMEI = (imei) => {
  if (!/^\d{15}$/.test(imei)) return false;
  
  // Luhn algorithm validation
  let sum = 0;
  let double = false;
  
  for (let i = imei.length - 1; i >= 0; i--) {
    let digit = parseInt(imei[i]);
    
    if (double) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    
    sum += digit;
    double = !double;
  }
  
  return sum % 10 === 0;
};

// Validate subdomain format
exports.isValidSubdomain = (subdomain) => {
  const subdomainRegex = /^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/;
  return subdomainRegex.test(subdomain);
};

// Validate SKU format
exports.isValidSKU = (sku) => {
  // SKU should be alphanumeric with hyphens, 3-50 characters
  const skuRegex = /^[A-Z0-9-]{3,50}$/;
  return skuRegex.test(sku);
};

// Sanitize filename
exports.sanitizeFilename = (filename) => {
  return filename
    .replace(/[^a-zA-Z0-9.-]/g, '_')
    .toLowerCase()
    .substring(0, 100);
};

// Generate unique SKU
exports.generateSKU = (brand, model) => {
  const brandCode = brand.substring(0, 3).toUpperCase();
  const modelCode = model.replace(/\s+/g, '-').substring(0, 10).toUpperCase();
  const random = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `${brandCode}-${modelCode}-${random}`;
};

// Generate IMEI with Luhn check digit
exports.generateIMEI = () => {
  const digits = Array.from({ length: 14 }, () => Math.floor(Math.random() * 10)).join('');
  
  // Calculate Luhn check digit
  let sum = 0;
  let double = false;
  
  for (let i = digits.length - 1; i >= 0; i--) {
    let digit = parseInt(digits[i]);
    
    if (double) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    
    sum += digit;
    double = !double;
  }
  
  const checkDigit = (10 - (sum % 10)) % 10;
  return digits + checkDigit;
};

