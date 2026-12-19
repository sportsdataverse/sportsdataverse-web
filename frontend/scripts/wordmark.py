"""Regenerate the two wordmarks from the checked-in font with fonttools[woff]."""

from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

DIRECTORY = Path(__file__).resolve().parents[1] / "public/fonts/Sarina"


def main():
    font = TTFont(DIRECTORY / "Sarina-400.woff2", recalcTimestamp=False)
    options = subset.Options()
    options.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]
    subsetter = subset.Subsetter(options=options)
    subsetter.populate(text="SportsDataverse SDV")
    subsetter.subset(font)
    # The source reserves its family name. Retain the copyright and license.
    for record in font["name"].names:
        if record.nameID in (1, 3, 4, 6):
            name = "SDVWordmark-Regular" if record.nameID == 6 else "SDV Wordmark"
            record.string = name.encode(record.getEncoding())
    font.save(DIRECTORY / "SDVWordmark.woff2")


if __name__ == "__main__":
    main()
