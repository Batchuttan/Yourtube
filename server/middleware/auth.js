import jwt from "jsonwebtoken";

const JWT_SECRET = process.env.JWT_SECRET || "yourtube_secret_jwt_key_2026";

/**
 * Optional Auth Middleware:
 * If Authorization header (Bearer <token>) is present and valid, binds decoded user to req.user and req.userId.
 * Otherwise, falls back to body/query/params userId if provided, or "guest".
 * This prevents identity spoofing when token is present, while preserving backwards compatibility.
 */
export const authenticate = (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith("Bearer ")) {
      const token = authHeader.split(" ")[1];
      try {
        const decoded = jwt.verify(token, JWT_SECRET);
        req.user = decoded;
        req.userId = decoded.id || decoded._id;
        return next();
      } catch (err) {
        // Token provided but invalid
        return res.status(401).json({ message: "Invalid or expired authorization token." });
      }
    }

    // Fallback if no token provided
    req.userId = req.body?.userId || req.body?.userid || req.query?.userId || req.params?.userId || "guest";
    next();
  } catch (err) {
    next();
  }
};

/**
 * Strict Auth Middleware:
 * Requires a valid Bearer JWT token; returns 401 Unauthorized if missing or invalid.
 */
export const requireAuth = (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({ message: "Authentication required. Bearer token missing." });
    }
    const token = authHeader.split(" ")[1];
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    req.userId = decoded.id || decoded._id;
    next();
  } catch (err) {
    return res.status(401).json({ message: "Invalid or expired authorization token." });
  }
};

export const generateToken = (user) => {
  return jwt.sign(
    {
      id: user._id ? String(user._id) : user.id,
      email: user.email,
      name: user.name,
    },
    JWT_SECRET,
    { expiresIn: "7d" }
  );
};
