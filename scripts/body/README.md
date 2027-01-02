# The body in the Workouts card

`plitka/img/body.bin` is made from **BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International** ([data](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html), [licence](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html)).

Changed from the original: only the right half is kept (the page mirrors it), muscles are grouped, smoothed and slightly thicker, the back muscle (latissimus), the throat and a plain head without a face are shaped by hand, fingers and toes are thicker than their bones, hidden triangles are removed and the rest is simplified to about 40,000.

1. Unpack `isa_BP3D_4.0_obj_99.zip` into an empty folder as `obj/` and put `isa_element_parts.txt` next to it.
2. Copy these files there and collect the first lines of every model into `heads.txt` (English name and bounds; `mk.py` reads it). `python3 -I mk.py` writes the list of parts, `use.txt`.
3. `clang++ -O3 -std=c++17 -o build build.cpp && ./build 40000` writes `body.bin`. `show.cpp` draws it to look at (macOS).

The format is described in `unpack()` in `plitka/js/muscles.js`.
