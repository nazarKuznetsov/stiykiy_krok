"""Stop before upload if the production settings point at another database."""
import os
from pathlib import Path
import tomllib

with Path("wrangler.toml").open("rb") as source:
    config = tomllib.load(source)
prod = config["env"]["production"]
database = os.environ["TELEGRAM_DATABASE_ID"]
if config["name"] != "stiikyi-krok" or Path(config["pages_build_output_dir"]) != Path("site"):
    raise SystemExit("Unexpected Pages project or output directory")
if not database or not any(
    db["binding"] == "TELEGRAM_DB" and db["database_id"] == database
    for db in prod["d1_databases"]
):
    raise SystemExit("Unexpected production D1 binding")
if prod["vars"].get("CRM_STATS") != "true" or prod["vars"].get("CALLBACK_ENABLED") not in ("true", "false"):
    raise SystemExit("Check the production CRM flags before deploying")
print("PASS production project, directory, D1 binding and CRM flags")
