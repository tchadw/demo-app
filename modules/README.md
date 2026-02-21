# Modules

This directory houses **business-specific vertical modules** built on top of
the canonical domain model (`workspaces`, `accounts`, `audit_logs`).

Each module is a self-contained feature area (rentals, store, taxi, bookings,
etc.) with its own SQL, API, and app code.

---

## Convention

```
modules/
├── README.md              ← you are here
├── <module_name>/
│   ├── sql/               ← Supabase SQL migrations for this module
│   │   └── 005_create_<table>.sql
│   ├── api/               ← Django models, serializers, views, tests
│   │   ├── models.py
│   │   ├── serializers.py
│   │   ├── views.py
│   │   ├── urls.py
│   │   └── tests/
│   └── app/               ← Expo/React Native screens, hooks, components
│       ├── screens/
│       ├── hooks/
│       └── components/
```

### Example: a "rentals" module

```
modules/
└── rentals/
    ├── sql/
    │   ├── 005_create_vehicles.sql
    │   └── 006_create_reservations.sql
    ├── api/
    │   ├── models.py          # Vehicle, Reservation (managed = False)
    │   ├── serializers.py
    │   ├── views.py
    │   ├── urls.py
    │   └── tests/
    │       └── test_vehicles.py
    └── app/
        ├── screens/
        │   └── VehicleListScreen.tsx
        ├── hooks/
        │   └── use-vehicles.ts
        └── components/
            └── VehicleCard.tsx
```

---

## Rules

1. **Every table must FK to `workspaces(id)`** — this keeps the single-tenant
   model future-proof for multi-workspace expansion.

2. **SQL is the source of truth** — write the Supabase migration first, then
   mirror it in Django with `managed = False`.

3. **SQL files live in two places:**
   - Core schema: `infra/supabase/sql/` (workspaces, accounts, audit_logs)
   - Module schema: `modules/<name>/sql/` (module-specific tables)

   Both sets are applied to Supabase in numeric order. Use a global numbering
   scheme across all directories (e.g., core uses 001-004, first module starts
   at 005).

4. **Django models** for modules can live either in the module's `api/` folder
   (registered as a separate Django app) or in the existing `users` app. Choose
   whichever keeps imports cleaner for your project size.

5. **Expo code** for modules lives in `modules/<name>/app/`. Reference it from
   your app routes as needed.

---

## Not yet implemented

This directory is a **convention placeholder**. No modules exist yet. When you
build your first vertical feature, create a subdirectory following the structure
above.

See `docs/TEMPLATE_CHECKLIST.md` section 5 for a worked example of adding a
new business module.
