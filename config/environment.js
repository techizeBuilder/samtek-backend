import dotenv from 'dotenv';

// Load environment-specific config
const nodeEnv = process.env.NODE_ENV || 'development';

if (nodeEnv === 'production') {
  dotenv.config({ path: '.env.production' });
} else {
  dotenv.config(); // defaults to .env
}

// Required settings (22 Dec 2026, GitHub clean-up): no address or secret is written in the code any more.
// A missing one stops the server here, naming it, instead of quietly using a value that was public on GitHub.
const envFile = nodeEnv === 'production' ? '.env.production' : '.env';
for (const name of ['MONGODB_URI', 'JWT_SECRET']) {
  if (!process.env[name]) throw new Error(`${name} is missing: add it to the server's ${envFile} file`);
}

export const config = {
  // Environment
  NODE_ENV: process.env.NODE_ENV || 'development',
  PORT: parseInt(process.env.PORT || '5000', 10),
  
  // Database
  MONGODB_URI: process.env.MONGODB_URI,
  
  // JWT
  JWT_SECRET: process.env.JWT_SECRET,
  
  // CORS Origins
  CORS_ORIGINS: nodeEnv === 'production' 
    ? ['https://sunrize.shrawantravels.com'] 
    : ['http://localhost:3000', 'http://localhost:5173', 'http://localhost:4173'],
    
  // API Base URL for frontend
  API_BASE_URL: process.env.VITE_API_BASE_URL || 'http://localhost:5000'
};

export default config;