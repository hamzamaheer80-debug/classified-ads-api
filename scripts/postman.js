// Calls every endpoint on your deployed API and saves a Postman collection with the real responses.
require('dotenv').config();
const fs = require('fs');
const base = (process.argv[2] || '').replace(/\/$/, '');
const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
if (!base || !ADMIN_EMAIL || !ADMIN_PASSWORD) {
  console.error('Set ADMIN_EMAIL and ADMIN_PASSWORD in .env, then: node scripts/postman.js https://classified-ads-api-production.up.railway.app');
  process.exit(1);
}
const adminEmail = ADMIN_EMAIL.trim().toLowerCase();
const vars = { baseUrl: base, adminEmail, adminPassword: ADMIN_PASSWORD };
const fill = (s) => s.replace(/{{(\$?\w+)}}/g, (_, k) => (k === '$timestamp' ? Date.now() : vars[k]));
const folders = {};
let failed = 0;

async function call(folder, name, method, path, {
  body, auth, save, check,
  expectStatus = method === 'POST' && path !== '/api/favorites/{{adId}}' ? 201 : 200,
  expectSuccess = true,
} = {}) {
  const headers = {};
  if (body) headers['Content-Type'] = 'application/json';
  if (auth) headers.Authorization = `Bearer {{${auth}}}`;
  const raw = body && JSON.stringify(body, null, 2);
  const res = await fetch(base + fill(path), {
    method,
    headers: Object.fromEntries(Object.entries(headers).map(([k, v]) => [k, fill(v)])),
    body: raw && fill(raw),
  });
  const json = await res.json().catch(() => ({}));
  const checkPassed = !check || check.run(json);
  const passed = res.status === expectStatus && json.success === expectSuccess && checkPassed;
  if (!passed) failed++;
  console.log(`${passed ? 'PASS' : 'FAIL'} ${res.status} ${method} ${path}${passed ? '' : ` (expected ${expectStatus}, success=${expectSuccess}${check && !checkPassed ? `, ${check.label} failed` : ''}; ${json.message || 'invalid response'})`}`);
  const event = [];
  const testExec = [
    `pm.test('HTTP ${expectStatus}', () => pm.response.to.have.status(${expectStatus}));`,
    `pm.test('success is ${expectSuccess}', () => pm.expect(pm.response.json().success).to.eql(${expectSuccess}));`,
  ];
  if (check) testExec.push(`pm.test('${check.label}', () => { ${check.postman} });`);
  event.push({ listen: 'test', script: { type: 'text/javascript', exec: testExec } });
  if (save) {
    const [key, field] = save;
    vars[key] = field.split('.').reduce((o, k) => o?.[k], json);
    if (vars[key] === undefined || vars[key] === null) {
      failed++;
      console.error(`FAIL ${name}: response field ${field} was missing`);
    }
    event[0].script.exec.push(`if (pm.response.code === ${expectStatus}) pm.collectionVariables.set('${key}', pm.response.json().${field});`);
  }
  const request = {
    method,
    header: Object.entries(headers).map(([key, value]) => ({ key, value })),
    url: '{{baseUrl}}' + path,
    ...(raw && { body: { mode: 'raw', raw, options: { raw: { language: 'json' } } } }),
  };
  (folders[folder] ||= []).push({ name, request, event, response: [{
    name: `${res.status} example`, originalRequest: request, status: res.statusText, code: res.status,
    _postman_previewlanguage: 'json', header: [{ key: 'Content-Type', value: 'application/json' }],
    body: JSON.stringify({ ...json, token: json.token && '<jwt>' }, null, 2),
  }] });
}

(async () => {
  const adminSetup = await fetch(`${base}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Admin', email: adminEmail, password: ADMIN_PASSWORD }),
  });
  if (![201, 409].includes(adminSetup.status)) {
    failed++;
    console.error(`FAIL admin account setup: expected 201 or 409, received ${adminSetup.status}`);
  }

  const user = { auth: 'token' }, admin = { auth: 'adminToken' };
  const password = 'secret123';

  await call('Health', 'Health Check', 'GET', '/');
  await call('Auth', 'Register', 'POST', '/api/auth/register', { body: { name: 'Demo User', email: 'demo{{$timestamp}}@example.com', password }, save: ['email', 'user.email'] });
  await call('Auth', 'Login', 'POST', '/api/auth/login', { body: { email: '{{email}}', password }, save: ['token', 'token'] });
  await call('Auth', 'Admin Login', 'POST', '/api/auth/login', { body: { email: '{{adminEmail}}', password: '{{adminPassword}}' }, save: ['adminToken', 'token'] });
  await call('Auth', 'Reject Admin Registration With Wrong Password', 'POST', '/api/auth/register', {
    body: { name: 'Unauthorized Admin', email: '{{adminEmail}}', password: 'incorrect-password' },
    expectStatus: 403, expectSuccess: false,
  });
  await call('Auth', 'Reject Invalid Login', 'POST', '/api/auth/login', {
    body: { email: '{{email}}', password: 'incorrect-password' }, expectStatus: 401, expectSuccess: false,
  });
  await call('Users', 'Get Profile', 'GET', '/api/users/me', {
    ...user,
    check: {
      label: 'Profile belongs to the registered account',
      run: (json) => json.data?.email === vars.email,
      postman: 'pm.expect(pm.response.json().data.email).to.eql(pm.collectionVariables.get("email"));',
    },
  });
  await call('Users', 'Update Profile', 'PUT', '/api/users/me', {
    ...user, body: { city: 'Karachi', phone: '03001234567' },
    check: {
      label: 'Profile update is persisted',
      run: (json) => json.data?.city === 'Karachi' && json.data?.phone === '03001234567',
      postman: 'pm.expect(pm.response.json().data.city).to.eql("Karachi"); pm.expect(pm.response.json().data.phone).to.eql("03001234567");',
    },
  });
  await call('Authorization', 'Reject Unauthenticated Profile', 'GET', '/api/users/me', { expectStatus: 401, expectSuccess: false });
  await call('Authorization', 'Reject Unauthenticated Category Creation', 'POST', '/api/categories', {
    body: { name: 'Unauthorized Category' }, expectStatus: 401, expectSuccess: false,
  });
  await call('Authorization', 'Reject User Category Creation', 'POST', '/api/categories', {
    ...user, body: { name: 'Unauthorized Category' }, expectStatus: 403, expectSuccess: false,
  });
  await call('Categories', 'Create Category', 'POST', '/api/categories', { ...admin, body: { name: 'Vehicles {{$timestamp}}' }, save: ['categoryId', 'data._id'] });
  await call('Categories', 'Create Subcategory', 'POST', '/api/categories', { ...admin, body: { name: 'Cars', parent: '{{categoryId}}' }, save: ['subcategoryId', 'data._id'] });
  await call('Categories', 'Update Subcategory', 'PUT', '/api/categories/{{subcategoryId}}', {
    ...admin, body: { name: 'Used Cars' },
    check: {
      label: 'Updated subcategory name is returned',
      run: (json) => json.data?.name === 'Used Cars',
      postman: 'pm.expect(pm.response.json().data.name).to.eql("Used Cars");',
    },
  });
  await call('Categories', 'List Categories', 'GET', '/api/categories', {
    check: {
      label: 'Created category appears in the list',
      run: (json) => Array.isArray(json.data) && json.data.some((category) => String(category._id) === String(vars.categoryId)),
      postman: 'pm.expect(pm.response.json().data.some((category) => category._id === pm.collectionVariables.get("categoryId"))).to.eql(true);',
    },
  });
  await call('Ads', 'Create Ad', 'POST', '/api/ads', { ...user, body: { title: 'Honda Civic 2018', description: 'Well maintained', price: 4500000, location: 'Karachi', category: '{{subcategoryId}}' }, save: ['adId', 'data._id'] });
  await call('Authorization', 'Reject Unauthenticated Ad Creation', 'POST', '/api/ads', {
    body: { title: 'Unauthorized Ad', description: 'Should not be created', price: 1, location: 'Karachi', category: '{{subcategoryId}}' },
    expectStatus: 401, expectSuccess: false,
  });
  await call('Ads', 'Get All Ads (paginated)', 'GET', '/api/ads?page=1&limit=10');
  await call('Ads', 'Get Ad', 'GET', '/api/ads/{{adId}}', {
    check: {
      label: 'Requested ad is returned',
      run: (json) => String(json.data?._id) === String(vars.adId),
      postman: 'pm.expect(pm.response.json().data._id).to.eql(pm.collectionVariables.get("adId"));',
    },
  });
  await call('Ads', 'Update Ad', 'PUT', '/api/ads/{{adId}}', {
    ...user, body: { price: 4300000 },
    check: {
      label: 'Ad price update is persisted',
      run: (json) => json.data?.price === 4300000,
      postman: 'pm.expect(pm.response.json().data.price).to.eql(4300000);',
    },
  });
  await call('Search', 'Search Ads', 'GET', '/api/ads?q=civic', {
    check: {
      label: 'Search returns the created ad',
      run: (json) => Array.isArray(json.data) && json.data.some((ad) => String(ad._id) === String(vars.adId)),
      postman: 'pm.expect(pm.response.json().data.some((ad) => ad._id === pm.collectionVariables.get("adId"))).to.eql(true);',
    },
  });
  await call('Search', 'Filter Ads', 'GET', '/api/ads?category={{categoryId}}&minPrice=1000&maxPrice=5000000&location=karachi&sort=price_asc', {
    check: {
      label: 'Filters include the created ad',
      run: (json) => Array.isArray(json.data) && json.data.some((ad) => String(ad._id) === String(vars.adId)),
      postman: 'pm.expect(pm.response.json().data.some((ad) => ad._id === pm.collectionVariables.get("adId"))).to.eql(true);',
    },
  });
  await call('Search', 'Reject Invalid Price Filter', 'GET', '/api/ads?minPrice=not-a-number', { expectStatus: 400, expectSuccess: false });
  await call('Favorites', 'Add Favorite', 'POST', '/api/favorites/{{adId}}', { ...user, expectStatus: 200 });
  await call('Favorites', 'View Favorites', 'GET', '/api/favorites', {
    ...user,
    check: {
      label: 'Favorites include the saved ad',
      run: (json) => Array.isArray(json.data) && json.data.some((ad) => String(ad._id) === String(vars.adId)),
      postman: 'pm.expect(pm.response.json().data.some((ad) => ad._id === pm.collectionVariables.get("adId"))).to.eql(true);',
    },
  });
  await call('Favorites', 'Remove Favorite', 'DELETE', '/api/favorites/{{adId}}', user);
  await call('Favorites', 'Verify Favorite Removed', 'GET', '/api/favorites', {
    ...user,
    check: {
      label: 'Removed ad is no longer a favorite',
      run: (json) => Array.isArray(json.data) && !json.data.some((ad) => String(ad._id) === String(vars.adId)),
      postman: 'pm.expect(pm.response.json().data.some((ad) => ad._id === pm.collectionVariables.get("adId"))).to.eql(false);',
    },
  });
  await call('Cleanup', 'Delete Ad', 'DELETE', '/api/ads/{{adId}}', user);
  await call('Cleanup', 'Delete Subcategory', 'DELETE', '/api/categories/{{subcategoryId}}', admin);
  await call('Cleanup', 'Delete Category', 'DELETE', '/api/categories/{{categoryId}}', admin);

  const variable = ['baseUrl', 'adminEmail', 'adminPassword', 'email', 'token', 'adminToken', 'categoryId', 'subcategoryId', 'adId']
    .map((key) => ({ key, value: key === 'baseUrl' ? base : '' }));
  fs.writeFileSync('postman_collection.json', JSON.stringify({
    info: { name: 'Classified Ads API', schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json' },
    variable,
    item: Object.entries(folders).map(([name, item]) => ({ name, item })),
  }, null, 2));
  console.log(failed ? `${failed} request(s) failed, fix and run again` : 'All passed. Saved postman_collection.json');
})();
