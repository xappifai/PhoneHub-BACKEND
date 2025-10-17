exports.formatCurrency = (amount) => {
  return new Intl.NumberFormat('en-PK', {
    style: 'currency',
    currency: 'PKR',
    minimumFractionDigits: 0
  }).format(amount);
};

exports.getDateRange = (period) => {
  const endDate = new Date();
  let startDate = new Date();
  
  switch (period) {
    case 'day':
      startDate.setHours(0, 0, 0, 0);
      break;
    case 'week':
      startDate.setDate(startDate.getDate() - 7);
      break;
    case 'month':
      startDate.setMonth(startDate.getMonth() - 1);
      break;
    case 'year':
      startDate.setFullYear(startDate.getFullYear() - 1);
      break;
    default:
      startDate.setMonth(startDate.getMonth() - 1);
  }
  
  return { startDate, endDate };
};

exports.calculateExpiryDate = (cycle) => {
  const date = new Date();
  const months = cycle === 'annual' ? 12 : 1;
  date.setMonth(date.getMonth() + months);
  return date;
};

exports.sanitizeUser = (user) => {
  const sanitized = user.toObject ? user.toObject() : user;
  delete sanitized.password;
  delete sanitized.passwordResetToken;
  delete sanitized.loginAttempts;
  return sanitized;
};

exports.generateRandomString = (length = 32) => {
  return Math.random().toString(36).substring(2, length + 2);
};

