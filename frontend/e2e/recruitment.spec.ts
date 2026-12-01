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
