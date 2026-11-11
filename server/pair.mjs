import { getSettings } from './settings.mjs';
const settings = getSettings();
console.log(`Local bridge: ws://127.0.0.1:${settings.port}\nPairing token (paste into the Figma plugin):\n${settings.token}`);
