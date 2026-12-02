import { test, expect, type Page } from '@playwright/test';

const api = 'http://127.0.0.1:8011/api';

async function signIn(page: Page, phone: string, role: 'candidate' | 'employer' | 'admin') {
  if (test.info().project.name === 'mobile-chromium') phone = phone.slice(0, -3) + '1' + phone.slice(-2);
  // Real OTP authentication, isolated API: no mocked routes or fabricated tokens.
  const dispatch = await page.request.post(`${api}/auth/otp/request`, { data: { phone } });
  expect(dispatch.ok(), await dispatch.text()).toBeTruthy();
  const code = (await dispatch.json()).debug_otp_code;
  const verification = await page.request.post(`${api}/auth/otp/verify`, { data: { phone, code, device_name: 'Playwright' } });
  expect(verification.ok(), await verification.text()).toBeTruthy();
  const auth = await verification.json();
  await page.context().addCookies([{ name: 'as_role', value: role, url: 'http://127.0.0.1:3011' }]);
  await page.addInitScript(({ token, user, role }) => {
    localStorage.setItem('as_auth_token', JSON.stringify(token));
    localStorage.setItem('as_auth_user', JSON.stringify({ id: String(user.id), role, name: user.name, phone: user.phone, roles: user.roles, phoneVerified: true }));
    localStorage.setItem('as_language', JSON.stringify('fr'));
  }, { ...auth, role });
  return auth.token as string;
}

test('candidate applies and recruiter sees the same application', async ({ page, browser }) => {
  const phone = '+212600111001';
  const token = await signIn(page, phone, 'candidate');
  const offers = await (await page.request.get(`${api}/offers`, { headers: { Authorization: `Bearer ${token}` } })).json();
  const offer = offers.data.find((o: { title: string }) => o.title === ('E2E Technician Berlin' + (test.info().project.name === 'mobile-chromium' ? ' Mobile' : '')));
  await page.goto(`/offres/${offer.id}`);
  await expect(page.getByRole('heading', { name: offer.title, level: 2, exact: true })).toBeVisible();
  const applications = await (await page.request.get(`${api}/candidate/applications`, { headers: { Authorization: `Bearer ${token}` } })).json();
  if (!applications.data.some((a: { job_offer_id: number }) => a.job_offer_id === offer.id)) {
    const saved = page.waitForResponse((r) => r.url().endsWith(`/offers/${offer.id}/apply`) && r.request().method() === 'POST');
    await page.getByRole('button', { name: /^Postuler$/ }).click();
    expect((await saved).status()).toBe(201);
  }
  await page.goto('/candidatures');
  await expect(page.getByText(offer.title).first()).toBeVisible();
  const recruiterContext = await browser.newContext();
  const recruiter = await recruiterContext.newPage();
  await signIn(recruiter, '+212600111002', 'employer');
  await recruiter.goto('http://127.0.0.1:3011/recruiter/candidatures');
  await expect(recruiter.getByText('Sara E2E').first()).toBeVisible();
  await recruiterContext.close();
});

test('centre changes persist and an expired session returns to sign-in', async ({ page }) => {
  await signIn(page, '+212600111003', 'admin');
  await page.goto('/amud/centre/leads');
  const name = `Prospect ${test.info().project.name}`;
  await page.getByRole('textbox', { name: /^Nom/ }).fill(name);
  await page.getByRole('button', { name: 'Ajouter le prospect' }).click();
  await expect(page.getByRole('cell', { name, exact: true }).first()).toBeVisible();
  await page.reload();
  await expect(page.getByRole('cell', { name, exact: true }).first()).toBeVisible();
  await page.unrouteAll();
  await page.route('**/api/auth/me', (route) => route.fulfill({ status: 401, contentType: 'application/json', body: '{"message":"Unauthenticated."}' }));
  await page.reload();
  await expect(page).toHaveURL(/auth-phone/);
});

test('an incomplete candidate cannot act on a marketplace page before onboarding', async ({ page }) => {
  const token = await signIn(page, '+212600111004', 'candidate');
  const offers = await (await page.request.get(`${api}/offers`, { headers: { Authorization: `Bearer ${token}` } })).json();
  await page.goto(`/offres/${offers.data[0].id}`);
  await expect(page).toHaveURL(/profile-creation\?step=1/);
  await expect(page.getByRole('button', { name: /^Postuler$/ })).toHaveCount(0);
});

test('a new candidate completes the account modal, which cannot be dismissed', async ({ page }) => {
  const token = await signIn(page, '+212600111005', 'candidate');
  await page.goto('/dashboard');
  const dialog = page.getByRole('dialog', { name: 'Complétez votre compte' });
  await expect(dialog).toBeVisible();

  // No close button, and neither Escape nor a click outside closes it.
  await expect(dialog.getByRole('button', { name: 'Fermer' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.mouse.click(5, 5);
  await expect(dialog).toBeVisible();

  // Name: validated, then saved, and the next step opens by itself.
  await dialog.getByLabel('Prénom', { exact: true }).fill('A1');
  await dialog.getByLabel('Nom', { exact: true }).fill('El Idrissi');
  await dialog.getByRole('button', { name: 'Continuer' }).click();
  await expect(dialog.getByText('Au moins 2 lettres, sans chiffres ni symboles.')).toBeVisible();
  await dialog.getByLabel('Prénom', { exact: true }).fill('Amina');
  await dialog.getByRole('button', { name: 'Continuer' }).click();

  // Email: a phone sign-in has none.
  const email = dialog.getByLabel('Adresse e-mail');
  await expect(email).toBeVisible();
  await email.fill('pas-un-email');
  await dialog.getByRole('button', { name: 'Continuer' }).click();
  await expect(dialog.getByText(/Saisissez une adresse e-mail valide/)).toBeVisible();
  await email.fill('e2e-001@example.com');
  await dialog.getByRole('button', { name: 'Continuer' }).click();
  await expect(dialog.getByText('Cette adresse est déjà utilisée par un autre compte.')).toBeVisible();
  await email.fill(`amina-${test.info().project.name}@example.com`);
  await dialog.getByRole('button', { name: 'Continuer' }).click();

  // Photo: optional.
  await expect(dialog.getByRole('heading', { name: 'Ajoutez une photo de profil' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Plus tard' }).click();
  await expect(dialog).toHaveCount(0);

  // Kept by the server: not shown again.
  await page.reload();
  await expect(page).toHaveURL(/profile-creation/);
  await expect(page.getByRole('dialog', { name: 'Complétez votre compte' })).toHaveCount(0);
  const state = await (await page.request.get(`${api}/candidate/onboarding`, { headers: { Authorization: `Bearer ${token}` } })).json();
  expect(state.complete).toBe(true);
  const profile = await (await page.request.get(`${api}/candidate/profile`, { headers: { Authorization: `Bearer ${token}` } })).json();
  expect([profile.first_name, profile.last_name]).toEqual(['Amina', 'El Idrissi']);
});

test('a candidate adds and removes a profile photo from their account', async ({ page }) => {
  await signIn(page, '+212600111001', 'candidate');
  await page.goto('/compte');
  const section = page.getByTestId('profile-photo-section');
  await expect(section.getByRole('button', { name: 'Ajouter une photo' })).toBeVisible();
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  await section.getByTestId('account-photo-input').setInputFiles({ name: 'me.png', mimeType: 'image/png', buffer: png });
  await expect(section.getByRole('img', { name: 'Votre photo de profil' })).toBeVisible();
  await section.getByRole('button', { name: 'Supprimer la photo' }).click();
  await expect(section.getByRole('button', { name: 'Ajouter une photo' })).toBeVisible();
});
