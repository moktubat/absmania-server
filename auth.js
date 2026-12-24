const { initializeApp } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");

const projectId = process.env.FIREBASE_PROJECT_ID;
if (!projectId) {
  throw new Error(
    "FIREBASE_PROJECT_ID is missing. Add it to .env (same value as VITE_projectId in the website)."
  );
}

// Verifying ID tokens only needs the project id, not a service account key
const auth = getAuth(initializeApp({ projectId }));

const adminEmails = (process.env.ADMIN_EMAILS || "")
  .split(",")
  .map((email) => email.trim().toLowerCase())
  .filter(Boolean);

// Requires a valid Firebase ID token. Handlers must take the member's identity
// from req.member, never from the body, query or headers.
const requireMember = async (req, res, next) => {
  const [scheme, token] = (req.headers.authorization || "").split(" ");
  if (scheme !== "Bearer" || !token) {
    return res.status(401).send({ message: "Please log in" });
  }
  try {
    const decoded = await auth.verifyIdToken(token);
    if (!decoded.email) {
      return res.status(403).send({ message: "This account has no email" });
    }
    req.member = {
      email: decoded.email,
      emailVerified: decoded.email_verified === true,
    };
  } catch (error) {
    if (error.code === "auth/internal-error") {
      console.error("Could not verify a token:", error.message);
      return res
        .status(503)
        .send({ message: "Login could not be checked. Please try again." });
    }
    return res
      .status(401)
      .send({ message: "Your session has expired. Please log in again." });
  }
  next();
};

// The email must also be verified: anyone can sign up with someone else's
// address and a password, but they can't confirm it.
const requireAdmin = [
  requireMember,
  (req, res, next) => {
    const { email, emailVerified } = req.member;
    if (!emailVerified || !adminEmails.includes(email.toLowerCase())) {
      return res.status(403).send({ message: "Admins only" });
    }
    next();
  },
];

module.exports = { requireMember, requireAdmin };
