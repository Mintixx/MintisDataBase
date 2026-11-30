# Mintis news feed

Edit `MintisNews.json` in the message repository. The file may be an empty file while there are no posts, or a JSON array:

```json
[
  {
    "id": "welcome-2026-01",
    "title": "Welcome to Mintis",
    "tag": "FEATURES",
    "summary": "Everything new in the launcher and client.",
    "line_1": "Welcome to Mintis!",
    "line_2": "",
    "line_3": "Here are the latest features.",
    "image": "images/welcome-scene.png",
    "skinImage": "images/mintixx-skin.png",
    "background": "#123456"
  },
  {
    "id": "update-2026-02",
    "title": "Latest update",
    "tag": "UPDATE",
    "line_1": "Full news text goes here.",
    "line_2": "New lines are shown in the article view.",
    "image": "images/update.png",
    "background": "#182338"
  }
]
```

Each post requires `title`, `tag`, and either `message` or numbered lines (`line_1`, `line_2`, etc.). Numbered lines are joined in numeric order, with a line break between each. Use an empty string for a blank line. The reader automatically wraps long lines to keep text inside the news panel. For backward compatibility, the old `message` field is still accepted, but do not use it together with numbered lines.

- `id`: unique post ID. If omitted, one is generated from the post content.
- `summary`: short text shown under the title on the card.
- `image`: card artwork, scaled to fit. Paths are relative to `MintisNews.json`; HTTPS URLs from `raw.githubusercontent.com` are also accepted.
- `skinImage`: optional character/skin image shown beside the card title. It uses the same path rules as `image` and is scaled without distortion.
- `background`: card and detail-header background color as a hex value, such as `#123456` or `#123456cc`.

Keep line numbers unique and in the range `line_1` through `line_100`. Keep commas between objects and properties, and do not leave a trailing comma after the final item. If writing multiple lines inside one JSON string, encode line breaks as `\n`.
