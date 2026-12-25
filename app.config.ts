import type { ConfigContext, ExpoConfig } from 'expo/config';

// GitHub Pages serves the web app from a sub-folder; everything else uses the root.
export default ({ config }: ConfigContext): ExpoConfig => ({
  ...(config as ExpoConfig),
  experiments: { ...config.experiments, baseUrl: process.env.KINFOLK_BASE_PATH ?? '' },
});
