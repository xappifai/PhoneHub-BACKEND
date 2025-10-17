/**
 * Subscription Plans Configuration
 * Centralized plan definitions for consistency across the application
 */

const PLANS = {
  FREE: {
    name: 'Free',
    slug: 'free',
    monthlyPrice: 0,
    annualPrice: 0,
    features: {
      maxProducts: 50,
      maxTransactionsPerMonth: 100,
      customDomain: false,
      themes: false,
      analytics: false,
      apiAccess: false,
      whiteLabel: false,
      prioritySupport: false,
      multiLocation: false
    },
    description: 'Perfect for getting started',
    displayFeatures: [
      '50 products',
      '100 transactions/month',
      'Basic storefront',
      'Email support'
    ]
  },
  
  BASIC: {
    name: 'Basic',
    slug: 'basic',
    monthlyPrice: 2500,
    annualPrice: 24000, // 20% discount
    features: {
      maxProducts: 200,
      maxTransactionsPerMonth: 500,
      customDomain: false,
      themes: true,
      analytics: false,
      apiAccess: false,
      whiteLabel: false,
      prioritySupport: true,
      multiLocation: false
    },
    description: 'Great for growing businesses',
    displayFeatures: [
      '200 products',
      '500 transactions/month',
      'Custom themes',
      'WhatsApp integration',
      'Priority support'
    ]
  },
  
  PRO: {
    name: 'Pro',
    slug: 'pro',
    monthlyPrice: 5000,
    annualPrice: 48000, // 20% discount
    features: {
      maxProducts: 1000,
      maxTransactionsPerMonth: -1, // unlimited
      customDomain: true,
      themes: true,
      analytics: true,
      apiAccess: false,
      whiteLabel: false,
      prioritySupport: true,
      multiLocation: true
    },
    description: 'Most popular for established stores',
    displayFeatures: [
      '1000 products',
      'Unlimited transactions',
      'Custom domain',
      'Advanced analytics',
      'Multi-location support',
      'Priority support'
    ],
    popular: true
  },
  
  PREMIUM: {
    name: 'Premium',
    slug: 'premium',
    monthlyPrice: 10000,
    annualPrice: 96000, // 20% discount
    features: {
      maxProducts: -1, // unlimited
      maxTransactionsPerMonth: -1, // unlimited
      customDomain: true,
      themes: true,
      analytics: true,
      apiAccess: true,
      whiteLabel: true,
      prioritySupport: true,
      multiLocation: true
    },
    description: 'Enterprise-level features',
    displayFeatures: [
      'Unlimited products',
      'Unlimited transactions',
      'Custom domain',
      'API access',
      'White-label branding',
      'Dedicated support',
      'Multi-location support'
    ]
  }
};

// Helper functions
const getPlanByName = (planName) => {
  const planKey = planName.toUpperCase();
  return PLANS[planKey] || PLANS.FREE;
};

const getAllPlans = () => {
  return Object.values(PLANS);
};

const validatePlanUpgrade = (currentPlan, newPlan) => {
  const planHierarchy = ['FREE', 'BASIC', 'PRO', 'PREMIUM'];
  const currentIndex = planHierarchy.indexOf(currentPlan.toUpperCase());
  const newIndex = planHierarchy.indexOf(newPlan.toUpperCase());
  
  return {
    isUpgrade: newIndex > currentIndex,
    isDowngrade: newIndex < currentIndex,
    isSame: newIndex === currentIndex
  };
};

const calculateProration = (currentPlan, newPlan, daysRemaining, totalDays) => {
  const currentPlanConfig = getPlanByName(currentPlan);
  const newPlanConfig = getPlanByName(newPlan);
  
  const currentMonthlyRate = currentPlanConfig.monthlyPrice;
  const newMonthlyRate = newPlanConfig.monthlyPrice;
  
  const unusedCredit = (currentMonthlyRate / totalDays) * daysRemaining;
  const newCharge = (newMonthlyRate / totalDays) * daysRemaining;
  
  return Math.max(0, newCharge - unusedCredit);
};

module.exports = {
  PLANS,
  getPlanByName,
  getAllPlans,
  validatePlanUpgrade,
  calculateProration
};

