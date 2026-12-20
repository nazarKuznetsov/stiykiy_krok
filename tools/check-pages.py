"""Stop before upload if the production settings point at another database."""
import os
from pathlib import Path
import tomllib

path = Path("wrangler.toml")
source = path.read_text()
config = tomllib.loads(source)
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
# Wrangler can export an empty placement table when production inherits "off".
# Its deploy command rejects that same table. Omit only the empty override.
if prod.get("placement") == {} and config.get("placement", {}).get("mode") == "off":
    normalized = source.replace("[env.production.placement]\n", "", 1)
    del prod["placement"]
    if tomllib.loads(normalized) != config:
        raise SystemExit("Unexpected placement configuration")
    path.write_text(normalized)
print("PASS production project, directory, D1 binding and CRM flags")
