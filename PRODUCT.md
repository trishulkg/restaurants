# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack
User's choice: Node, TypeScript, React, Postgres. Delegated: Vite, Tailwind, Fastify, Drizzle (see PLAN.md).

## Users
- **Guests** (phone): equally people seated at a table after scanning a QR code, and people ordering pickup from elsewhere. Neither situation leads.
- **Restaurant staff** (desktop or laptop): owner, manager, cashier and kitchen, running orders during service and editing the menu between services.

## Product Purpose
A white-label web app for restaurants. Guests order under the restaurant's own brand; staff manage menu, orders, payments and customer notifications in an internal app. Success: an order goes from a guest's phone to completed without staff leaving the app.

## Positioning
One platform, many restaurants. Each restaurant's name, logo and colour lead on its guest app; the platform's own name does not appear there.

## Operating Context
First market is Germany: +49 phone numbers, euro prices including VAT. German and English are both offered in both apps, with a visible switch (confirmed).

## Capabilities and Constraints
- Guests log in with phone number and one-time code, asked for only at checkout. During the demo period the code is the same for everyone.
- Staff log in with email and password.
- Pickup and dine-in only; no delivery in the first version (assumption).
- One location per restaurant (assumption).
- A tenant can choose any brand colour, so the interface must stay legible on all of them.
- Online payments and customer messages are simulated. The interface says so wherever it matters.
- Undecided: payment provider, SMS provider, platform name.

## Evidence on Hand
None. Demo restaurants are fictional. Do not fabricate reviews, ratings, awards or customer numbers.

## Product Principles
1. The restaurant's brand leads for guests; the order leads for staff.
2. Table and pickup guests are served equally from the first screen.
3. Ask for a login only when it is needed.
4. One tenant never sees another tenant's data.
