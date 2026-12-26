import helmet from 'helmet';

/**
 * Helmet's headers with a stricter content security policy. The API answers with JSON, so the
 * policy only matters for pages it serves itself: Swagger UI needs its own scripts and requests,
 * inline styles and data: images. Nothing may come from another site or frame these pages.
 */
export const securityHeaders = helmet({
  contentSecurityPolicy: {
    useDefaults: false,
    directives: {
      defaultSrc: ["'none'"],
      scriptSrc: ["'self'"],
      connectSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", 'data:'],
      baseUri: ["'none'"],
      formAction: ["'none'"],
      frameAncestors: ["'none'"],
    },
  },
  xFrameOptions: { action: 'deny' },
});
