# Smart Inventory Management

A web app for tracking stock by batch, recording sales and spotting products that are about to run out or expire. Built with React, Vite and Firebase.

## Live demo: https://smartinventorymanagement-xi.vercel.app?_vercel_share=EhGn84bAhpaxxjTcxOMQsSE1HwuAf4y1

## Features

- **Authentication:** sign up, log in and log out. Each user sees only their own data.
- **Inventory:** add, edit and delete products, with SKU, category, prices and reorder level. Search and filter the list.
- **Batch tracking:** each product can hold several batches, each with its own quantity, cost price and expiry date.
- **Sales:** stock is taken from the earliest-expiring, non-expired batch first.
- **Dashboard:** today's sales, low-stock items, expiring batches and recent sales.
- **Reports:** revenue, cost, gross profit and units sold for a date range.
- **Stock forecast:** estimated days until a product runs out.

## How the forecast works

`days left = non-expired stock / average daily sales`

The average uses recent sales (up to the last 30 days). It is a simple moving-average estimate, not machine learning.

## Tech stack

- React and Vite
- Firebase Authentication
- Cloud Firestore

## Project structure

```
src/
  components/   Reusable UI (navbar, product form, alert badge)
  context/      Authentication state
  pages/        Dashboard, Inventory, Sales, Reports, Login
  services/     Firebase setup and Firestore functions
  utils/        Batch, date, expiry and forecast helpers
```
## Setup steps
- Run npm install.
- Create a Firebase project, then enable Email/Password sign-in and Firestore.
- Create .env.local with your VITE_FIREBASE_* values, and commit a .env.example with the names only.
- Publish firestore.rules.
- Run npm run dev.

## Tests

- Run `npm test` for the batch, expiry, sale quantity, and stock forecast unit tests.
- Run `npm run test:rules` for Firestore security rules tests using the local emulator. Java 21 or newer is required; Firebase downloads the emulator the first time.

## Known limitations

- Security rules do not validate the values inside each batch.
- Security rules do not enforce that a sale reduces stock; the app does this.
- Inventories cannot be shared between users.
- Each sale covers a single product.
