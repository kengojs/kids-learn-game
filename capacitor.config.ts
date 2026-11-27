import type { CapacitorConfig } from '@capacitor/cli';

// appId is a placeholder: change it to your own reverse-domain id before the first store upload.
const config: CapacitorConfig = {
  appId: 'com.example.yulinghero',
  appName: '语灵勇者',
  webDir: 'dist',
  android: { backgroundColor: '#cdeccf' },
  // fullscreen game (MainActivity hides the system bars): the webview fills the whole screen, camera cut-out included.
  // The game letterboxes itself in the middle (Phaser FIT), so nothing important sits under the cut-out.
  plugins: { SystemBars: { insetsHandling: 'disable' } },
};

export default config;
