/**
 * Pagination helper
 * @param {Object} model - Mongoose model
 * @param {Object} query - Query object
 * @param {Number} page - Page number
 * @param {Number} limit - Items per page
 * @param {String} sort - Sort field
 * @param {String} populate - Fields to populate
 * @returns {Object} Paginated results
 */
const paginate = async (model, query = {}, page = 1, limit = 20, sort = '-createdAt', populate = '') => {
  const skip = (parseInt(page) - 1) * parseInt(limit);
  
  let queryBuilder = model.find(query)
    .sort(sort)
    .skip(skip)
    .limit(parseInt(limit));
  
  if (populate) {
    queryBuilder = queryBuilder.populate(populate);
  }
  
  const [results, total] = await Promise.all([
    queryBuilder,
    model.countDocuments(query)
  ]);
  
  return {
    results,
    pagination: {
      currentPage: parseInt(page),
      totalPages: Math.ceil(total / parseInt(limit)),
      totalItems: total,
      itemsPerPage: parseInt(limit),
      hasNextPage: skip + results.length < total,
      hasPrevPage: page > 1
    }
  };
};

module.exports = { paginate };

