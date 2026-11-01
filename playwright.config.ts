import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir:'tests/e2e',workers:1,fullyParallel:false,
  use:{storageState:{cookies:[],origins:[{origin:'http://127.0.0.1:3101',localStorage:[{name:'paipai-setup-later',value:'1'}]}]},baseURL:'http://127.0.0.1:3101',headless:true,viewport:{width:1440,height:1050},trace:'retain-on-failure',
    launchOptions:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE}:{}},
  webServer:{command:'npm run start -- --port 3101',url:'http://127.0.0.1:3101',reuseExistingServer:false,timeout:120000},
});
