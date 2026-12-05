---
name: vibe-card-renderer
description: Generate the final VibeCard PNG with Satori. Use when building or changing the card visual.
---

1. Canvas 1200x1200. Background gradient from #0a0a0f to #1a1a2e.
2. Top: repo name in bold, owner avatar at 80px circular, overall score rendered large and color-coded (red below 40, amber 40 to 70, green above 70).
3. Center: a 12-axis SVG radar chart, fill #7c3aed.
4. Bottom: archetype pill, 3 words maximum, and a verdict line, 60 characters maximum, derived from the highest and lowest genre scores.
5. Footer: the string vibecard.dev and nothing else. No taglines, no emoji, no exclamation marks.
6. Every div must carry display: flex.
7. Load the font from /assets at request time on the nodejs runtime. Do not fetch fonts over the network during render.
8. Render a known repo and inspect the resulting PNG before declaring the skill complete.
9. Set Cache-Control to s-maxage=3600 on the response.
