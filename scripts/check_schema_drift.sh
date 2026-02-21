#!/usr/bin/env bash
# ---------------------------------------------------------------------------
# check_schema_drift.sh — Verify that SQL migrations, Django migration, and
# Django models are all present and consistent.
#
# Usage:  ./scripts/check_schema_drift.sh   (or: make check-schema)
# Exit 0 = all good, Exit 1 = something is missing/wrong.
# ---------------------------------------------------------------------------

set -euo pipefail

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[0;33m'
CYAN='\033[0;36m'
BOLD='\033[1m'
NC='\033[0m' # No Color

REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SQL_DIR="$REPO_ROOT/infra/supabase/sql"
MODELS_FILE="$REPO_ROOT/apps/api/users/models.py"
MIGRATION_FILE="$REPO_ROOT/apps/api/users/migrations/0001_initial.py"
MIGRATION_INIT="$REPO_ROOT/apps/api/users/migrations/__init__.py"

errors=0
warnings=0

echo ""
echo -e "${BOLD}Schema Drift Check${NC}"
echo "========================================"
echo ""

# ── 1. Required SQL migration files ──────────────────────────────────────────

echo -e "${CYAN}[SQL Migrations]${NC} infra/supabase/sql/"

REQUIRED_SQL=(
    "001_create_profiles.sql"
    "002_create_workspaces.sql"
    "003_create_accounts.sql"
    "004_create_audit_logs.sql"
)

for sql_file in "${REQUIRED_SQL[@]}"; do
    if [[ -f "$SQL_DIR/$sql_file" ]]; then
        echo -e "  ${GREEN}OK${NC}  $sql_file"
    else
        echo -e "  ${RED}MISSING${NC}  $sql_file"
        ((errors++))
    fi
done

# Detect any additional SQL files beyond the required set
extra_files=""
for f in "$SQL_DIR"/*.sql; do
    [[ -f "$f" ]] || continue
    fname="$(basename "$f")"
    is_required=false
    for req in "${REQUIRED_SQL[@]}"; do
        [[ "$fname" == "$req" ]] && is_required=true && break
    done
    if ! $is_required; then
        extra_files="$extra_files  $fname"
    fi
done

if [[ -n "$extra_files" ]]; then
    echo ""
    echo -e "  ${CYAN}Additional migrations found:${NC}"
    for f in $extra_files; do
        echo "    $f"
    done
fi

echo ""

# ── 2. Django models file ────────────────────────────────────────────────────

echo -e "${CYAN}[Django Models]${NC} apps/api/users/models.py"

if [[ -f "$MODELS_FILE" ]]; then
    echo -e "  ${GREEN}OK${NC}  models.py exists"

    for model_class in "class Workspace" "class Account" "class AuditLog"; do
        if grep -q "$model_class" "$MODELS_FILE"; then
            echo -e "  ${GREEN}OK${NC}  $model_class found"
        else
            echo -e "  ${RED}MISSING${NC}  $model_class not found in models.py"
            ((errors++))
        fi
    done

    managed_false_count=$(grep -c 'managed = False' "$MODELS_FILE" || true)
    if [[ "$managed_false_count" -ge 3 ]]; then
        echo -e "  ${GREEN}OK${NC}  managed = False on all models ($managed_false_count found)"
    else
        echo -e "  ${YELLOW}WARN${NC}  Expected 3+ 'managed = False', found $managed_false_count"
        ((warnings++))
    fi
else
    echo -e "  ${RED}MISSING${NC}  models.py does not exist!"
    ((errors++))
fi

echo ""

# ── 3. Django migration mirror ───────────────────────────────────────────────

echo -e "${CYAN}[Django Migration]${NC} apps/api/users/migrations/"

if [[ -f "$MIGRATION_INIT" ]]; then
    echo -e "  ${GREEN}OK${NC}  __init__.py exists"
else
    echo -e "  ${RED}MISSING${NC}  __init__.py (Django won't discover migrations!)"
    ((errors++))
fi

if [[ -f "$MIGRATION_FILE" ]]; then
    echo -e "  ${GREEN}OK${NC}  0001_initial.py exists"

    for table_name in '"workspaces"' '"accounts"' '"audit_logs"'; do
        if grep -q "$table_name" "$MIGRATION_FILE"; then
            echo -e "  ${GREEN}OK${NC}  db_table = $table_name in migration"
        else
            echo -e "  ${RED}MISSING${NC}  db_table = $table_name not found in migration"
            ((errors++))
        fi
    done

    managed_true_count=$(grep -c '"managed": True' "$MIGRATION_FILE" || true)
    if [[ "$managed_true_count" -ge 3 ]]; then
        echo -e "  ${GREEN}OK${NC}  managed = True for test DB ($managed_true_count found)"
    else
        echo -e "  ${YELLOW}WARN${NC}  Expected 3+ '\"managed\": True', found $managed_true_count"
        ((warnings++))
    fi
else
    echo -e "  ${RED}MISSING${NC}  0001_initial.py does not exist!"
    ((errors++))
fi

echo ""

# ── 4. Summary ───────────────────────────────────────────────────────────────

echo "========================================"

if [[ $errors -gt 0 ]]; then
    echo -e "${RED}${BOLD}FAIL${NC}  $errors error(s), $warnings warning(s)"
    echo ""
    echo -e "${YELLOW}Checklist when changing schema:${NC}"
    echo "  1. Write/update the SQL migration in infra/supabase/sql/"
    echo "  2. Update the Django model in apps/api/users/models.py (managed = False)"
    echo "  3. Update the Django migration mirror in apps/api/users/migrations/0001_initial.py (managed = True)"
    echo "  4. Run: make test-api"
    echo ""
    exit 1
elif [[ $warnings -gt 0 ]]; then
    echo -e "${YELLOW}${BOLD}PASS with warnings${NC}  $warnings warning(s)"
    echo ""
    exit 0
else
    echo -e "${GREEN}${BOLD}PASS${NC}  All schema files are present and consistent."
    echo ""
    exit 0
fi
