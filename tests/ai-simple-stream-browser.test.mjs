import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const app = process.env.APP_URL || 'http://127.0.0.1:5185'
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH || undefined
})
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
try {
  await page.goto(`${app}/login`, { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: /登\s*录/ }).click()
  await page.waitForURL(url => !url.pathname.includes('/login'))
  await page.goto(`${app}/system/user`, { waitUntil: 'networkidle' })
  await page.getByPlaceholder('请输入用户名称').waitFor()
  await page.locator('.ai-fab').click()
  await page.getByTestId('ai-assistant-panel').waitFor()
  await page.getByTestId('ai-assistant-new-conversation').click()
  await page.getByPlaceholder('告诉 AI 你想做什么…').fill('请把用户 ry 的用户名称改为 ry001')
  await page.getByRole('button', { name: '发送', exact: true }).click()
  await page.getByText(/不支持修改已有用户的登录账号 userName/).waitFor({ timeout: 30000 })
  assert.equal(await page.locator('.el-dialog:visible').count(), 0)
  console.log('AI_SIMPLE_STREAM_BROWSER_OK')
} catch (error) {
  await page.screenshot({ path: 'test-results/ai-simple-stream-browser-failure.png', fullPage: true }).catch(() => {})
  throw error
} finally {
  await browser.close()
}
