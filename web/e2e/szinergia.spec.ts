/* Együtt működik: a kártya-ablak blokkja (csoportok, ok, kattintásra a partner lapja, a közös legend kapcsoló, "Több"),
   a deck-építő ajánlásai ("Hozzáadás" a decklistába) és a "nincs kapcsolat" jelzés, 1300 és 390 px szélességben. */
import { expect, test } from '@playwright/test';

test('kártya-ablak: Együtt működik csoportokban, okkal; a partnerre kattintva annak lapja nyílik', async ({ page }) => {
  await page.goto('/#kartya/azir-emperor-of-the-sands');
  const syn = page.locator('[role="dialog"] .syn');
  await expect(syn.locator('h3')).toContainText('Együtt működik');
  await expect(syn.locator('.syn-g h4').first()).toHaveText('Token');
  const arise = syn.locator('.syn-grid li', { hasText: 'Arise!' });
  await expect(arise.locator('.syn-why')).toContainText('Sand Soldier tokent hoz létre; ez a lap a(z) Sand Soldier tokenekre épít.');
  await expect(arise.locator('.syn-meta a[data-ref="187.3"]')).toBeVisible();
  await expect(syn.locator('.syn-grid li')).toHaveCount(12);
  const legal = Number((await syn.locator('h3 .n').textContent())!.match(/\d+/)![0]);
  await syn.locator('label.chk input').uncheck();
  await expect(syn.locator('h3 .n')).toContainText('minden legend');
  const all = Number((await syn.locator('h3 .n').textContent())!.match(/\d+/)![0]);
  expect(all).toBeGreaterThan(legal);
  await syn.locator('label.chk input').check();
  await syn.locator('.syn-more').click();
  await expect(syn.locator('.syn-grid li')).toHaveCount(legal);
  await arise.locator('.syn-open').click();
  await expect(page.locator('[role="dialog"] h2').first()).toContainText('Arise!');
});

test('kártya-ablak: tiltott partner jelölve, a lista végén', async ({ page }) => {
  await page.goto('/#kartya/draven-glorious-executioner');
  const items = page.locator('[role="dialog"] .syn-grid li');
  await expect(items.last()).toContainText('Draven, Vanquisher');
  await expect(items.last().locator('.syn-chip.ban')).toHaveText('tiltott');
});

for (const w of [1300, 390]) {
  test(`deck-építő: ajánlott lapok és Hozzáadás, "nincs kapcsolat" jelzés (${w} px)`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 900 });
    await page.goto('/#deck');
    await page.locator('#deckin').fill('Legend:\n1 Azir, Emperor of the Sands\n\nChampion:\n1 Azir, Sovereign\n\nMainDeck:\n3 Arise!\n3 B.F. Sword\n3 Peak Guardian\n');
    const recs = page.locator('.drecs');
    await expect(recs.locator('h3')).toContainText('Ajánlott lapok a deckhez');
    await expect(recs.locator('li').first()).toBeVisible();
    await expect(page.locator('.drow', { hasText: 'Peak Guardian' }).locator('.chip.nosyn')).toHaveText('nincs kapcsolat');
    await expect(page.locator('.drow', { hasText: 'Arise!' }).locator('.chip.nosyn')).toHaveCount(0);
    const first = recs.locator('li').first();
    const name = (await first.locator('.nm').textContent())!;
    await first.getByRole('button', { name: 'Hozzáadás: ' + name }).click();
    await expect(page.locator('#deckin')).toHaveValue(new RegExp('\\n1 ' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\n'));
    await expect(recs.locator('li .nm', { hasText: name })).toHaveCount(0);
    const sw = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(sw).toBeLessThanOrEqual(w);
  });
}
