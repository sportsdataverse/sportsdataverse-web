# Windows, desktop Excel with Power Query, Node 24, Python 3.10+.
# pwsh -File scripts/rehearse-excel.ps1 -ScratchRoot C:\path\to\local\scratch
# Keeps only synthetic artifacts in a new directory. No API key or network call.
param([Parameter(Mandatory)][string] $ScratchRoot)
$ErrorActionPreference = 'Stop'

function Write-SampleScores([int] $Count, [int] $Day = 0) {
    # Import the download as a library, never invoke its HTTP entry point.
    @'
from pathlib import Path
from scores import refresh
import sys

offset = int(sys.argv[2])
rows = [dict(game_date=f"2025-03-{i+offset:02}", away_display_name="New, North",
             away_score=40+i, home_display_name="Aces", home_score=50+i+offset)
        for i in range(1, 4)]
refresh(rows[:int(sys.argv[1])], Path("sdv-scores.csv"))
'@ | python - $Count $Day
    if ($LASTEXITCODE) { throw 'Could not replace the sample CSV.' }
}

$root = (Resolve-Path -LiteralPath $ScratchRoot).ProviderPath
if ($root -notmatch '^[A-Za-z]:\\' -or $root.Contains('#(')) {
    throw 'Choose a local scratch directory without Power Query escape sequences.'
}
$folder = New-Item -ItemType Directory -Path (Join-Path $root ("scores-" + [guid]::NewGuid().ToString('N')))
Write-Output "Synthetic workbook and local sources in $folder"
Push-Location (Join-Path $PSScriptRoot '..')
try {
    @'
import fs from "node:fs";
import path from "node:path";
import {excelSource, excelQuery} from "./lib/clientKit.ts";
fs.writeFileSync(path.join(process.argv[2], "scores.py"), excelSource);
fs.writeFileSync(path.join(process.argv[2], "Scores.pq"), excelQuery);
'@ | node --experimental-strip-types --input-type=module - $folder.FullName
    if ($LASTEXITCODE) { throw 'Could not generate the toolkit downloads.' }
} finally {
    Pop-Location
}

$app = $null
$wb = $null
Push-Location -LiteralPath $folder.FullName
try {
    Write-SampleScores 3
    $csv = Join-Path $folder.FullName 'sdv-scores.csv'
    $book = Join-Path $folder.FullName 'Scores.xlsx'
    $app = New-Object -ComObject Excel.Application
    Write-Output ("Excel {0} build {1}" -f $app.Version, $app.Build)
    $wb = $app.Workbooks.Add(-4167)
    $sheet = $wb.Worksheets.Item(1)
    $sheet.Name = 'Results'
    $summary = $wb.Worksheets.Add()
    $summary.Name = 'Summary'
    $parameter = '"' + $csv + '" meta [IsParameterQuery=true, Type="Text", IsParameterQueryRequired=true]'
    $null = $wb.Queries.Add('ScoresPath', $parameter)
    $null = $wb.Queries.Add('Scores', (Get-Content -Raw -LiteralPath 'Scores.pq'))
    $source = 'OLEDB;Provider=Microsoft.Mashup.OleDb.1;Data Source=$Workbook$;Location=Scores;Extended Properties=""'
    $table = $sheet.ListObjects.Add(0, $source, [Type]::Missing, 1, $sheet.Range('A1'))
    $table.Name = 'Scores'
    $query = $table.QueryTable
    $query.CommandType = 2
    $query.CommandText = 'SELECT * FROM [Scores]'
    $query.BackgroundQuery = $false
    if (!$query.Refresh($false) -or $table.ListRows.Count -ne 3) { throw 'Initial load failed.' }
    $summary.Range('A1').Formula = '=SUM(Scores[home_score])'
    $summary.Range('A2').Formula = '=ROWS(Scores[game_date])'
    $wb.SaveAs($book, 51)
    $wb.Close($false)
    $wb = $app.Workbooks.Open($book, 0)
    $samples = @(
        @{ day = 1; rows = 1; total = 51 }
        @{ day = 2; rows = 2; total = 105 }
    )
    foreach ($sample in $samples) {
        Write-SampleScores $sample.rows ($sample.day - 1)
        $wb.RefreshAll()
        $app.CalculateUntilAsyncQueriesDone()
        $app.Calculate()
        $wb.Save()
        $wb.Close($false)
        $wb = $app.Workbooks.Open($book, 0)
        $summary = $wb.Worksheets.Item('Summary')
        $table = $wb.Worksheets.Item('Results').ListObjects.Item('Scores')
        $total = $summary.Range('A1').Value2
        $rows = $summary.Range('A2').Value2
        if ($table.ListRows.Count -ne $sample.rows -or $rows -ne $sample.rows -or $total -ne $sample.total) {
            throw 'The refreshed table or formula results were stale.'
        }
        if ($summary.Range('A1').Formula -ne '=SUM(Scores[home_score])' -or
            $summary.Range('A2').Formula -ne '=ROWS(Scores[game_date])') { throw 'A formula was lost.' }
        if ($table.ListColumns.Item('away_display_name').DataBodyRange.Cells.Item(1,1).Value2 -ne 'New, North') {
            throw 'Quoted CSV field was lost.'
        }
        $day = [datetime]::FromOADate($table.ListColumns.Item('game_date').DataBodyRange.Cells.Item(1,1).Value2)
        if ($day -ne [datetime]::new(2025, 3, $sample.day)) { throw 'The persisted game date was stale.' }
        Write-Output "Reopened simulated day $($sample.day) with $rows row(s), total $total, formulas intact."
    }
} finally {
    try {
        if ($wb) { $wb.Close($false) }
    } finally {
        if ($app) {
            $app.Quit()
            [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($app)
        }
        Pop-Location
    }
}
