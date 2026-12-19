# Restaurant platform

- Plan and phases: `PLAN.md`. Product facts: `PRODUCT.md`. Visual system: `DESIGN.md`.
- Build all UI with the Impeccable skill, in the existing "menu case" look. Reuse `packages/ui`.
- Every text exists in German and English (`createTexts`).
- Every table needs `restaurant_id`, the tenant policy, and foreign keys that include `restaurant_id`. Reach tenant data only through `withTenant`.
- Browser code imports `@trishul/shared`, never `@trishul/shared/server`.
- Before finishing: `npm run typecheck && npm test && npm run build`.
