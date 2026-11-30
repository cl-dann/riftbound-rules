/* Működés lépésenként a kártya-ablakban: számozott lépések blokkonként, szabályszám linkkel. */
import { expect, test } from '@playwright/test';

test('kártya-ablak: Működés lépésenként (spell, trigger)', async ({ page }) => {
  await page.goto('/#kartya/falling-star');
  const how = page.locator('[role="dialog"] details.how');
  await expect(how.locator('summary')).toContainText('Működés lépésenként');
  await expect(how.locator('.how-b h4').first()).toHaveText('Kijátszás');
  await expect(how.locator('ol li').nth(4)).toContainText('Damage: "Deal 3 to a unit."');
  await expect(how.locator('ol li').nth(4).locator('a[data-ref="418"]')).toBeVisible();
  await page.goto('/#kartya/reksai-void-burrower');
  await expect(page.locator('[role="dialog"] details.how .how-b h4').first()).toHaveText('Triggered ability: "When you conquer"');
});
