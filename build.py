"""Builds index.html from the project list below. Run: python build.py"""
import html
import pathlib

GH = "https://github.com/devyaegis"
EMAIL = "mailto:cascolangabriel@gmail.com"

# layout: "split" = text beside one screen; "pair" = text row, two screens side by side; "wide" = text row, one wide picture
PROJECTS = [
    dict(id="adobo", group="Study", name="Adobo Suite", layout="tabs", repo="Adobo-Suite",
         line="Study apps linked by your notes.",
         goal="Highlights stay stuck in one app and citations get checked by hand. Adobo Suite is six parts that share "
              "one Markdown note per source, all on your own computer.",
         apps=[
             ("kulo", "Kulo", "reads and edits PDFs, then exports your highlights with their page numbers.",
              ("img", "kulo.webp", "Kulo with a paper on urban heat islands open, two passages highlighted and the notes list beside it")),
             ("hain", "Hain", "is a word processor that checks every quote and page number against the source PDF as you write.",
              ("img", "adobo.webp", "Hain flagging a quote whose page number is wrong, with the cited PDF open at the right page")),
             ("gisa", "Gisa", "turns PDFs and web pages into source notes and answers questions from one source with page numbers, on a local model.",
              ("html", "GISA", "")),
             ("sarsa", "Sarsa", "treats each skill you learn like a repository: a goal, small lessons and a year of activity.",
              ("img", "sarsa.webp", "Sarsa's home page with a 34-day streak, guided study sessions and a year of contributions")),
             ("sahog", "Sahog", "is the starter Obsidian vault that every app reads and writes, kept in sync with GitHub.",
              ("html", "SAHOG", "")),
             ("dahon", "Dahon", "is the suite's own PDF engine: PyMuPDF's interface on PDFium and qpdf, so no app needs an AGPL licence.",
              ("html", "DAHON", "")),
         ],
         stack="Python, Qt, PDFium", runs="Windows and Linux"),
    dict(id="library", group="Study", name="Library", layout="pair", repo="library",
         line="A desktop app for every document.",
         goal="A file manager finds documents by name. Library reads PDFs, ebooks, Office files and Obsidian notes once, "
              "draws covers, and searches the text itself, offline.",
         points=["Shelves by kind, vault and folder", "Full-text search shows the matching passage"],
         stack="Python, Qt, SQLite", runs="Linux and Windows",
         shots=[("library-search.webp", "Searching the word jeepney finds a note and two PDFs, each with the matching passage"),
                ("library-dark.webp", "All documents as covers in the dark theme")]),
    dict(id="gallery", group="Study", name="Idea Gallery", layout="split", repo="idea-gallery",
         line="Mood boards from image folders.",
         goal="Saved references lose their source and their notes. Idea Gallery turns any folder of images into a board where "
              "each image keeps its link, tags and notes in a Markdown file beside it.",
         points=["Paste a link to save its preview image", "Drag to reorder, in a sketch or clean style",
                 "Works as an Obsidian plugin and a local web app"],
         stack="JavaScript, Node.js", runs="Obsidian and the browser",
         shots=[("gallery.webp", "A board of twelve autumn references in the hand-drawn style, each with a description and source link")]),
    dict(id="sticky", group="Study", name="Smart Sticky Note", layout="pair", repo="smart-sticky-note",
         line="Sticky notes that save to Markdown.",
         goal="Sticky notes stay trapped in their app. This one saves each note as a Markdown file with real checkboxes, "
              "the first step toward a simple note system for studying.",
         points=["Always on top, drag and resize", "Checklists save as Markdown tasks"],
         stack="Python, Tkinter", runs="Windows, macOS and Linux",
         shots=[("sticky.webp", "A sticky note with a heading, a checklist and two lines of text"), ("MARKDOWN", "")]),
    dict(id="anyo", group="Study", name="Anyo", layout="pair", repo=None,
         line="Survey forms in any brand.",
         goal="Form builders make every survey look the same and keep the answers on their servers. Anyo writes like a document, "
              "takes on any brand's colours and fonts, and stores the responses with you.",
         points=["Questions that show only after certain answers", "Charts, a table and CSV export"],
         stack="JavaScript, Node.js, SQLite", runs="Web, desktop and phone",
         shots=[("anyo.webp", "Anyo's home page with three example forms, each shown in its own brand")]),
    dict(id="salin", group="Study", name="Salin", layout="pair", repo=None,
         line="Convert and shrink any file.",
         goal="Online converters want your files uploaded first. Salin turns documents into Markdown, changes files from one "
              "format to another and makes them smaller, all on your own device. Salin is Filipino for pouring from one container to another.",
         points=["Documents, pictures, audio, video and ebooks", "Makes a file fit under a size you choose"],
         stack="Python, JavaScript, WebAssembly", runs="Web, Windows and Linux",
         shots=[("salin.webp", "Salin with four files converted: a Word file, a spreadsheet, a video and a photo, each ready to save")]),
    dict(id="surplus", group="Money", name="Surplus Planner", layout="split", repo="finance-planner",
         line="Savings plans for Filipino pay.",
         goal="Budget apps say spend less. Surplus starts from the life you want to keep, then sends every spare peso to its "
              "best use after Philippine tax and contributions, with a Discord bot for daily logging.",
         points=["Payslips, TRAIN tax, SSS, PhilHealth and Pag-IBIG", "Couples split shared costs by share of pay",
                 "Tax checked against official calculators to the centavo"],
         stack="JavaScript, Node.js, Discord", runs="Web and phone",
         shots=[("surplus.webp", "Surplus as a Philippine wall calendar: a demo couple can spend ₱3,901 a day, with each day's spending, paydays and holidays on the month")]),
    dict(id="ambag", group="Money", name="Ambag", layout="pair", repo=None,
         line="Split a bill from its receipt.",
         goal="Splitting evenly is unfair when one person only had lugaw. Ambag reads the receipt on your device, lets you tap who "
              "had what, and shows who pays whom, with service charge and Senior or PWD discounts worked out.",
         points=["Receipts are read on your device, never uploaded", "Shares add up to the centavo"],
         stack="JavaScript, Tesseract OCR", runs="Web, desktop and phone",
         shots=[("ambag.webp", "A sample bill split between four people, with who pays whom beside the receipt")]),
    dict(id="para", group="Commute", name="Para PH", layout="map", repo="ParaOrg/Para",
         line="Commute directions for Metro Manila.",
         goal="Jeepney and bus routes mostly live in people's heads. Para finds the quickest trip across 853 jeepney, bus and "
              "UV Express routes and three train lines, with each ride's fare. This is its routing engine, running in your browser.",
         trips=[("UP Diliman", [14.6549, 121.0646], "Quiapo Church", [14.5986, 120.9838]),
                ("Cubao", [14.6196, 121.0530], "Ayala Avenue", [14.5547, 121.0244]),
                ("Monumento", [14.6542, 120.9838], "Divisoria", [14.6050, 120.9719])],
         stack="Python, AWS Lambda, React, Leaflet", runs="Web, in development"),
    dict(id="news", group="Commute", name="News Provider", layout="pair", repo="news-provider",
         line="Daily news for the Philippines.",
         goal="Transit, national news, weather and new research are spread over a dozen sites. News Provider groups the same "
              "story from several outlets into one page twice a day, with no tracking.",
         points=["Mobility, national, weather, AI and research", "Search any past day by word or date"],
         stack="Python standard library", runs="Any computer, read on any phone",
         shots=[("news-home.webp", "The front page with the lead mobility story"),
                ("news-search.webp", "Search results grouped by day with the matches highlighted")]),
    dict(id="jarvis", group="Habits", name="Jarvis", layout="split", repo="project-jarvis",
         line="An AI assistant app for your own PC.",
         goal="Cloud assistants keep your calendar, money and habits on someone else's server. Jarvis runs a small local model "
              "that can only act through a fixed list of tools you can read.",
         points=["Agenda, to-dos and Google Calendar sync", "Money answers from Surplus, habits from Habit Tracker",
                 "Locked-down containers with an allowlist proxy"],
         stack="Python, Ollama, Docker, Qt", runs="Linux",
         shots=[("jarvis.webp", "Jarvis' home deck as a Philippine wall calendar with plans, holidays and moon phases, beside this month's budget and to-dos")]),
    dict(id="habits", group="Habits", name="Habit Tracker", layout="pair", repo="habit-tracker",
         line="GitHub-style grids for habits.",
         goal="Habits are easier to keep when you can see them. Each check-in darkens that day's square, so a year of "
              "consistency, or a missed week, shows at a glance.",
         points=["One command or one click to check in", "Daily goals shade a square until it is full"],
         stack="Python, QML", runs="Linux and KDE Plasma",
         shots=[("habit-widget.webp", "The desktop widget in its large, small and medium sizes with a year of demo habits"),
                ("habit-terminal.webp", "The habit command listing streaks and drawing a year of check-ins")]),
    dict(id="greeter", group="Habits", name="Personal Greeter", layout="split", repo="personal-greeter",
         line="A lock screen app for your day.",
         goal="The lock screen is the screen you see most, and it only shows a clock. Personal Greeter adds today's events, "
              "habits and weather, and keeps private things behind More.",
         points=["Matching login and lock screens", "Widgets placed with drag and drop, no code",
                 "Reads Jarvis and Habit Tracker"],
         stack="QML, Python, Qt", runs="KDE Plasma 6",
         shots=[("greeter.webp", "The lock screen with today's events, habits, reminders and to-dos under the password box")]),
]

ARROW = ('<span class="btn__end" aria-hidden="true"><svg class="m-arrow" viewBox="0 0 12 12"><path class="m-arrow__stem" d="M1 6h8"/>'
         '<path class="m-arrow__head" d="M4.5 2.5 8 6l-3.5 3.5"/></svg></span>')
MARKDOWN = """<div class="md" role="img" aria-label="The same note saved as a Markdown file with tasks">
<p class="md__bar">groceries.md</p>
<pre><span class="md__h"># Saturday</span>

- <span class="md__b">[</span>x] Return library books
- <span class="md__b">[</span>x] Buy rice and eggs
- <span class="md__b">[</span> ] Load the beep card

Jeep to Cubao at 9, back by 12.</pre>
</div>"""

GISA = """<div class="frame__img app-mock app-mock--term" role="img" aria-label="Gisa in a terminal: three papers turned into source notes, then searched by word">
<p class="app-mock__bar">gisa: ~/Vault</p>
<pre><span class="t-p">$</span> gisa note references/ --no-ai
Notes folder: ~/Vault/Sources
• Garcia_Patel_Chen_2021_mobility.pdf
  → Sources/garcia2021informal.md
• Lee_2019_remote_work.pdf
  → Sources/lee2019remote.md
• Smith_Jones_2020_urban_heat.pdf
  → Sources/smith2020urban.md

<span class="t-p">$</span> gisa find heat islands
<span class="t-k">smith2020urban</span> · Smith &amp; Jones (2020) · Urban Heat Islands and Public Health in Southeast Asian Cities

<span class="t-p">$</span> gisa find commute
<span class="t-k">garcia2021informal</span> · Garcia et al. (2021) · Informal Transport Networks and Commuter Mobility in Metro Manila</pre>
</div>"""
SAHOG = """<div class="frame__img app-mock app-mock--tree" role="img" aria-label="The folders of a Sahog vault and what each one holds">
<p class="app-mock__bar">My Vault</p>
<dl>
<dt>Sarsa/</dt><dd>Sarsa's data: plain files, readable in Obsidian</dd>
<dt class="in">skills/&lt;skill&gt;/</dt><dd>goal, lessons, notes, writing and files</dd>
<dt class="in">activity/</dt><dd>what you did, one file per computer, so syncing never conflicts</dd>
<dt class="in">reviews/</dt><dd>weekly reviews</dd>
<dt>Sources/</dt><dd>one note per source, shared by Kulo, Gisa and Hain</dd>
<dt>Notes/</dt><dd>your own notes and concepts</dd>
<dt>Daily/</dt><dd>daily notes</dd>
<dt>Templates/</dt><dd>source note, concept note, daily note</dd>
</dl>
</div>"""
DAHON = """<div class="frame__img app-mock app-mock--code" role="img" aria-label="Python code that opens a paper with Dahon, searches it and reads its highlights">
<p class="app-mock__bar">read_paper.py</p>
<pre><span class="t-k">import</span> dahon <span class="t-k">as</span> pymupdf

<span class="t-k">with</span> pymupdf.open(<span class="t-s">"paper.pdf"</span>) <span class="t-k">as</span> doc:
    print(doc.page_count, doc.metadata[<span class="t-s">"title"</span>])
    <span class="t-k">for</span> page <span class="t-k">in</span> doc:
        page.get_text()
        page.search_for(<span class="t-s">"heat islands"</span>)
        <span class="t-k">for</span> a <span class="t-k">in</span> page.annots():
            a.type, a.rect, a.info[<span class="t-s">"content"</span>]</pre>
</div>"""
MOCKS = {"GISA": GISA, "SAHOG": SAHOG, "DAHON": DAHON}

# ---------------------------------------------------------------- chapters, flagships, marginalia
# each chapter: a full-bleed colour band (jeepney paint), one flagship shown large, the rest as cards
CHAPTERS = [
    dict(id="study", n="01", name="Study", color="#8fc2b9", dark="#006996", sticker="Plain Markdown",
         premise="Answers, highlights, sources and notes get lost between apps. These keep them on your own computer, most of them as plain Markdown."),
    dict(id="money", n="02", name="Money", color="#f7e6bc", dark="#006996", sticker="To the centavo",
         premise="Budget advice rarely starts from a Filipino payslip, or a Filipino receipt. These do, down to the centavo."),
    dict(id="commute", n="03", name="Commute", color="#0699ba", dark="#006996", sticker="Para po!",
         premise="Jeepney routes live in people's heads, and transit news is spread over a dozen sites."),
    dict(id="habits", n="04", name="Habits", color="#20a4b0", dark="#006996", sticker="Don't break the chain",
         premise="Your calendar, money and habits usually sit on someone else's server. These run on your own PC."),
]
# portfolios of paid work, each on its own page in its own folder; add a dict to add a card
WORK = [
    dict(id="motorist", name="Motorist", role="Media Campaign Management Executive", place="Singapore", when="Nov 2025 to Dec 2026", color="#e0121c",
         line="One job title. Six jobs.",
         goal="I ran media campaigns at Motorist, and the role grew to cover reporting, car data, client pitches, training guides "
              "and AI prompts. This portfolio walks through all six, with the playbook I wrote for my successor.",
         url="motorist/", label="Open the Motorist portfolio",
         shot=("motorist.webp", "The opening of the Motorist portfolio: Motorist in large red letters with the word Portfolio over it, on a dark red gradient")),
    dict(id="gigil", name="GIGIL", role="Social Analytics Intern", place="Philippines", when="2025", color="#ff1fa9",
         line="Everyone was talking. I was listening.",
         goal="I interned at GIGIL, an ad agency, where I made over 60 trend scans, along with campaign reports and strategy research. "
              "This portfolio shows how I tracked trends, listened on Meltwater and studied Times Square for Jollibee.",
         url="gigil/", label="Open the GIGIL portfolio",
         shot=("gigil.webp", "The opening of the GIGIL portfolio: GIGIL in large pink letters with the word Portfolio over it, on a black and charcoal gradient")),
]
CH = {c["name"]: c for c in CHAPTERS}
FLAGSHIPS = {"adobo", "surplus", "para", "jarvis"}
NOTES = {
    "adobo": "six apps, one note per source",
    "surplus": "tax checked to the centavo",
    "para": "it's live. try a trip",
    "jarvis": "the AI runs on this PC, not a server",
}
CARD_SHOT = {"sticky": ("sticky.webp", "fit")}
# the projects that run in a browser are embedded on the page; the rest are desktop apps
APPS = {
    "surplus": dict(src="apps/surplus/", label="Run Surplus here", note="The real app with example numbers. What you type stays in this browser."),
    "anyo": dict(src="apps/anyo/", label="Try Anyo", note="The real app with made-up answers. Your changes stay in this browser."),
    "ambag": dict(src="apps/ambag/", label="Split a sample bill", note="The real app. Bills and receipt photos stay in this browser."),
    "salin": dict(src="apps/salin/", label="Convert a file", note="The real app. Files stay on your device."),
    "gallery": dict(src="apps/idea-gallery/", label="Try Idea Gallery", note="The real front end on a demo vault. Changes stay in this tab."),
    "news": dict(src="apps/news/", label="Read this edition", note="The edition of 19 December 2026, as News Provider built it."),
}
LIVE = APPS.keys() | {"para"}

e = html.escape
NOTE_ARROW = ('<svg viewBox="0 0 80 64" aria-hidden="true"><path pathLength="1" '
              'd="M66 4C74 22 62 44 18 54M18 54l13-12M18 54l16 5"/></svg>')


def color(p):
    return CH[p["group"]]["color"]


def chvars(p):
    c = CH[p["group"]]
    return f'--ch: {c["color"]}; --chd: {c["dark"]}'


def connections(p):
    """Chips for what a project reads and what reads it, from the system map's edges, plus a way back to the map."""
    names = {q["id"]: q for q in PROJECTS}
    chip = lambda verb, q: (f'<a class="cx" href="#{q["id"]}" style="{chvars(q)}"><i aria-hidden="true"></i>'
                            f'<span class="cx__v">{verb}</span> {e(q["name"])}</a>')
    out = []
    for a, b, _ in MAP_EDGES:
        if b == p["id"] and a in names:
            out.append(chip("Reads", names[a]))
        if a == p["id"] and b in names:
            out.append(chip("Read by", names[b]))
        if a == p["id"] and b == "vault":
            out += [chip("Shares notes with", names[o]) for o, t, _ in MAP_EDGES if t == "vault" and o != p["id"]]
    if not out:
        out.append('<span class="cx cx--solo"><i aria-hidden="true"></i>Works on its own, for now</span>')
    out.append(f'<a class="cx cx--map" href="#map" data-focus="{p["id"]}">Find it on the map <span aria-hidden="true">↑</span></a>')
    return f'<div class="cxs" aria-label="How {e(p["name"])} connects">{"".join(out)}</div>'


def kicker(p):
    i = PROJECTS.index(p) + 1
    return f'{p["group"]} · {i:02d}/{len(PROJECTS)}'


def meta(p):
    return f'<p class="meta mono">{e(p["stack"].replace(", ", " · "))} <span aria-hidden="true">—</span> {e(p["runs"])}</p>'


def runs_where(p):
    if p["id"] in LIVE:
        return '<span class="chip chip--live mono"><i aria-hidden="true"></i>Runs on this page</span>'
    return '<span class="chip mono">Desktop app</span>'


def source(p):
    if p["repo"]:
        return (f'<a class="gh mono" href="{GH.rsplit("/", 1)[0] if "/" in p["repo"] else GH}/{p["repo"]}" aria-label="{e(p["name"])} on GitHub">GitHub '
                f'<span aria-hidden="true">↗</span></a>')
    return f'<span class="chip mono">Source private{" · in development" if "in development" in p["runs"] else ""}</span>'


def note(p):
    if p["id"] not in NOTES:
        return ""
    return f'<p class="note" data-in>{e(NOTES[p["id"]])}{NOTE_ARROW}</p>'


def head(p):
    return f"""<div class="proj-head">
        <div class="proj-head__main">
          <p class="eyebrow kicker" data-scramble><i></i>{kicker(p)}</p>
          <h2 id="{p["id"]}-h">{e(p["name"])}. <span class="muted">{e(p["line"])}</span></h2>
        </div>
        <div class="proj-head__side"><div class="proj-head__links">{runs_where(p)}{source(p)}</div>{note(p)}</div>
      </div>"""


def tabs_body(p):
    pid = p["id"]
    tabs = "".join(f'<button class="tab" type="button" role="tab" id="{pid}-t-{k}" aria-controls="{pid}-p-{k} {pid}-s-{k}" '
                   f'aria-selected="{"true" if n == 0 else "false"}">{e(name)}</button>' for n, (k, name, _, _) in enumerate(p["apps"]))
    panels = "".join(f'<div class="app-panel" role="tabpanel" id="{pid}-p-{k}" aria-labelledby="{pid}-t-{k}"{"" if n == 0 else " hidden"}>'
                     f'<p><b>{e(name)}</b> {e(what)}</p></div>' for n, (k, name, what, _) in enumerate(p["apps"]))
    screens = []
    for n, (k, name, _, (kind, file, alt)) in enumerate(p["apps"]):
        hid = "" if n == 0 else " hidden"
        if kind == "img":
            w, h = size(file)
            screens.append(f'<img class="frame__img" id="{pid}-s-{k}" src="img/{file}" alt="{e(alt)}" width="{w}" height="{h}" loading="lazy"{hid}>')
        else:
            screens.append(MOCKS[file].replace('<div class="frame__img', f'<div id="{pid}-s-{k}"{hid} class="frame__img', 1))
    return f"""<div class="grid grid--top">
        <div class="span-4 proj__text">
          <p class="proj__goal">{e(p["goal"])}</p>
          <div class="tabs" role="tablist" aria-label="The parts of {e(p["name"])}">{tabs}</div>
          <div class="app-panels">{panels}</div>
          {meta(p)}
          {connections(p)}
        </div>
        <div class="frame frame--photo shot shot--apps shot--bleed tilt span-7 start-6" data-in>{"".join(screens)}</div>
      </div>"""


def map_body(p):
    import json
    chips = "".join(f'<button class="para-chip" type="button" data-trip=\'{e(json.dumps([dict(label=a, at=ac), dict(label=b, at=bc)]))}\'>{e(a)} to {e(b)}</button>'
                    for a, ac, b, bc in p["trips"])
    return f"""<div class="grid grid--top para" data-para data-net="data/para-net.json" data-leaflet="assets/vendor/leaflet/leaflet.js">
        <div class="span-5 proj__text para-side">
          <p class="proj__goal">{e(p["goal"])}</p>
          <form class="para-form" novalidate>
            <div class="para-fields">
              <div class="para-field"><label for="para-from">From</label><input id="para-from" name="from" type="text" autocomplete="off" placeholder="Philcoa" required></div>
              <div class="para-field"><label for="para-to">To</label><input id="para-to" name="to" type="text" autocomplete="off" placeholder="Quiapo Church" required></div>
            </div>
            <button class="btn btn--primary para-go" type="submit">Find a route</button>
          </form>
          <div class="para-chips" aria-label="Example trips">{chips}</div>
          <ul class="para-key" aria-label="Map colours"><li><i class="k-jeep"></i>Jeepney</li><li><i class="k-bus"></i>Bus</li><li><i class="k-uv"></i>UV Express</li><li><i class="k-rail"></i>Train</li><li><i class="k-walk"></i>Walk</li></ul>
          <p class="para-status" role="status" aria-live="polite">Type two places, tap the map twice, or pick an example.</p>
          {meta(p)}
          {connections(p)}
        </div>
        <div class="span-6 start-7 para-mapwrap"><div class="para-map" role="application" aria-label="Map of Para's jeepney, bus and train routes in Metro Manila"><img class="para-map__still" src="img/para-still.webp" srcset="img/para-still-600.webp 628w, img/para-still.webp 1256w" sizes="(max-width: 640px) 628px, (max-width: 1023px) 100vw, 628px" alt="" width="1256" height="1122" loading="lazy"></div><ol class="para-trips" aria-label="Trips"></ol></div>
      </div>"""


def split_body(p):
    items = "".join(f"<li>{e(x)}</li>" for x in p["points"])
    file, alt = p["shots"][0]
    w, h = size(file)
    return f"""<div class="grid grid--top">
        <div class="span-4 proj__text">
          <p class="proj__goal">{e(p["goal"])}</p>
          <ul class="proj__points">{items}</ul>
          {meta(p)}
          {connections(p)}
        </div>
        <div class="frame frame--photo shot shot--bleed tilt span-7 start-6{" shot--app" if p["id"] in APPS else ""}" data-in>
          <img class="frame__img" src="img/{file}" alt="{e(alt)}" width="{w}" height="{h}" loading="lazy">{run_button(p)}
        </div>
      </div>"""


def run_button(p):
    a = APPS.get(p["id"])
    if not a:
        return ""
    return (f'\n          <div class="run"><button class="run__btn" type="button" data-run="{a["src"]}" data-title="{e(p["name"])}">'
            f'<span class="run__play" aria-hidden="true"></span>{e(a["label"])}</button>'
            f'<a class="run__open mono" href="{a["src"]}" target="_blank" rel="noopener">Full screen ↗</a>'
            f'<p class="run__note">{e(a["note"])}</p></div>')


def size(file):
    from PIL import Image
    return Image.open(f"img/{file}").size


def flagship(p):
    body = {"tabs": tabs_body, "map": map_body}.get(p["layout"], split_body)(p)
    return f"""
  <section class="sec proj proj--{p["layout"]}" id="{p["id"]}" data-chapter="{CH[p["group"]]["id"]}" data-node style="{chvars(p)}" aria-labelledby="{p["id"]}-h">
    <div class="wrap">
      {head(p)}
      {body}
    </div>
  </section>"""


def card(p, i):
    file, alt = p["shots"][0] if p["shots"][0][0] != "MARKDOWN" else p["shots"][1]
    fit = CARD_SHOT.get(p["id"], (None, ""))[1]
    w, h = size(file)
    return f"""<article class="pcard" id="{p["id"]}" style="{chvars(p)}; --i: {i}" data-in aria-labelledby="{p["id"]}-h">
          <div class="pcard__tray{" pcard__tray--fit" if fit else ""}"><img src="img/{file}" alt="{e(alt)}" width="{w}" height="{h}" loading="lazy">{try_button(p)}</div>
          <div class="pcard__body">
            <div class="pcard__title"><i class="pcard__icon" aria-hidden="true"></i><h3 id="{p["id"]}-h">{e(p["name"])}</h3><p class="pcard__cat"><i></i>{kicker(p)}</p></div>
            <p class="pcard__line">{e(p["line"])}</p>
            <p class="pcard__goal">{e(p["goal"])}</p>
            {meta(p)}
            {connections(p)}
            <div class="pcard__links">{runs_where(p)}{source(p)}</div>
          </div>
        </article>"""


def try_button(p):
    a = APPS.get(p["id"])
    if not a:
        return ""
    return (f'<button class="pcard__try" type="button" data-app="{a["src"]}" data-title="{e(p["name"])}" data-note="{e(a["note"])}">'
            f'<span class="run__play" aria-hidden="true"></span>{e(a["label"])}</button>')


def cards(c, ps):
    if not ps:
        return ""
    return f"""
  <section class="sec cards cards--{len(ps)}" data-chapter="{c["id"]}" aria-label="More {c["name"].lower()} projects">
    <div class="wrap">
      <p class="eyebrow"><i></i>Also in {c["name"].lower()}</p>
      <div class="cards__grid">{"".join(card(p, i) for i, p in enumerate(ps))}</div>
    </div>
  </section>"""


def chapter(c):
    ps = [p for p in PROJECTS if p["group"] == c["name"]]
    n = len(ps)
    items = "".join(f'<li><a href="#{p["id"]}"><span class="chapter__plus" aria-hidden="true">+</span>{e(p["name"])}'
                    f'<span class="chapter__line">{e(p["line"])}</span></a></li>' for p in ps)
    band = f"""
  <section class="sec chapter" id="{c["id"]}" data-chapter="{c["id"]}" style="--ch: {c["color"]}; --chd: {c["dark"]}" aria-labelledby="{c["id"]}-h">
    <div class="wrap">
      <div class="chapter__panel" data-in>
        <div class="chapter__top"><span class="mono">+{c["n"]}</span><h2 id="{c["id"]}-h">{c["name"]}</h2><span class="mono">{n} project{"s" if n > 1 else ""}</span></div>
        <div class="chapter__body">
          <div class="chapter__left"><p class="chapter__p">{e(c["premise"])}</p><p class="sticker chapter__sticker" aria-hidden="true">{e(c["sticker"])}</p></div>
          <ul class="chapter__list">{items}</ul>
        </div>
      </div>
    </div>
  </section>"""
    return band + "".join(flagship(p) for p in ps if p["id"] in FLAGSHIPS) + cards(c, [p for p in ps if p["id"] not in FLAGSHIPS])


def work():
    """The work portfolios: a card per job, linking out to that job's own page."""
    out = []
    for i, p in enumerate(WORK):
        file, alt = p["shot"]
        w, h = size(file)
        out.append(f"""<article class="pcard" id="{p["id"]}" style="--i: {i}{"; --ch: " + p["color"] if "color" in p else ""}" data-in aria-labelledby="{p["id"]}-h">
          <div class="pcard__tray"><img src="img/{file}" alt="{e(alt)}" width="{w}" height="{h}" loading="lazy"></div>
          <div class="pcard__body">
            <div class="pcard__title"><i class="pcard__icon" aria-hidden="true"></i><h3 id="{p["id"]}-h">{e(p["name"])}</h3><p class="pcard__cat"><i></i>{e(p["place"])}</p></div>
            <p class="pcard__line">{e(p["line"])}</p>
            <p class="pcard__goal">{e(p["goal"])}</p>
            <p class="meta mono">{e(p["role"])} <span aria-hidden="true">—</span> {e(p["when"])}</p>
            <div class="pcard__links"><a class="btn btn--primary" href="{p["url"]}">{e(p["label"])}{ARROW}</a></div>
          </div>
        </article>""")
    return f"""
  <section class="sec cards cards--{len(WORK)} work" id="work" data-chapter="work" aria-labelledby="work-h">
    <div class="wrap">
      <div class="sec-head">
        <h2 id="work-h">Work portfolios</h2>
        <p class="sec-head__p">What I did in my jobs, one page for each.</p>
      </div>
      <div class="cards__grid">{"".join(out)}</div>
    </div>
  </section>"""


def marquee():
    words = ["Local-first", "Open source", "Made in the Philippines", "Plain files"]
    stickers = [("₱ to the centavo", "#8fc2b9", -8), ("51 jeepney routes", "#20a4b0", 6), ("37-day streak", "#ffffff", -5), ("Runs on your PC", "#f7e6bc", 7)]
    run = "".join(f'<span class="marquee__w">{w}</span><b class="sticker" style="--c: {c}; --r: {r}deg">{t}</b>'
                  for w, (t, c, r) in zip(words, stickers))
    return f'<div class="marquee__run">{run}</div><div class="marquee__run">{run}</div>'


# ---------------------------------------------------------------- the system map: which app reads which
MAP_NODES = {  # id: (x, y)
    "adobo": (130, 140), "library": (345, 140), "gallery": (130, 410), "sticky": (345, 410), "vault": (237, 275), "anyo": (155, 465), "salin": (320, 465),
    "surplus": (605, 140), "ambag": (570, 215), "para": (585, 360), "news": (610, 430),
    "jarvis": (875, 275), "habits": (1065, 140), "greeter": (1065, 410),
}
MAP_EDGES = [("adobo", "vault", ""), ("library", "vault", ""), ("gallery", "vault", ""), ("sticky", "vault", ""),
             ("surplus", "jarvis", "money"), ("habits", "jarvis", "habits"), ("jarvis", "greeter", "agenda"),
             ("habits", "greeter", "streaks")]
MAP_LABELS = [("Study", 60, 70), ("Money", 520, 70), ("Commute", 500, 310), ("Habits", 990, 70)]


def sysmap():
    names = {p["id"]: p for p in PROJECTS}
    edges = []
    for i, (a, b, label) in enumerate(MAP_EDGES):
        (x1, y1), (x2, y2) = MAP_NODES[a], MAP_NODES[b]
        mx, my = (x1 + x2) / 2, (y1 + y2) / 2
        dx, dy = x2 - x1, y2 - y1
        bend = 0.18 if label != "streaks" else 0.32
        cx, cy = mx - dy * bend, my + dx * bend
        d = f"M{x1} {y1}Q{cx:.0f} {cy:.0f} {x2} {y2}"
        c = CH[names[a]["group"]]["color"]
        lab = (f'<text class="medge__label" x="{(mx + cx) / 2:.0f}" y="{(my + cy) / 2 + 4:.0f}">{label}</text>' if label else "")
        edges.append(f'<g class="medge" data-a="{a}" data-b="{b}" style="--c: {c}; --i: {i}"><path class="medge__base" pathLength="1" d="{d}"/>'
                     f'<path class="medge__flow" pathLength="1" d="{d}"/>{lab}</g>')
    nodes = []
    for i, (nid, (x, y)) in enumerate(MAP_NODES.items()):
        if nid == "vault":
            label, c, href = "Markdown vault", "#8fc2b9", None
        else:
            p = names[nid]
            label, c, href = p["name"], color(p), f"#{nid}"
        w = max(98, round(len(label) * 8.2 + 46))
        inner = (f'<rect x="{x - w / 2:.0f}" y="{y - 20}" width="{w}" height="40" rx="20"/>'
                 f'<circle cx="{x - w / 2 + 20:.0f}" cy="{y}" r="5"/>'
                 f'<text x="{x - w / 2 + 34:.0f}" y="{y + 5}">{e(label)}</text>')
        cls = "mnode mnode--hub" if not href else "mnode"
        if href:
            nodes.append(f'<a class="{cls}" href="{href}" data-id="{nid}" style="--c: {c}; --i: {i}">{inner}</a>')
        else:
            nodes.append(f'<g class="{cls}" data-id="{nid}" style="--c: {c}; --i: {i}">{inner}</g>')
    labels = "".join(f'<text class="mlabel" x="{x}" y="{y}" style="--c: {CH[n]["color"]}">{CH[n]["n"]} {n.upper()}</text>'
                     for n, x, y in MAP_LABELS)
    aside = '<text class="mnote" x="735" y="402">no line? it works alone,</text><text class="mnote" x="735" y="430">for now</text>'
    return f"""<svg viewBox="0 0 1200 500" role="group" aria-label="How the thirteen projects connect: Adobo Suite, Library, Idea Gallery and Smart Sticky Note share one Markdown vault; Jarvis reads Surplus Planner and Habit Tracker; Personal Greeter reads Jarvis and Habit Tracker; Anyo, Salin, Ambag, Para PH and News Provider stand alone">
          {labels}{"".join(edges)}{"".join(nodes)}{aside}
        </svg>"""


def foot_col(group, title):
    links = "".join(f'<li><a href="#{p["id"]}">{e(p["name"])}</a></li>' for p in PROJECTS if p["group"] in group)
    return f'<div class="span-2 footer__col"><h3>{title}</h3><ul>{links}</ul></div>'


page = pathlib.Path("page.html").read_text(encoding="utf-8")
import random
rng = random.Random(7)
cells = []
COLS, ROWS = 18, 7
for i in range(COLS * ROWS):
    col, row = divmod(i, ROWS)
    d = f' style="--d: {(col + row) * 14}"'
    if i == COLS * ROWS - 1:                 # today: empty until the visitor checks in
        cells.append(f'<i class="hcard__today"{d}></i>')
        continue
    recent = i >= COLS * ROWS - 38           # the 37 days before today: a streak, never empty
    lvl = rng.choice([1, 2, 3, 4, 4] if recent else [0, 0, 1, 2, 3])
    cells.append(f'<i data-l="{lvl}"{d}></i>' if lvl else f"<i{d}></i>")
page = page.replace("<!--GRID-->", "".join(cells))
page = page.replace("<!--SYSMAP-->", sysmap())
page = page.replace("<!--MARQUEE-->", marquee())
page = page.replace("<!--PROJECTS-->", "".join(chapter(c) for c in CHAPTERS))
page = page.replace("<!--WORK-->", work())
page = page.replace("<!--FOOTCOLS-->", foot_col(["Study"], "Study") + foot_col(["Money", "Commute"], "Money and commute") + foot_col(["Habits"], "Habits"))
page = page.replace("{ARROW}", ARROW).replace("{EMAIL}", EMAIL).replace("{GH}", GH)
# stamp the page's own CSS and JS with a hash so a browser never keeps a stale copy
import hashlib
for f in ("site.css", "fun.js", "para.js"):
    v = hashlib.sha1(pathlib.Path(f).read_bytes()).hexdigest()[:8]
    page = page.replace(f'"{f}"', f'"{f}?v={v}"')
pathlib.Path("index.html").write_text(page, encoding="utf-8")
print("index.html", len(page), "bytes")
