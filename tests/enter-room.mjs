// Original indoor scenarios now enter through the same door as players.
export async function enterRoom(page) {
  const root=page.locator('#stage-root[data-scene]');
  await root.waitFor();
  if (await root.getAttribute('data-scene')==='plain') await page.locator('.trip-bar [data-trail=cross]').click();
  await page.locator('#stage-root[data-scene=cabin]:not(.trip-transition)').waitFor();
}

// Solo/duo is confirmed by the host, not by the optimistic hide on click.
export async function changeParty(page,duo) {
  await page.locator('#btn-toggle-duo').click();
  await page.locator('#btn-toggle-duo:enabled').filter({hasText:duo?'双宠':'单宠'}).waitFor();
  await page.locator('.cabin-pet[data-role=guest]').waitFor({state:duo?'visible':'hidden'});
}
