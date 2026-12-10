# Zombie faces — drop your images here

**Easier:** open the deployed game → menu → *02 · Zombie Faces* → Upload (or
drag & drop) your images right on the website. Uploaded faces apply instantly
and are saved on that device. Use **⬇ Save faceN.png** there to download the
processed face file, drop it in this folder, commit & push — then every
visitor gets it.

Or put your 6 zombie face images in this folder directly, named:

- `face1.png` (or `face1.jpg`)
- `face2.png` (or `face2.jpg`)
- …
- `face6.png` (or `face6.jpg`)

Rules that work best:

- **Square** images (they wrap the front of the 3D head box).
- The face should **fill the whole frame** — forehead near the top, chin near the bottom.
- PNG or JPG both fine (`.jpeg` and `.webp` also work).
- Commit them to GitHub and Vercel will deploy them automatically.

If a file is missing, the game generates a placeholder face so it never breaks.
The current `face1.png…face6.png` files are placeholders — just overwrite them
with your own photos. Regenerate placeholders anytime with
`python scripts/generate_placeholder_faces.py` (needs Pillow).
