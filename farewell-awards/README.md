# The Farewell Awards

Zero-dependency Node.js voting site (beige + gold theme).

## Run
    node server.js          # http://localhost:3000

## Admin
Open `/admin-x7k9p2`. Default password is `farewell2025`.
Change it on Render: Environment -> add `ADMIN_PASSWORD` (and optionally `ADMIN_PATH`).

## Settings (environment variables)
- `ADMIN_PASSWORD` admin password (default farewell2025)
- `ADMIN_PATH`     secret admin URL (default /admin-x7k9p2)
- `LOCK_MODE`      `ip` (default) = one gender / one vote per IP.
                   `device` = tracked by browser cookie instead (use if many people share one Wi-Fi).
- `DATA_DIR`       where store.json is saved (point at a Render persistent disk to survive redeploys)

## Notes
- Names are seeded on the very first start only. After that, edit names in the admin panel.
- Render's free plan wipes files on every redeploy. Download a backup from the admin panel before redeploying.
