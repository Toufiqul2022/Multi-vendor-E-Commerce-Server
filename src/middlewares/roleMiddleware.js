const verifyRole = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user || (!allowedRoles.includes(req.user.role) && req.user.role !== "admin")) {
      return res.status(403).json({
        success: false,
        message: `Access denied: Role '${req.user ? req.user.role : "unknown"}' is not authorized to access this route`,
      });
    }
    next();
  };
};

module.exports = verifyRole;
