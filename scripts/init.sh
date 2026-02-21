#!/usr/bin/env bash
# ---------------------------------------------------------------------------
# init.sh — Bootstrap a new project from the starter-kit template.
#
# Prompts for app name, URL scheme, and optional bundle IDs, then rewrites
# Expo config and copies .env.example files so the new project is ready to
# configure with Supabase credentials.
#
# Usage:  make init   (or: bash scripts/init.sh)
# ---------------------------------------------------------------------------

set -euo pipefail

BOLD='\033[1m'
CYAN='\033[0;36m'
GREEN='\033[0;32m'
YELLOW='\033[0;33m'
NC='\033[0m'

REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
APP_JSON="$REPO_ROOT/apps/app/app.json"
API_ENV_EXAMPLE="$REPO_ROOT/apps/api/.env.example"
APP_ENV_EXAMPLE="$REPO_ROOT/apps/app/.env.example"

echo ""
echo -e "${BOLD}Project Initializer${NC}"
echo "========================================"
echo ""
echo "This script configures the template for a new client project."
echo ""

# ── 1. Collect inputs ────────────────────────────────────────────────────────

read -rp "App name (display name, e.g. \"Acme Rentals\"): " APP_NAME
if [[ -z "$APP_NAME" ]]; then
    echo "Error: App name is required."
    exit 1
fi

# Derive slug from name: lowercase, replace spaces/special chars with hyphens
DEFAULT_SLUG=$(echo "$APP_NAME" | tr '[:upper:]' '[:lower:]' | sed 's/[^a-z0-9]/-/g' | sed 's/--*/-/g' | sed 's/^-//;s/-$//')
read -rp "Expo slug [$DEFAULT_SLUG]: " EXPO_SLUG
EXPO_SLUG="${EXPO_SLUG:-$DEFAULT_SLUG}"

# Derive scheme from slug: remove hyphens
DEFAULT_SCHEME=$(echo "$EXPO_SLUG" | tr -d '-')
read -rp "URL scheme [$DEFAULT_SCHEME]: " URL_SCHEME
URL_SCHEME="${URL_SCHEME:-$DEFAULT_SCHEME}"

read -rp "iOS bundle ID (optional, e.g. com.acme.rentals): " IOS_BUNDLE
read -rp "Android package (optional, e.g. com.acme.rentals): " ANDROID_PACKAGE

echo ""

# ── 2. Update app.json ───────────────────────────────────────────────────────

echo -e "${CYAN}Updating${NC} apps/app/app.json..."

if ! command -v python3 >/dev/null 2>&1; then
    echo "Error: python3 is required to update app.json"
    exit 1
fi

python3 -c "
import json, sys

with open('$APP_JSON', 'r') as f:
    config = json.load(f)

expo = config['expo']
expo['name'] = '$APP_NAME'
expo['slug'] = '$EXPO_SLUG'
expo['scheme'] = '$URL_SCHEME'

ios_bundle = '$IOS_BUNDLE'
android_pkg = '$ANDROID_PACKAGE'

if ios_bundle:
    expo.setdefault('ios', {})['bundleIdentifier'] = ios_bundle

if android_pkg:
    expo.setdefault('android', {})['package'] = android_pkg

with open('$APP_JSON', 'w') as f:
    json.dump(config, f, indent=2)
    f.write('\n')

print('  name:   ' + expo['name'])
print('  slug:   ' + expo['slug'])
print('  scheme: ' + expo['scheme'])
if ios_bundle:
    print('  ios:    ' + ios_bundle)
if android_pkg:
    print('  android: ' + android_pkg)
"

echo ""

# ── 3. Copy .env.example files ───────────────────────────────────────────────

echo -e "${CYAN}Checking${NC} .env files..."

if [[ ! -f "$REPO_ROOT/apps/api/.env" ]]; then
    cp "$API_ENV_EXAMPLE" "$REPO_ROOT/apps/api/.env"
    echo "  Created apps/api/.env from .env.example"
else
    echo "  apps/api/.env already exists — skipped"
fi

if [[ ! -f "$REPO_ROOT/apps/app/.env.local" ]]; then
    cp "$APP_ENV_EXAMPLE" "$REPO_ROOT/apps/app/.env.local"
    echo "  Created apps/app/.env.local from .env.example"
else
    echo "  apps/app/.env.local already exists — skipped"
fi

echo ""

# ── 4. Next steps ────────────────────────────────────────────────────────────

echo -e "${GREEN}${BOLD}Done!${NC} Next steps:"
echo ""
echo "  1. Create a Supabase project at https://supabase.com/dashboard"
echo ""
echo "  2. Fill in your credentials:"
echo "     - apps/api/.env        (SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, DB_*)"
echo "     - apps/app/.env.local  (EXPO_PUBLIC_SUPABASE_URL, EXPO_PUBLIC_SUPABASE_ANON_KEY)"
echo ""
echo "  3. Apply SQL migrations to your Supabase project (in order):"
echo "     make supabase-migrate"
echo ""
echo "     Or manually paste each file from infra/supabase/sql/ into the"
echo "     Supabase Dashboard SQL Editor."
echo ""
echo "  4. Connect to EAS (for native builds):"
echo "     cd apps/app && npx eas init"
echo ""
echo "  5. Start local development:"
echo "     make setup-dev    # migrate local DB + start Django"
echo "     make app          # start Expo in another terminal"
echo ""
echo "  See docs/TEMPLATE_CHECKLIST.md for the full guide."
echo ""
