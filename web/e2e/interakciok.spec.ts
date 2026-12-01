/* Interakciók a kártya-ablakban: gépi esetek, kézi megjegyzések, forgatókönyv "Kipróbálom a Chainben" gombbal (#c=), 1300 és 390 px. */
import { expect, test } from '@playwright/test';

for (const w of [1300, 390]) {
  test(`The Ball: Interakciók és Kipróbálom a Chainben (${w} px)`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 900 });
    await page.goto('/#kartya/the-ball');
    const box = page.locator('[role="dialog"] details.inter');
    await box.locator('summary').first().click();
    await expect(box.locator('table.mt-t').first()).toContainText('Kill (a forrásra)');
    const sc = box.locator('.inter-sc li', { hasText: 'Deal 2 to enemy units here' }).first();
    await expect(sc.locator('a[data-ref="359.3.e.12"]')).toBeVisible();
    await sc.getByRole('link', { name: 'Kipróbálom a Chainben' }).click();
    await expect(page.locator('[role="dialog"]')).toHaveCount(0);
    await expect(page.locator('.view.on')).toContainText('Ravenbloom Prefect');
    await expect(page.locator('.view.on')).toContainText('Ignored');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(w);
  });
}

test('generált forgatókönyv: Pickpocket, Star-Crossed válasz, Kipróbálom a Chainben', async ({ page }) => {
  await page.goto('/#kartya/pickpocket');
  const box = page.locator('[role="dialog"] details.inter');
  await box.locator('summary').first().click();
  const sc = box.locator('.inter-sc li', { hasText: 'Star-Crossed' }).first();
  await expect(sc).toContainText('Mi fut le?');
  await sc.getByRole('link', { name: 'Kipróbálom a Chainben' }).click();
  await expect(page.locator('[role="dialog"]')).toHaveCount(0);
  await expect(page.locator('.view.on')).toContainText('Star-Crossed');
});

for (const w of [1300, 390]) {
  test(`Mi történik, ha... táblázat: Ravenbloom Student (${w} px)`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 900 });
    await page.goto('/#kartya/ravenbloom-student');
    const box = page.locator('[role="dialog"] details.inter');
    await box.locator('summary').first().click();
    const t = box.locator('table.mt-t').first();
    await expect(t).toContainText('A chainen, resolve előtt');
    await expect(t).toContainText('nem triggerel');
    /* teljes táblázat: mind a 15 effekt, minden cellában eredmény; a "Csak ami hat rá" kapcsoló alapból ki, bekapcsolva kevesebb sor */
    await expect(t).toContainText('Buff és buff elvétele');
    await expect(t.locator('td.mt-c-x').first()).toContainText('nem fordulhat elő');
    const all = await t.locator('tbody tr').count();
    const sw = box.getByLabel('Csak ami hat rá');
    await expect(sw).not.toBeChecked();
    await sw.check();
    await expect.poll(() => t.locator('tbody tr').count()).toBeLessThan(all);
    await sw.uncheck();
    await t.locator('td details summary').first().click();
    await expect(t.locator('td details[open] a[data-ref]').first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(w);
  });
}

test('Orianna, Lady of Clockwork: saját forgatókönyv, a The Ball forgatókönyvei nem itt; a választott gear sorai a táblázatban', async ({ page }) => {
  await page.goto('/#kartya/orianna-lady-of-clockwork');
  const box = page.locator('[role="dialog"] details.inter');
  await box.locator('summary').first().click();
  await expect(box.locator('.inter-sc li')).toHaveCount(1);
  await expect(box.locator('.inter-sc li')).toContainText('Star-Crossed');
  await expect(box).not.toContainText('Ravenbloom Prefect');
  const t = box.locator('table.mt-t', { hasText: 'Return (kézbe) (a célpont gearre (unit gear))' });
  await expect(t).toContainText('Ignored');
  await expect(t).toContainText('megszűnik');
});
