# Launcher messages

Edit `MintisMail.json` in the message repository. The simple format is a JSON array:

```json
[
  {
    "id": "welcome-2026-01",
    "title": "Welcome to Mintis",
    "message": "Thanks for using Mintis!",
    "head": "Notch",
    "image": "images/welcome.png",
    "pinned": true
  }
]
```

Only `title` and `message` are required. Optional fields:

- `id`: a unique ID keeps pins attached to the right message, even if you edit its text. If omitted, one is generated from the message content.
- `head`: a Minecraft Java username or UUID to show that player's head. Use `"active"` or leave it out to show the launcher's signed-in player's head.
- `image`: add an image from this repository with a path relative to `MintisMail.json`, such as `images/welcome.png`. It is scaled proportionally to fit the popup.
- `pinned`: set to `true` to keep the message at the top with a gold star, or `false` to show it normally. Use a JSON boolean (`true`/`false`); the launcher also accepts `"True"`/`"False"` strings.

Pinned messages appear first; other messages stay in array order. An empty inbox is `[]`. Message text is displayed as plain text, not HTML. Existing version 1 feeds with a `messages` array continue to work.
