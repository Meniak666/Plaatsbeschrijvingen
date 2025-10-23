import type { Request, Response, NextFunction } from "express";

// Middleware to check if user is authenticated
export function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (req.isAuthenticated()) {
    return next();
  }
  
  return res.status(401).json({ 
    message: "Authentication required. Please log in." 
  });
}

// Middleware to check if user is NOT authenticated (for login/register pages)
export function requireNoAuth(req: Request, res: Response, next: NextFunction) {
  if (!req.isAuthenticated()) {
    return next();
  }
  
  return res.status(400).json({ 
    message: "You are already logged in." 
  });
}

// Optional auth middleware - doesn't block if not authenticated
export function optionalAuth(req: Request, res: Response, next: NextFunction) {
  next();
}
