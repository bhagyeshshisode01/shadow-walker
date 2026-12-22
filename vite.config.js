import { defineConfig } from 'vite';

// Relative base by default, so a build works from any folder. On Vercel the game is
// opened at theoddbloop.in/shadow-walker (no trailing slash), where relative paths
// would resolve to the site root, so the path is fixed there. vercel.json maps it back.
export default defineConfig({ base: process.env.VERCEL ? '/shadow-walker/' : './' });
