// Admin Configuration
module.exports = {
  // Valid admin authorization codes
  // In production, these should be stored in environment variables
  ADMIN_AUTHORIZATION_CODES: [
    'ADMIN2024',
    'VENDORHUB_ADMIN',
    'SUPER_ADMIN_2024',
    'MASTER_ADMIN'
  ],

  // Admin permissions
  ADMIN_PERMISSIONS: [
    'manage_vendors',
    'manage_subscriptions',
    'view_analytics',
    'manage_support',
    'system_settings'
  ],

  // Admin-specific settings
  ADMIN_SETTINGS: {
    // Maximum number of admin accounts
    MAX_ADMIN_ACCOUNTS: 10,
    
    // Admin session timeout (in hours)
    SESSION_TIMEOUT: 8,
    
    // Admin activity logging
    LOG_ADMIN_ACTIVITIES: true
  }
};
