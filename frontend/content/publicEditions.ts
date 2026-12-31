// Public GitHub assets. Publication is the later of tag publication and asset creation.
// Checked records byte-for-byte SHA-256 observations, not metadata fetches.
type Pin = {
  slug: string; year: number; asset: number; sha256: string;
  published: string | null; checked: string; rechecked: string;
  state?: "withdrawn" | "unavailable";
};
export const pins: Pin[] = [
  {
    "slug": "nba-team-stats",
    "year": 2026,
    "sha256": "0dc18ba96ec92c00f0782ccbf2830d226f5b381de2d0582b7de1f8ed158efc49",
    "asset": 552055629,
    "published": "2026-09-09T05:19:42Z",
    "checked": "2026-12-31T13:25:11.164Z",
    "rechecked": "2026-12-31T13:25:48.899Z"
  },
  {
    "slug": "nba-team-stats",
    "year": 2025,
    "sha256": "9b902b8daa45bcba3b9b5d51dd5def25650ad2326a1b76b765ea26cfcd9f665f",
    "asset": 476310878,
    "published": "2026-07-14T05:26:04Z",
    "checked": "2026-12-31T13:25:11.418Z",
    "rechecked": "2026-12-31T13:25:49.047Z"
  },
  {
    "slug": "nba-team-stats",
    "year": 2024,
    "sha256": "697f11debc7dab338c93517336cb2d8c937958af3ed6c338d09172f0fe415f9b",
    "asset": 433844143,
    "published": "2026-05-30T14:54:49Z",
    "checked": "2026-12-31T13:25:11.650Z",
    "rechecked": "2026-12-31T13:25:49.168Z"
  },
  {
    "slug": "nba-schedule",
    "year": 2026,
    "sha256": "5a4a7473fce1c49d56382211c5955ad405f421d59869143b1d501e997e79223e",
    "asset": 552053492,
    "published": "2026-09-09T05:18:10Z",
    "checked": "2026-12-31T13:25:12.660Z",
    "rechecked": "2026-12-31T13:25:50.504Z"
  },
  {
    "slug": "nba-schedule",
    "year": 2025,
    "sha256": "a7a5b6607a256c84a324f819e4461248bdff90a78b1ddb675a5a117a9a94e74f",
    "asset": 493698993,
    "published": "2026-07-29T06:36:27Z",
    "checked": "2026-12-31T13:25:13.057Z",
    "rechecked": "2026-12-31T13:25:50.904Z"
  },
  {
    "slug": "nba-schedule",
    "year": 2024,
    "sha256": "ae89a6e51dec1817b41e457d02ffc4cfc26d25b411d318906c1ec5f39a6c5527",
    "asset": 493697559,
    "published": "2026-07-29T06:34:54Z",
    "checked": "2026-12-31T13:25:13.407Z",
    "rechecked": "2026-12-31T13:25:51.247Z"
  },
  {
    "slug": "nba-rosters",
    "year": 2026,
    "sha256": "42af8f16556e1201a68eef938f069a4173a9fbeec4044d9245c88ec7f953a147",
    "asset": 552054718,
    "published": "2026-09-09T05:19:03Z",
    "checked": "2026-12-31T13:25:13.630Z",
    "rechecked": "2026-12-31T13:25:51.367Z"
  },
  {
    "slug": "nba-rosters",
    "year": 2025,
    "sha256": "e763fd088a1dc156e35ff995160ebae0a67b8d94d70e963dce896c888250b6b9",
    "asset": 919756911,
    "published": "2026-12-22T05:29:54Z",
    "checked": "2026-12-31T13:25:13.896Z",
    "rechecked": "2026-12-31T13:25:51.499Z"
  },
  {
    "slug": "mbb-rosters",
    "year": 2025,
    "sha256": "242dbf4602da7d69d3cabb402f80ffd5fcc960d0fb7eff885c9be7e30c08abd1",
    "asset": 939879255,
    "published": "2026-12-25T10:01:16Z",
    "checked": "2026-12-31T13:25:14.617Z",
    "rechecked": "2026-12-31T13:25:52.317Z"
  }
];
