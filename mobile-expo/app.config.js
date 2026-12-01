const app = require('./app.json').expo;

module.exports = () => {
  const release = ['preview', 'production'].includes(process.env.EAS_BUILD_PROFILE);
  if (release) {
    for (const key of ['EXPO_PUBLIC_API_URL', 'EXPO_PUBLIC_WEB_URL']) {
      let url;
      try { url = new URL(process.env[key]); } catch { throw new Error(`${key} must be an absolute HTTPS URL for release builds.`); }
      if (url.protocol !== 'https:' || ['localhost', '127.0.0.1', '0.0.0.0', '::1'].includes(url.hostname)) {
        throw new Error(`${key} must point to a public HTTPS server for release builds.`);
      }
    }
  }
  return app;
};
