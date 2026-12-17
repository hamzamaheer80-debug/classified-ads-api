# Classified Ads REST API

Node.js, Express 5, MongoDB (Mongoose), and JWT.

**Live API:** `https://classified-ads-api-production.up.railway.app`

## Features

JWT registration/login, profile management, public categories with admin-managed subcategories, ads CRUD with ownership checks, favorites, search/filter/sort, pagination, request validation, and centralized error handling.

## Run locally

Requirements: Node.js 18 or newer and a MongoDB database.

1. Install dependencies: `npm install`
2. Create a local `.env` file with `MONGO_URI`, `JWT_SECRET`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD`. Set `PORT=5000` if you want to override the default.
3. Start the API: `npm run dev`
4. Open `http://localhost:5000/` to verify the health check.

The account registered with `ADMIN_EMAIL` receives the admin role only when registration uses the configured `ADMIN_PASSWORD`. Keep both values private; registration with the admin email and a different password is rejected.

## Deploy on Railway

1. Create a Railway project and deploy this repository as a service.
2. Add a MongoDB database (Railway MongoDB or MongoDB Atlas). Copy its connection string into the API service's `MONGO_URI` variable. If using Atlas, allow connections from Railway in the Atlas network access settings.
3. Set these variables in the Railway service's **Variables** page:
   - `MONGO_URI` — MongoDB connection string for the deployment database.
   - `JWT_SECRET` — long, unique, random secret; do not reuse a development value.
   - `ADMIN_EMAIL` — email for the initial administrator.
   - `ADMIN_PASSWORD` — strong password for the initial administrator registration.
   - `NODE_ENV=production` — recommended for production.
4. Railway uses `npm start`; `railway.json` configures the health check at `/`. The API listens on Railway's injected `PORT`.
5. Once the health check succeeds, register the administrator once with `POST https://classified-ads-api-production.up.railway.app/api/auth/register`, using the configured email and password. Do not include production credentials in source control or the Postman collection.
6. Import `postman_collection.json` into Postman; its `baseUrl` is set to the deployed service.

The service exits on startup if the database connection fails, so check the Railway deploy logs and database network/credentials if the health check does not pass.

## Test the API

Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in your local `.env`, ensure that the target API is using a test database, then run:

```sh
npm run test:api -- https://classified-ads-api-production.up.railway.app
```

The runner exercises the health check, registration/login, profile read/update, authorization failures, category create/read/update/delete, ad create/read/update/delete, search/filter/pagination, and favorites add/read/remove. It checks expected HTTP statuses and response success flags, reports failures, and refreshes `postman_collection.json` with the executed requests and Postman assertions. The test account is retained because there is no user deletion endpoint; created ads and categories are removed during the run. Use a disposable database when running against a deployed service.

For manual Postman runs, execute requests in order so the collection can save the returned user/admin tokens and resource IDs. Set `adminEmail` and `adminPassword` as local collection variables; keep secrets out of shared exports.

## Endpoints

| Method | Path | Access |
|---|---|---|
| POST | `/api/auth/register`, `/api/auth/login` | Public |
| GET, PUT | `/api/users/me` | User |
| GET | `/api/categories` | Public |
| POST, PUT, DELETE | `/api/categories[/:id]` | Admin |
| GET | `/api/ads`, `/api/ads/:id` | Public |
| POST, PUT, DELETE | `/api/ads[/:id]` | User (own ads) or admin |
| GET | `/api/favorites` | User |
| POST, DELETE | `/api/favorites/:adId` | User |

`GET /api/ads` query options: `q`, `category`, `location`, `minPrice`, `maxPrice`, `seller`, `sort` (`price_asc`, `price_desc`, `oldest`), `page`, and `limit` (maximum 50).

Send protected requests with `Authorization: Bearer <token>`.
