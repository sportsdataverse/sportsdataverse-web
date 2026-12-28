# Matching saved queries to box score corrections

With the existing revisions page enabled, add the optional nba object to a reviewed player series in SDV_REVISION_SNAPSHOTS. Use decimal strings for both IDs, for example `"nba": {"game":"101","player":"42"}`. Keep one series per game and athlete. Use only IDs and metrics approved for the page audience. The example IDs are fictional. Approval is an operator responsibility.

Scale, Live and Enterprise users can check private saved queries against approved series. A match requires an equality filter on game_id or athlete_id in nba.player_box. This identifies candidate outputs even when a sort or page limit excludes the particular row. Unfiltered and range queries are outside this pilot. The list action reads saved definitions only. The rerun checks the definition again and makes one normal metered request. It never saves a changed output automatically.

Review the published correction and current result separately. A later correction may have superseded the selected version. Absent, ambiguous and unmeasured values never count as zero.
