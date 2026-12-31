"""Rebuild aggregate-only field goal evaluation from the six pinned public files and card.

From frontend run uv run --no-project --with polars==2.2.0 --with xgboost==3.2.0 scripts/model-holdout.py DIRECTORY.
Supply copies matching the manifest. If a release changes, review the new split before updating pins.
"""
import hashlib
import json
import sys
from pathlib import Path

import numpy as np
import polars as pl
import xgboost as xgb

PINS = {
    "cfb_model_artifacts/fg_model.card.json": "4b0fbe63c98908b7b2b628b62cfabbbca22f05f84f8641ae7f4cbfcd521ed783",
    "espn_cfb_model_pbp/cfb_pbp_train_2024.parquet": "d88b46a9399c31358b1e128032c5150b5588b42a5931c36ae68d672c08e98401",
    "espn_cfb_model_pbp/cfb_pbp_train_2025.parquet": "cb9c3791951e5c689d2a3aed11a6787cf53b4113e6b4127e31e70fe465ac4815",
    "espn_cfb_model_pbp/cfb_pbp_train_2026.parquet": "6ab66a0da39c25b0de476a4d1d4ba7974f9aa58d41e294e845b7802d3c12a751",
    "cfb_schedules/cfb_schedules_2024.parquet": "71408bd515f72340637d32a55991747b45e57bd3764fd7217c6657d7fa4b84fc",
    "cfb_schedules/cfb_schedules_2025.parquet": "dce2e87b1150496d852f7042aa1a30ed1311842b7e12e64c6b492f9270599a91",
    "cfb_schedules/cfb_schedules_2026.parquet": "32e92f030bdb465760e63331a7b9221b4406794b1b453431bd759d7aa883f069",
}
ROOT = Path(sys.argv[1])
FLOOR = 30
for key, expected in PINS.items():
    if hashlib.sha256((ROOT / Path(key).name).read_bytes()).hexdigest() != expected:
        raise ValueError(f"Unexpected source checksum for {key}")
card = json.loads((ROOT / "fg_model.card.json").read_text("utf8"))
if xgb.__version__ != card["xgboost_version"]:
    raise ValueError("Use the model card version of XGBoost")


def attempts(year):
    yards = "start.yardsToEndzone"
    rows = pl.read_parquet(ROOT / f"cfb_pbp_train_{year}.parquet",
                           columns=["season", "game_id", "fg_attempt", "fg_made", yards])
    games = pl.read_parquet(ROOT / f"cfb_schedules_{year}.parquet", columns=["game_id", "start_date"])
    kicks = (rows.filter(pl.col("fg_attempt"), pl.col(yards).is_between(1, 55))
             .rename({yards: "yards_to_goal"})
             .join(games, on="game_id", how="left", validate="m:1", maintain_order="left"))
    if sum(kicks.null_count().row(0)) or kicks["season"].unique().to_list() != [year]:
        raise ValueError(f"Incomplete release for {year}")
    return kicks


def describe(rows):
    return dict(first=rows["start_date"].min()[:10], last=rows["start_date"].max()[:10],
                attempts=len(rows), games=rows["game_id"].n_unique())


def matrix(rows, train=False):
    # The sample is entirely in era 3 (2021 onward).
    x = np.column_stack([rows["yards_to_goal"].to_numpy(), np.zeros((len(rows), 3)), np.ones(len(rows))])
    y = rows["fg_made"].to_numpy() if train else None
    return xgb.DMatrix(x, label=y, feature_names=card["features"], nthread=1)


train = pl.concat([attempts(2024), attempts(2025)])
test = attempts(2026)
overlap = len(set(train["game_id"]) & set(test["game_id"]))
if overlap or describe(train)["last"] >= describe(test)["first"]:
    raise ValueError(f"Unsafe evaluation split. Shared games: {overlap}.")
fit = xgb.train(dict(card["hyperparameters"], seed=0, nthread=1), matrix(train, True), card["num_boost_round"])
p = fit.predict(matrix(test)).astype(float)
y = test["fg_made"].to_numpy().astype(float)
yards = test["yards_to_goal"].to_numpy()
errors = (p - y) ** 2


def group(label, keep):
    row = dict(label=label, attempts=int(keep.sum()))
    if row["attempts"] >= FLOOR:
        row.update(predicted=float(p[keep].mean()), observed=float(y[keep].mean()), brier=float(errors[keep].mean()))
    else:
        row.update(predicted=None, observed=None, brier=None)
    return row


bins = np.minimum((p * 5).astype(int), 4)
base = float(train["fg_made"].mean())
manifest = dict(
    recipe=card["trained_date"], xgboost=xgb.__version__, seed=0,
    attribution="ESPN via SportsDataverse · CC BY 4.0",
    sample="Field goal attempts with 1–55 yards to goal. Training seasons 2024–25. Frozen evaluation on 2026.",
    training=describe(train), evaluation=describe(test), sharedGames=overlap, minimum=FLOOR,
    modelSha256=hashlib.sha256(fit.save_raw()).hexdigest(), sources=PINS,
    brier=float(errors.mean()), baselineRate=base, baselineBrier=float(((base - y) ** 2).mean()),
    withoutLargestError=float(np.delete(errors, errors.argmax()).mean()),
    calibration=[group(f"{20*i}–{20*i+20}%", bins == i) for i in range(5)],
    yardage=[group(f"{a}–{b}", (yards >= a) & (yards <= b)) for a, b in [(1, 19), (20, 29), (30, 39), (40, 49), (50, 55)]],
)
Path("content/modelHoldout.json").write_text(json.dumps(manifest, indent=2, ensure_ascii=False,
                                                       allow_nan=False) + "\n", encoding="utf8", newline="\n")
