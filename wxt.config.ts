import { defineConfig } from 'wxt';

const REQUIRED_ENV = ['WXT_FIREBASE_API_KEY', 'WXT_FIREBASE_PROJECT_ID', 'WXT_FIREBASE_APP_ID'];

export default defineConfig({
  srcDir: 'src',
  modules: ['@wxt-dev/module-react'],
  hooks: {
    'build:before': () => {
      const missing = REQUIRED_ENV.filter((name) => !import.meta.env[name]);
      if (missing.length) throw new Error(`Missing in .env (see .env.example): ${missing.join(', ')}`);
    },
  },
  manifest: {
    name: 'Second Screen',
    description: 'Likes and comments for the exact episode or movie you are watching.',
    permissions: ['storage'],
    host_permissions: ['https://www.netflix.com/*'],
    action: { default_title: 'Toggle Second Screen' },
  },
});
