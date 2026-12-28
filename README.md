# Smart Inventory Management

A web app for tracking stock by batch, recording sales and spotting products that are about to run out or expire. Built with React, Vite and Firebase.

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

## Getting started

You need Node.js (a current LTS version), npm and a Firebase project with Authentication and Firestore enabled.

```bash
git clone https://github.com/YOUR-USERNAME/YOUR-REPO.git
cd YOUR-REPO
npm install
```

Add your Firebase web config in `src/services/firebase.js`, then publish the rules in `firestore.rules` from the Firebase console.

```bash
npm run dev      # start the development server
npm run build    # create a production build in dist/
```

## Project structure

```
src/
  components/   Reusable UI (navbar, product form, alert badge)
  context/      Authentication state
  pages/        Dashboard, Inventory, Sales, Reports, Login
  services/     Firebase setup and Firestore functions
  utils/        Batch, date, expiry and forecast helpers
```

## Deployment

The app can be deployed on Vercel using the Vite preset (build command `npm run build`, output directory `dist`). After deploying, add the Vercel domain under **Authentication > Settings > Authorized domains** in Firebase.

## Known limitations

- Security rules do not validate the values inside each batch.
- Security rules do not enforce that a sale reduces stock; the app does this.
- Inventories cannot be shared between users.
- Each sale covers a single product.
