# devyaegis.github.io

Portfolio of Gabriel Cascolan: thirteen software projects for studying, money, commuting and daily habits.
Live at https://devyaegis.github.io.

A static page with no build step on the server. `index.html` is generated from `page.html` and the
project list in `build.py` (`python build.py`; needs Pillow to read image sizes). Screenshots in `img/`
use demo data only.

The Work portfolios section links to a page for each job, from the `WORK` list in `build.py`. The Motorist and
GIGIL pages are hand-written files, `motorist/index.html` and `gigil/index.html`; edit them directly.

Ambag and Anyo run on the page from copies in `apps/`. `node apps/sync.mjs` refreshes them from their own repos,
checked out beside this one. Neither has a server: Anyo's demo keeps its forms in the visitor's browser (`apps/anyo/demo.js`).

Salin runs in the browser from `apps/salin/`, the built copy of the `web/` folder in its own repo: run `npm install && npm run build`
there, then replace `apps/salin/` with its `dist/`. Its engines (`apps/salin/engines/`, WebAssembly) are fetched only when a file needs them,
and it reads scans with Ambag's copy of Tesseract in `apps/ambag/vendor/`. Licences are in `apps/salin/LICENSES.txt`.

The woven patterns are drawn by `weave.py` in the site's own colours, after everyday Bontoc motifs: tinitiko, minatmata and shukyong. The black-and-white
burial blankets of the Cordillera are left out on purpose; please keep it that way.

The 51 jeepney routes in the numbers are the ones traced for the first Para app (`geojson_data/1routes.geojson` in ParaOrg/para.v2),
not the count on today's published map.

The Para PH section runs Para's routing engine in the browser (`para.js`): the shortest-trip search
of its AWS Lambda, ported to JavaScript, on the Lambda's network of 853 jeepney, bus and UV Express
routes plus LRT-1, LRT-2 and MRT-3 (`data/para-net.json`). Each boarding costs a wait, and each ride
is charged at the fare in force: the LTFRB jeepney, air-conditioned city bus and UV Express fares
from 28 September 2026, and the beep card fares of LRT-1, LRT-2 and MRT-3. Places are looked up
with OpenStreetMap's [Nominatim](https://nominatim.org) API and the map uses OpenStreetMap tiles,
both only once someone uses the map. Map data © OpenStreetMap contributors, ODbL. Map library:
[Leaflet](https://leafletjs.com) 1.9.4 (BSD-2-Clause).
