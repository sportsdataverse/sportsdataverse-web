# Private chart previews

Enable NEXT_PUBLIC_SDV_RESEARCH_TOOLS=1 only after reviewing the research tools. A metered Developer, Scale, Live or Enterprise account also needs bulk_export and a configured NEXTAUTH_SECRET. In a query with two numeric axes, expand Chart studio and Private chart themes. The active query keeps its source labels. The scoring and shot examples use synthetic data. The shot density view uses sdvplot-js square bins in display coordinates.

Each signed-in account gets three private slots. Saves use the existing authenticated account API and encrypted sessionStorage tokens valid for up to 24 hours. No query, coordinates or logo bytes are saved with the token. Each load checks the current plan, owner and approved palette. Load a slot to replace the draft. Closing the editor discards unsaved changes. Exports retain the standard design.

The only default palette is SportsDataverse without a logo. For approved team branding, set the server-only SDV_APPROVED_CHART_BRANDS to an array of at most 32 grants. Example grant:

```json
{"owner":"example","brand":{"id":"approved-team","name":"Team","colors":["#123456","#87421A","#226044"]}}
```

Use unique, versioned IDs per owner. Review publication rights and contrast on white for all three colors. A grant may include an optional brand.logo containing a reviewed PNG as a base64 data URI up to 22,000 characters. The file picker verifies an exact copy locally. Unapproved files never leave the browser. Remove a grant to block subsequent loads and saves. Reload open workspaces after policy changes.
