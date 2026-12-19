# devyaegis.github.io

Portfolio of Gabriel Cascolan: ten software projects for studying, money, commuting and daily habits.
Live at https://devyaegis.github.io.

A static page with no build step on the server. `index.html` is generated from `page.html` and the
project list in `build.py` (`python build.py`; needs Pillow to read image sizes). Screenshots in `img/`
use demo data only.

The Para PH section plans jeepney trips in the browser (`para.js`) on Para's traced routes
(`data/para-routes.json`, simplified to within 4 m). Places are looked up with OpenStreetMap's
[Nominatim](https://nominatim.org) API and the map uses OpenStreetMap tiles, both only once someone
uses the map. Map data © OpenStreetMap contributors, ODbL. Map library: [Leaflet](https://leafletjs.com) 1.9.4 (BSD-2-Clause).
Fares follow the LTFRB traditional jeepney matrix in force since 28 September 2026.
