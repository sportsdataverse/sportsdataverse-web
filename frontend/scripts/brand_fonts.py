"""Build the preloaded brand faces with fonttools[woff]."""

import string
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

FONTS = Path(__file__).resolve().parents[1] / "public/fonts"


def generate(folder, source, family, style, text):
    directory = FONTS / folder
    font = TTFont(directory / source, recalcTimestamp=False)
    options = subset.Options()
    options.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]
    subsetter = subset.Subsetter(options=options)
    subsetter.populate(text=text)
    subsetter.subset(font)
    # Sarina reserves its family name. Retain the copyright and license.
    filename = family.replace(" ", "")
    for record in font["name"].names:
        if record.nameID in (1, 3, 4, 6):
            name = f"{filename}-{style}" if record.nameID == 6 else family
            record.string = name.encode(record.getEncoding())
    font.save(directory / f"{filename}.woff2")


if __name__ == "__main__":
    generate("Sarina", "Sarina-400.woff2", "SDV Wordmark", "Regular", "SportsDataverse SDV")
    generate(
        "BarlowCondensed",
        "BarlowCondensed-700.woff2",
        "SDV Headline",
        "Bold",
        string.ascii_uppercase + string.digits + " .,:;!?&/+-'’–—()",
    )
