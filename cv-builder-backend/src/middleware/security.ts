import helmet from 'helmet';
import cors from 'cors';
import { Express } from 'express';


/**
 * Configure security headers using Helmet
 * @param app - Express application
 */
export const configureSecurity = (app: Express): void => {
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        scriptSrc: ["'self'"],
        imgSrc: ["'self'", 'data:', 'https:'],
      },
    },
  }));
};

/**
 * Configure CORS
 * @param app - Express application
 */
export const configureCORS = (app: Express): void => {
  app.use(cors({
    origin: process.env.FRONTEND_URL || 'http://localhost:3000',
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  }));
};



