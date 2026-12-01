/* Működés lépésenként a kártya-ablakban: kézzel írt lépéssor (ws) a meta lapoknál, gépi blokkok a többinél, szabályszám linkkel. */
import { expect, test } from '@playwright/test';

test('kártya-ablak: Működés lépésenként (kézzel írt és gépi)', async ({ page }) => {
  await page.goto('/#kartya/reksai-void-burrower');
  const how = page.locator('[role="dialog"] details.how:not(.inter)');
  await expect(how.locator('summary')).toContainText('Működés lépésenként');
  await expect(how.locator('ol li').first()).toContainText('Amikor conquerelsz');
  await expect(how.locator('ol li').first().locator('a[data-ref="471.1"]')).toBeVisible();
  await page.goto('/#kartya/tibbers-annie');
  await expect(how.locator('.how-b h4').first()).toHaveText('Kijátszás');
  await expect(how.locator('.how-b h4').nth(1)).toHaveText('Triggered ability: "When you play me"');
  await expect(how.locator('ol li', { hasText: 'Damage: "deal 3 to all units at battlefields."' }).locator('a[data-ref="418"]')).toBeVisible();
});
