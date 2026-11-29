const safeMethods = new Set(["GET", "HEAD", "OPTIONS"]);

function originFromReferer(referer) {
  try {
    return new URL(referer).origin;
  } catch {
    return null;
  }
}

function requireTrustedOrigin(allowedOrigins) {
  const trustedOrigins = new Set(allowedOrigins);

  return (req, res, next) => {
    if (safeMethods.has(req.method)) return next();

    const origin = req.get("origin");
    const referer = req.get("referer");
    const requestOrigin = origin || (referer ? originFromReferer(referer) : null);
    const fetchSite = req.get("sec-fetch-site");

    if (
      (requestOrigin && !trustedOrigins.has(requestOrigin)) ||
      (!requestOrigin && fetchSite === "cross-site")
    ) {
      return res.status(403).json({ error: "Requests from this origin are not allowed." });
    }

    return next();
  };
}

module.exports = requireTrustedOrigin;
