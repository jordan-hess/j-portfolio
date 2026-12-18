import { resolve } from 'node:path';
import { defineConfig } from 'vite';

// Multi-page build: the 3D room plus the plain project pages (good for search engines)
const page = (path) => resolve(__dirname, path);

export default defineConfig({
    build: {
        rollupOptions: {
            input: {
                main: page('index.html'),
                projects: page('projects/index.html'),
                opshub: page('projects/opshub/index.html'),
                financialTracker: page('projects/financial-tracker/index.html'),
                tattooDen: page('projects/tattoo-den/index.html'),
                calculator: page('projects/calculator/index.html'),
            },
        },
    },
});
