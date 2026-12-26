# Swing Coach

A golf swing coach that runs entirely in the browser. Open `golf/` on any static host (it needs http or https, not a file path). Videos never leave the device.

1. Choose a video of one swing or a whole session.
2. Check three frames per swing with the lines drawn on.
3. Read the numbers, the comparison with tour pros, the best and worst swing, one fix and three drills.
4. Save the coach video (1080 by 1350 MP4) and the one-page PDF.

| File | Job |
|---|---|
| `track.js` | reads the video, tracks body, ball and club |
| `swing.js` | finds swings and their key moments, does the measuring |
| `bench.js` | published benchmarks with sources, grading zones, coaching words and drills |
| `draw.js`, `video.js`, `report.js` | the overlay, the MP4 and the PDF |
| `app.js` | the screens, players and history (kept in localStorage) |

To add a sport later: `track.js`, `draw.js` and the exports are general; `swing.js` and `bench.js` hold everything that is about golf.

## Known limits

- Tested on down-the-line (from behind) clips only. Face-on is built but has not been tried on a real clip.
- Hip and shoulder turn are estimates.
- At 30 frames a second the club head is lost in the fastest part of the downswing, so its path has gaps. The hands' path is always drawn.
- Half swings, chips and putts are not picked up.
- The good, okay and poor results grade the swing's shape. The app cannot see where the ball went.
