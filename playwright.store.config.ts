import { defineConfig } from '@playwright/test';
// Play Store images only (npm run store:images). The phone UI bundle is served in-page, so no dev server.
export default defineConfig({
  testDir:'tests/store',testMatch:'*.ts',workers:1,
  use:{headless:true,viewport:{width:360,height:640},deviceScaleFactor:3,
    launchOptions:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE}:{}},
});
