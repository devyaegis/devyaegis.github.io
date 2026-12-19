"""Builds index.html from the project list below. Run: python build.py"""
import html
import pathlib

GH = "https://github.com/devyaegis"
EMAIL = "mailto:cascolangabriel@gmail.com"

# layout: "split" = text beside one screen; "pair" = text row, two screens side by side; "wide" = text row, one wide picture
PROJECTS = [
    dict(id="adobo", group="Study", name="Adobo Suite", layout="split", repo="Adobo-Suite",
         line="Study apps linked by your notes.",
         goal="Highlights stay stuck in one app and citations get checked by hand. Adobo Suite links a PDF reader, a research "
              "writer and a learning hub through one Markdown note per source, all on your own computer.",
         points=["Kulo reads and edits PDFs and exports highlights", "Hain checks every citation against the source PDF",
                 "Sarsa charts a year of study, like GitHub"],
         stack="Python, Qt, PDFium", runs="Windows and Linux",
         shots=[("adobo.webp", "Hain flagging a quote whose page number is wrong, with the cited PDF open at the right page")]),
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
    dict(id="para", group="Commute", name="Para PH", layout="wide", repo=None,
         line="Commute directions for Metro Manila.",
         goal="Jeepney routes mostly live in people's heads. Para turns route data into a map you can ask in plain words: "
              "where to ride, where to transfer and what the fare is.",
         points=["Routes ranked with live traffic from GPS pings", "Fares with the 20% senior and PWD discount",
                 "Maps on OpenStreetMap, so no paid map keys"],
         stack="Python, FastAPI, React, Leaflet", runs="Web, in development",
         shots=[("para-routes.webp", "The 51 GPS-traced jeepney routes in Para's data around Quezon Memorial Circle, drawn as lines")]),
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

e = html.escape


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
    ground = " ground-inverse" if p["layout"] == "wide" else ""
    if p["layout"] == "split":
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
    return f"""
  <section class="section proj proj--{p["layout"]}{ground}" id="{p["id"]}" aria-labelledby="{p["id"]}-h">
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
