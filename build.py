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
    dict(id="surplus", group="Money", name="Surplus Planner", layout="split", repo="finance-planner",
         line="Savings plans for Filipino pay.",
         goal="Budget apps say spend less. Surplus starts from the life you want to keep, then sends every spare peso to its "
              "best use after Philippine tax and contributions, with a Discord bot for daily logging.",
         points=["Payslips, TRAIN tax, SSS, PhilHealth and Pag-IBIG", "Couples split shared costs by share of pay",
                 "Tax checked against official calculators to the centavo"],
         stack="JavaScript, Node.js, Discord", runs="Web and phone",
         shots=[("surplus.webp", "The overview for a demo couple: ₱70,278 a month put to work, net worth and where pay goes")]),
    dict(id="para", group="Commute", name="Para PH", layout="map", repo=None,
         line="Commute directions for Metro Manila.",
         goal="Jeepney routes mostly live in people's heads. Para turns traced routes into directions: where to ride, "
              "where to change and what the fare is. Try it on Para's 51 routes.",
         trips=[("UP Diliman", [14.6549, 121.0646], "Quiapo Church", [14.5986, 120.9838]),
                ("Philcoa", [14.6537, 121.0513], "Quiapo Church", [14.5986, 120.9838]),
                ("Monumento", [14.6542, 120.9838], "Divisoria", [14.6050, 120.9719])],
         stack="Python, FastAPI, React, Leaflet", runs="Web, in development"),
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
         shots=[("jarvis.webp", "The Tools view running the seven-day agenda without the AI")]),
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

ARROW = ('<svg class="m-arrow" viewBox="0 0 12 12" aria-hidden="true"><path class="m-arrow__stem" d="M1 6h8"/>'
         '<path class="m-arrow__head" d="M4.5 2.5 8 6l-3.5 3.5"/></svg>')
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

e = html.escape


def meta_link(p):
    if p["repo"]:
        link = (f'<a class="link" href="{GH}/{p["repo"]}" aria-label="See the code on GitHub for {e(p["name"])}">See the code on GitHub</a>')
    else:
        link = '<p class="proj__private">Private repository</p>'
    return (f'<dl class="proj__meta"><div><dt>Built with</dt><dd>{e(p["stack"])}</dd></div><div><dt>Runs on</dt><dd>{e(p["runs"])}</dd></div></dl>'
            f"\n          {link}")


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
            from PIL import Image
            w, h = Image.open(f"img/{file}").size
            screens.append(f'<img class="frame__img" id="{pid}-s-{k}" src="img/{file}" alt="{e(alt)}" width="{w}" height="{h}" loading="lazy"{hid}>')
        else:
            screens.append(MOCKS[file].replace('<div class="frame__img', f'<div id="{pid}-s-{k}"{hid} class="frame__img', 1))
    return f"""<div class="grid grid--top">
        <div class="span-5 proj__text">
          <p class="proj__goal">{e(p["goal"])}</p>
          <div class="tabs" role="tablist" aria-label="The parts of {e(p["name"])}">{tabs}</div>
          <div class="app-panels">{panels}</div>
          {meta_link(p)}
        </div>
        <div class="frame frame--photo shot shot--apps span-6 start-7">{"".join(screens)}</div>
      </div>"""


def map_body(p):
    import json
    chips = "".join(f'<button class="para-chip" type="button" data-trip=\'{e(json.dumps([dict(label=a, at=ac), dict(label=b, at=bc)]))}\'>{e(a)} to {e(b)}</button>'
                    for a, ac, b, bc in p["trips"])
    return f"""<div class="grid grid--top para" data-para data-routes="data/para-routes.json" data-leaflet="assets/vendor/leaflet/leaflet.js">
        <div class="span-5 proj__text para-side">
          <p class="proj__goal">{e(p["goal"])}</p>
          <form class="para-form" novalidate>
            <div class="para-fields">
              <div class="para-field"><label for="para-from">From</label><input id="para-from" name="from" type="text" autocomplete="off" placeholder="Philcoa" required></div>
              <div class="para-field"><label for="para-to">To</label><input id="para-to" name="to" type="text" autocomplete="off" placeholder="Quiapo Church" required></div>
            </div>
            <button class="btn btn--primary para-go" type="submit">Find a jeepney</button>
          </form>
          <div class="para-chips" aria-label="Example trips">{chips}</div>
          <p class="para-status" role="status" aria-live="polite">Type two places, tap the map twice, or pick an example.</p>
          {meta_link(p)}
        </div>
        <div class="span-6 start-7 para-mapwrap"><div class="para-map" role="application" aria-label="Map of Para's jeepney routes in Metro Manila"><img class="para-map__still" src="img/para-still.webp" srcset="img/para-still-600.webp 600w, img/para-still.webp 1200w" sizes="(max-width: 1023px) 100vw, 628px" alt="" width="1200" height="800" loading="lazy"></div><ol class="para-trips" aria-label="Trips"></ol></div>
      </div>"""


def text_block(p, cls):
    items = "".join(f"<li>{e(x)}</li>" for x in p["points"])
    if p["repo"]:
        link = (f'<a class="link" href="{GH}/{p["repo"]}" aria-label="See the code on GitHub for {e(p["name"])}">See the code on GitHub</a>')
    else:
        link = '<p class="proj__private">Private repository</p>'
    return f"""<div class="{cls} proj__text">
          <p class="proj__goal">{e(p["goal"])}</p>
          <ul class="proj__points">{items}</ul>
          <dl class="proj__meta"><div><dt>Built with</dt><dd>{e(p["stack"])}</dd></div><div><dt>Runs on</dt><dd>{e(p["runs"])}</dd></div></dl>
          {link}
        </div>"""


def shot(file, alt, cls):
    if file == "MARKDOWN":
        return f'<div class="frame shot shot--md {cls}">{MARKDOWN}</div>'
    if file == "sticky.webp":
        return (f'<div class="frame shot shot--small {cls}"><img src="img/{file}" alt="{e(alt)}" width="380" height="330" loading="lazy"></div>')
    from PIL import Image
    w, h = Image.open(f"img/{file}").size
    return f'<div class="frame frame--photo shot {cls}"><img class="frame__img" src="img/{file}" alt="{e(alt)}" width="{w}" height="{h}" loading="lazy"></div>'


def section(p):
    head = (f'<div class="section-head"><p class="t-label">{p["group"]}</p>'
            f'<h2 id="{p["id"]}-h">{e(p["name"])}. <span class="muted">{e(p["line"])}</span></h2></div>')
    ground = " ground-inverse" if p["layout"] in ("wide", "map") else ""
    if p["layout"] == "tabs":
        body = tabs_body(p)
    elif p["layout"] == "map":
        body = map_body(p)
    elif p["layout"] == "split":
        body = f"""<div class="grid grid--top">
        {text_block(p, "span-5")}
        {shot(*p["shots"][0], "span-6 start-7")}
      </div>"""
    elif p["layout"] == "pair":
        body = f"""<div class="grid grid--top proj__row">
        {text_block(p, "span-12 proj__text--row")}
      </div>
      <div class="grid proj__pair">
        {shot(*p["shots"][0], "span-6")}
        {shot(*p["shots"][1], "span-6 start-7")}
      </div>"""
    else:
        body = f"""<div class="grid grid--top proj__row">
        {text_block(p, "span-12 proj__text--row")}
      </div>
      {shot(*p["shots"][0], "shot--wide")}"""
    hm = ' style="--hm: 2"' if p["layout"] == "map" else ""
    return f"""
  <section class="section proj proj--{p["layout"]}{ground}" id="{p["id"]}" aria-labelledby="{p["id"]}-h"{hm}>
    <div class="wrap">
      {head}
      {body}
    </div>
  </section>"""


def nav_col(group, title):
    links = "".join(f'<a href="#{p["id"]}">{e(p["name"])}<span>{e(p["line"].rstrip("."))}</span></a>'
                    for p in PROJECTS if p["group"] in group)
    return f'<div class="menu-col span-4"><p class="t-label">{title}</p>{links}</div>'


def foot_col(group, title):
    links = "".join(f'<li><a href="#{p["id"]}">{e(p["name"])}</a></li>' for p in PROJECTS if p["group"] in group)
    return f'<div class="span-2 footer__col"><h3>{title}</h3><ul>{links}</ul></div>'


page = pathlib.Path("page.html").read_text(encoding="utf-8")
import random
rng = random.Random(7)
cells = []
for i in range(18 * 7):
    recent = i >= 18 * 7 - 37          # the last 37 days: a streak, never empty
    lvl = rng.choice([1, 2, 3, 4, 4] if recent else [0, 0, 1, 2, 3])
    cells.append(f'<i data-l="{lvl}"></i>' if lvl else "<i></i>")
page = page.replace("<!--GRID-->", "".join(cells))
page = page.replace("<!--PROJECTS-->", "".join(section(p) for p in PROJECTS))
page = page.replace("<!--NAVCOLS-->", nav_col(["Study"], "Study") + nav_col(["Money", "Commute"], "Money and commute") + nav_col(["Habits"], "Habits"))
page = page.replace("<!--FOOTCOLS-->", foot_col(["Study"], "Study") + foot_col(["Money", "Commute"], "Money and commute") + foot_col(["Habits"], "Habits"))
page = page.replace("{ARROW}", ARROW).replace("{EMAIL}", EMAIL).replace("{GH}", GH)
pathlib.Path("index.html").write_text(page, encoding="utf-8")
print("index.html", len(page), "bytes")
