#!/usr/bin/env python3
"""Authoring helper that emits the curated seed JSON files.

The generated JSON in Packages/TimeMachineKit/Sources/TimeMachineKit/Resources/Seed is the
source of truth that ships in the app; this script only exists to keep repetitive fields
(source descriptors, licences) consistent while curating. Edit here, re-run, review the diff.

Curation rules applied here:
  * Every record cites at least one real, publicly accessible source.
  * Coordinates were entered by hand and are marked "approximate" / "area" / "representative".
    None is marked "verified" until tools/verify_seed.py has checked it against Wikidata.
  * Traditional / legendary dates are "historical_interpretation" and tagged "legend"/"tradition".
  * No borders or polygons are included. Political control is recorded as text spans.
  * Sources have verification "unverified" and no access date: they were not fetched while
    curating (the curation environment had no access to Wikipedia/Wikidata).
"""
import json
import os
import sys
from urllib.parse import quote

OUT = os.path.join(os.path.dirname(__file__), "..", "..", "Packages", "TimeMachineKit", "Sources",
                   "TimeMachineKit", "Resources", "Seed")

DOC, INT, SPEC = "documented_fact", "historical_interpretation", "speculative_reconstruction"


def wp(title, lang="en"):
    return {
        "name": f"Wikipedia ({lang}): {title}",
        "url": f"https://{lang}.wikipedia.org/wiki/{quote(title.replace(' ', '_'), safe='(),_\'')}",
        "type": "encyclopedia",
        "licence": "CC BY-SA 4.0",
        "attribution": "Wikipedia contributors",
        "verification": "unverified",
    }


def unesco(site_id, name):
    return {
        "name": f"UNESCO World Heritage List: {name}",
        "url": f"https://whc.unesco.org/en/list/{site_id}/",
        "type": "heritageRegister",
        "licence": "© UNESCO — cited by link, text not reproduced",
        "verification": "unverified",
    }


def wpref(title, lang="en"):
    return {"language": lang, "title": title}


def rng(start, end=None):
    return {"start": start, "end": end if end is not None else "present"}


def phase(title, kind, start, end, summary, evidence=DOC):
    return {"title": title, "kind": kind, "range": rng(start, end), "summary": summary, "evidence": evidence}


def person(name, role, evidence=DOC):
    return {"name": name, "role": role, "evidence": evidence}


def place(id, name, city, category, lat, lon, precision, start, end, summary, significance, sources,
          evidence=DOC, confidence="high", secondary=(), architecture=None, phases=(), people=(),
          wiki=None, lost=False, alt=(), tags=()):
    return {
        "id": id, "name": name, "alternateNames": list(alt), "cityId": city, "category": category,
        "secondaryCategories": list(secondary), "coordinate": {"latitude": lat, "longitude": lon},
        "locationPrecision": precision, "existence": rng(start, end), "summary": summary,
        "significance": significance, "architecture": architecture, "phases": list(phases),
        "people": list(people), "evidence": evidence, "confidence": confidence, "sources": list(sources),
        "wikipedia": wiki, "isLost": lost, "provenance": "curated_seed", "tags": list(tags),
    }


def event(id, title, city, start, summary, category, sources, place_id=None, coord=None, precision="area",
          evidence=DOC, confidence="high", end=None):
    return {
        "id": id, "title": title, "summary": summary, "date": {"start": start, "end": end} if end else {"start": start, "end": start},
        "cityId": city, "placeId": place_id,
        "coordinate": {"latitude": coord[0], "longitude": coord[1]} if coord else None,
        "locationPrecision": precision, "category": category, "evidence": evidence, "confidence": confidence,
        "sources": list(sources), "provenance": "curated_seed",
    }


def control(polity, start, end, evidence=DOC, civ=None, note=None):
    return {"polity": polity, "civilizationId": civ, "range": rng(start, end), "note": note, "evidence": evidence}


def name_span(name, start, end):
    return {"name": name, "range": rng(start, end)}


def dataset(cities=(), places=(), events=(), periods=(), civs=(), collections=()):
    return {
        "metadata": {
            "datasetVersion": "2026.12-seed.1",
            "provenance": "curated_seed",
            "description": "Hand-curated demonstration dataset. Every record cites public sources; coordinates "
                           "and source links are pending machine verification (tools/verify_seed.py).",
            "curationNotes": [
                "Coordinates are hand-entered approximations (about ±150 m for buildings) and are shown with an uncertainty indicator.",
                "Traditional and legendary dates are labelled as historical interpretation.",
                "No territorial borders are included; political control is given as dated text spans.",
            ],
        },
        "cities": list(cities), "places": list(places), "events": list(events), "periods": list(periods),
        "civilizations": list(civs), "collections": list(collections),
    }


# ---------------------------------------------------------------------------------------------
# ZURICH
# ---------------------------------------------------------------------------------------------
ZH = "zurich"
zurich_city = {
    "id": ZH, "name": "Zurich", "country": "Switzerland",
    "coordinate": {"latitude": 47.3717, "longitude": 8.5423}, "viewSpanMeters": 2600,
    "summary": "Zurich grew at the outflow of the Limmat from Lake Zurich. Lakeside villages stood here in prehistory; "
               "the Romans kept a customs post called Turicum; the medieval town formed around two great churches and a royal "
               "palace on the Lindenhof; and the city became a centre of the Swiss Reformation and later of Swiss industry and finance.",
    "historicalNames": [name_span("Turicum", "c. 15 BCE", "5th century"), name_span("Zürich", "10th century", None)],
    "politicalControl": [
        control("Roman Empire", "c. 15 BCE", "c. 401", INT, "roman-empire", "Roman control followed the Alpine campaigns of 15 BCE; troops withdrew from the Rhine frontier around 401."),
        control("Frankish realm", "6th century", "843", INT, "frankish-realm"),
        control("East Francia / Holy Roman Empire", "843", "1648", INT, "holy-roman-empire", "The Peace of Westphalia (1648) formally recognised the Swiss Confederacy's exemption from the Empire."),
        control("Imperial city (Reichsstadt) of Zurich", "1218", "1798", DOC, None, "Imperial immediacy followed the extinction of the House of Zähringen in 1218."),
        control("Old Swiss Confederacy (member)", "1351", "1798", DOC, "old-swiss-confederacy"),
        control("Helvetic Republic", "1798", "1803", DOC, None),
        control("Swiss Confederation", "1803", None, DOC, None, "Federal state since 1848."),
    ],
    "sources": [wp("History of Zürich"), wp("Zürich")],
}

zurich_places = [
    place("zurich-pile-dwellings", "Prehistoric lakeside settlements (Kleiner Hafner)", ZH, "archaeological_site",
          47.3655, 8.5445, "area", "c. 4300 BCE", "c. 850 BCE",
          "Remains of prehistoric pile-dwelling villages lie under the water and shoreline where the Limmat leaves Lake Zurich. "
          "The Kleiner Hafner site is one of the Zurich components of the UNESCO serial site of prehistoric pile dwellings.",
          "Among the earliest evidence of settlement in what is now central Zurich, preserved in waterlogged layers that keep wood, textiles and food remains.",
          [unesco(1363, "Prehistoric Pile Dwellings around the Alps"), wp("Prehistoric pile dwellings around the Alps"), wp("Kleiner Hafner")],
          evidence=INT, confidence="medium", secondary=["ancient_civilization"], lost=True,
          phases=[phase("Intermittent lakeside villages", "in_use", "c. 4300 BCE", "c. 850 BCE",
                        "Villages were repeatedly built and abandoned over several thousand years; occupation was not continuous.", INT),
                  phase("Underwater archaeology", "excavation", "20th century", None,
                        "The submerged layers have been studied by underwater archaeologists.", INT)],
          wiki=wpref("Kleiner Hafner"), tags=["neolithic", "bronze age", "unesco"]),

    place("zurich-turicum", "Turicum (Roman settlement)", ZH, "roman_empire", 47.3722, 8.5415, "area", "c. 15 BCE", "5th century",
          "Roman Zurich, called Turicum, was a small settlement (vicus) at the Limmat crossing. A 2nd-century tombstone found on "
          "the Lindenhof names the 'statio Turicensis', a Roman customs station on goods moving between Gaul and Raetia.",
          "The tombstone is the earliest written record of Zurich's name.",
          [wp("Turicum", "de"), wp("History of Zürich")],
          confidence="medium", secondary=["archaeological_site"], alt=["Turicum", "Statio Turicensis"],
          phases=[phase("Roman vicus and customs station", "in_use", "c. 15 BCE", "4th century",
                        "A civilian settlement with a customs post on the route along the lake and river.", DOC),
                  phase("Late Roman fort on the Lindenhof", "construction", "4th century", "5th century",
                        "A fort was built on the Lindenhof hill in the late Roman period.", INT)],
          wiki=wpref("Turicum", "de"), tags=["roman"]),

    place("zurich-lindenhof", "Lindenhof", ZH, "archaeological_site", 47.3730, 8.5409, "area", "c. 15 BCE", None,
          "A moraine hill above the Limmat, now a public square shaded by lime trees. It was the site of a late Roman fort and "
          "later of a Carolingian and Ottonian royal palace (Pfalz).",
          "The political core of early Zurich: Roman, Frankish and imperial power all sat on this hill.",
          [wp("Lindenhof (Zürich)", "de"), wp("History of Zürich")],
          confidence="medium", secondary=["roman_empire", "medieval_settlement"],
          phases=[phase("Roman presence", "in_use", "c. 15 BCE", "4th century", "Roman finds include the tombstone naming Turicum.", DOC),
                  phase("Late Roman fort", "construction", "4th century", "5th century", "A fortification on the hilltop.", INT),
                  phase("Royal palace (Pfalz)", "in_use", "9th century", "13th century",
                        "Carolingian and later Ottonian kings maintained a palace here.", INT),
                  phase("Public square", "in_use", "13th century", None, "After the palace declined, the hill became an open space.", INT)],
          wiki=wpref("Lindenhof (Zürich)", "de")),

    place("zurich-fraumuenster", "Fraumünster", ZH, "religious_monument", 47.3697, 8.5413, "approximate", "853", None,
          "A church of a former Benedictine convent founded in 853 by King Louis the German, whose daughter Hildegard became its "
          "first abbess. The abbesses long held important rights in the town, including the right to mint coins.",
          "One of Zurich's founding institutions. In 1524 the last abbess handed the convent to the city during the Reformation. "
          "The choir windows by Marc Chagall were installed in 1970.",
          [wp("Fraumünster")],
          secondary=["historical_building"], alt=["Fraumuenster"],
          phases=[phase("Convent founded", "founding", "853", "853", "Founded by Louis the German for his daughter Hildegard."),
                  phase("Royal convent", "in_use", "853", "1524", "A convent for noblewomen with extensive rights in Zurich."),
                  phase("Handed to the city", "conversion", "1524", "1524", "Abbess Katharina von Zimmern transferred the convent to the city."),
                  phase("Protestant parish church", "in_use", "1524", None, "Used as a Reformed church."),
                  phase("Chagall windows", "restoration", "1970", "1970", "Five stained-glass choir windows by Marc Chagall.")],
          people=[person("Louis the German", "Founder"), person("Hildegard", "First abbess"),
                  person("Katharina von Zimmern", "Last abbess"), person("Marc Chagall", "Artist of the choir windows")],
          wiki=wpref("Fraumünster")),

    place("zurich-grossmuenster", "Grossmünster", ZH, "religious_monument", 47.3700, 8.5440, "approximate", "c. 1100", None,
          "A Romanesque church begun around 1100, with twin towers that define Zurich's skyline. According to medieval legend, "
          "Charlemagne founded an earlier church here at the graves of the city's patron saints Felix and Regula; that story is "
          "a tradition, not documented history.",
          "Huldrych Zwingli began preaching here on 1 January 1519, launching the Reformation in Zurich, which spread through much "
          "of Switzerland and influenced Reformed Protestantism worldwide.",
          [wp("Grossmünster")],
          secondary=["historical_building"], alt=["Grossmuenster", "Great Minster"],
          architecture="Romanesque three-aisled basilica; the upper parts of the towers date from the late 15th century and their "
                       "present tops were rebuilt after a fire in the 18th century.",
          phases=[phase("Romanesque church built", "construction", "c. 1100", "c. 1220", "Construction of the present church."),
                  phase("Towers raised", "construction", "late 15th century", "late 15th century", "Upper storeys added to the towers.", INT),
                  phase("Centre of the Zurich Reformation", "conversion", "1519", None, "Zwingli and later Heinrich Bullinger preached here."),
                  phase("Tower tops rebuilt after fire", "rebuilding", "c. 1780s", "c. 1780s", "The towers received their present tops after a fire in 1763.", INT)],
          people=[person("Huldrych Zwingli", "Reformer, preacher from 1519"), person("Heinrich Bullinger", "Zwingli's successor from 1531"),
                  person("Charlemagne", "Legendary founder", INT)],
          wiki=wpref("Grossmünster"), tags=["reformation", "charlemagne legend"]),

    place("zurich-st-peter", "St. Peter", ZH, "religious_monument", 47.3713, 8.5408, "approximate", "9th century", None,
          "Zurich's oldest parish church. Excavations found remains of early medieval predecessors; the present nave was rebuilt in "
          "the Baroque style in the early 18th century. Its tower carries clock faces about 8.7 m across, among the largest in Europe.",
          "Rudolf Brun, the first mayor of Zurich, is buried in the tower; the writer Johann Caspar Lavater was pastor here.",
          [wp("St. Peter (Zürich)", "de")],
          confidence="medium", secondary=["historical_building"],
          phases=[phase("Early medieval church", "construction", "9th century", "12th century", "Earlier churches on the site.", INT),
                  phase("Baroque nave", "rebuilding", "1705", "1706", "The nave was rebuilt in its present form.")],
          people=[person("Rudolf Brun", "First mayor of Zurich, buried here"), person("Johann Caspar Lavater", "Pastor")],
          wiki=wpref("St. Peter (Zürich)", "de")),

    place("zurich-wasserkirche", "Wasserkirche", ZH, "religious_monument", 47.3696, 8.5436, "approximate", "1479", None,
          "A late Gothic church built from 1479 to 1484 on what was then a small island in the Limmat, at the spot where, by legend, "
          "Felix and Regula were martyred.",
          "After the Reformation the church was put to secular use, including for many years as the city library.",
          [wp("Wasserkirche")],
          confidence="medium", secondary=["historical_building"],
          phases=[phase("Late Gothic church built", "construction", "1479", "1484", "Built on an island in the river."),
                  phase("Secular use after the Reformation", "conversion", "16th century", "20th century", "Used for non-religious purposes, including as a library.", INT)],
          wiki=wpref("Wasserkirche")),

    place("zurich-rathaus", "Rathaus (Town Hall)", ZH, "historical_building", 47.3717, 8.5427, "approximate", "1694", None,
          "A Baroque town hall built from 1694 to 1698 on piers in the Limmat, replacing an older town hall on the same site.",
          "Seat of the cantonal and city parliaments.",
          [wp("Rathaus Zürich", "de")],
          confidence="medium",
          phases=[phase("Baroque town hall built", "construction", "1694", "1698", "Built over the river.")],
          wiki=wpref("Rathaus Zürich", "de")),

    place("zurich-predigerkirche", "Predigerkirche", ZH, "religious_monument", 47.3735, 8.5446, "approximate", "13th century", None,
          "The church of a Dominican friary founded in the 13th century. The friary was dissolved in the Reformation; its tall "
          "neo-Gothic spire was added around 1900.",
          "One of the main Gothic churches of the old town; the Zurich Central Library stands on the friary's former grounds.",
          [wp("Predigerkirche (Zürich)", "de")],
          evidence=INT, confidence="medium",
          phases=[phase("Dominican friary", "in_use", "13th century", "1524", "A friary of the Dominican order.", INT),
                  phase("Dissolved in the Reformation", "conversion", "1524", "1524", "The friary was closed.", INT),
                  phase("Neo-Gothic spire", "construction", "c. 1900", "c. 1900", "The tower received its spire.", INT)],
          wiki=wpref("Predigerkirche (Zürich)", "de")),

    place("zurich-city-walls", "Medieval city fortifications", ZH, "fortification", 47.3740, 8.5440, "representative",
          "13th century", "19th century",
          "Medieval Zurich was enclosed by walls, towers and moats on both banks of the Limmat. Most of the fortifications were "
          "demolished in the 19th century to let the city expand.",
          "The outline of the walls still shapes the old town's streets. The course of the walls is not drawn on the map: "
          "only a representative point is shown until a sourced outline is imported.",
          [wp("History of Zürich"), wp("Schanzengraben", "de")],
          evidence=INT, confidence="medium", lost=True,
          phases=[phase("Medieval walls", "in_use", "13th century", "17th century", "Walls and gates around the medieval town.", INT),
                  phase("Demolition", "demolition", "1830s", "19th century", "Demolition began in the 1830s.", INT)],
          wiki=wpref("History of Zürich"), tags=["walls"]),

    place("zurich-schanzengraben", "Schanzengraben", ZH, "fortification", 47.3690, 8.5355, "representative", "17th century", None,
          "A water-filled moat that is a surviving part of Zurich's 17th-century Baroque fortifications. Today it is a quiet "
          "canal with a footpath.",
          "One of the few visible remains of the city's early modern defences.",
          [wp("Schanzengraben", "de")],
          evidence=INT, confidence="medium",
          phases=[phase("Baroque fortification", "construction", "17th century", "17th century", "Built as part of a new ring of bastions.", INT),
                  phase("Canal and promenade", "in_use", "19th century", None, "The bastions were removed but the moat was kept.", INT)],
          wiki=wpref("Schanzengraben", "de")),

    place("zurich-bahnhofstrasse", "Bahnhofstrasse", ZH, "infrastructure", 47.3707, 8.5394, "representative", "1864", None,
          "A street laid out from the 1860s along the line of the filled-in Fröschengraben, the old moat outside the western "
          "city wall, linking the new railway station to the lake.",
          "Its route records the city's former western edge. It became one of Europe's best-known shopping and banking streets.",
          [wp("Bahnhofstrasse")],
          secondary=["historical_building"],
          phases=[phase("Street laid out", "construction", "1864", "1867", "The moat was filled and the street built.", INT)],
          wiki=wpref("Bahnhofstrasse")),

    place("zurich-hauptbahnhof", "Zurich main station", ZH, "infrastructure", 47.3779, 8.5402, "approximate", "1847", None,
          "Terminus of the Swiss Northern Railway, Switzerland's first railway line entirely within the country, which opened to "
          "Baden in 1847. The present station hall was completed in 1871.",
          "The start of the Swiss railway age and of Zurich's growth as a transport hub.",
          [wp("Zürich Hauptbahnhof")],
          secondary=["historical_building"], alt=["Zürich HB", "Zurich HB"],
          phases=[phase("First station", "construction", "1847", "1847", "Terminus of the line to Baden."),
                  phase("Present station building", "rebuilding", "1865", "1871", "Built to designs by Jakob Friedrich Wanner.")],
          people=[person("Alfred Escher", "Railway pioneer; his monument stands in front of the station")],
          wiki=wpref("Zürich Hauptbahnhof")),

    place("zurich-eth", "ETH Zurich main building", ZH, "historical_building", 47.3764, 8.5481, "approximate", "1858", None,
          "Main building of the Federal Polytechnic School, founded in 1855, built from 1858 to 1864 to designs by Gottfried Semper.",
          "Home of a university whose staff and alumni include many Nobel laureates; a landmark of 19th-century Swiss modernisation.",
          [wp("ETH Zurich")],
          confidence="high",
          phases=[phase("Semper building", "construction", "1858", "1864", "Main building constructed.")],
          people=[person("Gottfried Semper", "Architect")],
          wiki=wpref("ETH Zurich")),
]

zurich_events = [
    event("ev-zurich-853", "Fraumünster convent founded", ZH, "853", "Louis the German founds the convent and gives it to his daughter Hildegard.",
          "religious", [wp("Fraumünster")], place_id="zurich-fraumuenster"),
    event("ev-zurich-1218", "Zurich becomes an imperial city", ZH, "1218",
          "After the House of Zähringen dies out, Zurich comes directly under the Emperor (imperial immediacy).",
          "political", [wp("History of Zürich")], coord=(47.3717, 8.5423), confidence="medium"),
    event("ev-zurich-1336", "Rudolf Brun's guild constitution", ZH, "1336",
          "Rudolf Brun takes power and introduces a constitution that gives the craft guilds a share of government.",
          "political", [wp("History of Zürich"), wp("Rudolf Brun")], coord=(47.3717, 8.5423), confidence="medium"),
    event("ev-zurich-1351", "Zurich joins the Swiss Confederacy", ZH, "1351", "Zurich enters an alliance with the Confederates.",
          "political", [wp("History of Zürich")], coord=(47.3717, 8.5423)),
    event("ev-zurich-1519", "Zwingli begins preaching at the Grossmünster", ZH, "1519",
          "On 1 January 1519 Huldrych Zwingli starts his ministry, beginning the Reformation in Zurich.",
          "religious", [wp("Huldrych Zwingli"), wp("Grossmünster")], place_id="zurich-grossmuenster"),
    event("ev-zurich-1524", "The Fraumünster convent is handed to the city", ZH, "1524",
          "Abbess Katharina von Zimmern transfers the convent and its rights to the city.",
          "religious", [wp("Fraumünster"), wp("Katharina von Zimmern")], place_id="zurich-fraumuenster"),
    event("ev-zurich-1847", "First Swiss railway line opens", ZH, "1847",
          "The Swiss Northern Railway opens between Zurich and Baden.", "technological",
          [wp("Swiss Northern Railway"), wp("Zürich Hauptbahnhof")], place_id="zurich-hauptbahnhof"),
    event("ev-zurich-1855", "Federal Polytechnic School founded", ZH, "1855",
          "The federal government founds the polytechnic school that becomes ETH Zurich.", "cultural",
          [wp("ETH Zurich")], place_id="zurich-eth"),
]

# ---------------------------------------------------------------------------------------------
# SOFIA
# ---------------------------------------------------------------------------------------------
SF = "sofia"
sofia_city = {
    "id": SF, "name": "Sofia", "country": "Bulgaria",
    "coordinate": {"latitude": 42.6977, "longitude": 23.3219}, "viewSpanMeters": 3200,
    "summary": "Sofia stands on the site of Serdica, a Thracian and then Roman city at the foot of Mount Vitosha. It was a "
               "late Roman provincial capital, a Byzantine and Bulgarian stronghold, an Ottoman administrative centre, and "
               "since 1879 the capital of modern Bulgaria. Roman streets lie directly beneath today's city centre.",
    "historicalNames": [name_span("Serdica", "1st century", "9th century"), name_span("Sredets", "809", "14th century"),
                        name_span("Sofia", "14th century", None)],
    "politicalControl": [
        control("Roman Empire", "29 BCE", "395", DOC, "roman-empire", "Roman conquest of the region is dated to 29 BCE."),
        control("Eastern Roman (Byzantine) Empire", "395", "809", DOC, "byzantine-empire"),
        control("First Bulgarian Empire", "809", "1018", DOC, "first-bulgarian-empire", "Taken by Khan Krum in 809."),
        control("Byzantine Empire", "1018", "c. 1194", INT, "byzantine-empire"),
        control("Second Bulgarian Empire", "c. 1194", "1382", INT, "second-bulgarian-empire"),
        control("Ottoman Empire", "1382", "1878", INT, "ottoman-empire", "Sources date the Ottoman capture to 1382 or 1385."),
        control("Bulgaria", "1878", None, DOC, None, "Capital since 1879."),
    ],
    "sources": [wp("Sofia"), wp("History of Sofia"), wp("Serdica")],
}

sofia_places = [
    place("sofia-serdica", "Ancient Serdica", SF, "roman_empire", 42.6975, 23.3215, "area", "1st century", None,
          "Serdica grew from a settlement of the Thracian Serdi tribe into a Roman city, named Ulpia Serdica under Trajan. In the "
          "late 3rd century it became capital of the province of Dacia Mediterranea. Streets, walls and buildings of the Roman "
          "and early Byzantine city are displayed around the Serdika metro station.",
          "One of the most important cities of the late Roman Balkans; several emperors stayed here.",
          [wp("Serdica"), wp("History of Sofia")],
          secondary=["archaeological_site", "ancient_civilization"], alt=["Serdica", "Ulpia Serdica", "Serdika"],
          phases=[phase("Roman city of Serdica", "in_use", "1st century", "447", "A growing Roman provincial city."),
                  phase("Destroyed by the Huns", "damage", "447", "447", "Sacked by the Huns under Attila."),
                  phase("Rebuilt under Justinian", "rebuilding", "6th century", "6th century", "Reconstructed and refortified.", INT),
                  phase("Archaeological complex on display", "museum", "2016", None, "Excavated remains opened to the public at the Serdika station.", INT)],
          wiki=wpref("Serdica"), tags=["roman", "thracian"]),

    place("sofia-rotunda", "Church of St George (Rotunda)", SF, "religious_monument", 42.6969, 23.3233, "approximate", "4th century", None,
          "A red-brick Roman rotunda built in the 4th century, regarded as the oldest building in Sofia. Layers of medieval frescoes "
          "survive inside; in the Ottoman period it was used as a mosque.",
          "A rare intact late Roman building standing among the excavated streets of Serdica.",
          [wp("Church of St George, Sofia")],
          secondary=["roman_empire", "historical_building"], alt=["St George Rotunda", "Rotunda of St George"],
          architecture="Cylindrical domed brick rotunda on a square base.",
          phases=[phase("Roman rotunda built", "construction", "4th century", "4th century", "Built as part of a Roman complex."),
                  phase("Medieval church with frescoes", "in_use", "10th century", "14th century", "Several layers of wall paintings were added."),
                  phase("Ottoman mosque", "conversion", "16th century", "1878", "Converted to a mosque; frescoes covered.", INT),
                  phase("Church again, restored", "restoration", "20th century", None, "Frescoes uncovered and restored.", INT)],
          wiki=wpref("Church of St George, Sofia")),

    place("sofia-st-sofia", "Saint Sofia Church", SF, "religious_monument", 42.6966, 23.3311, "approximate", "4th century", None,
          "A brick basilica built in the 6th century on the site of earlier churches and a Roman necropolis. From the 14th century "
          "the city itself took its name from the church.",
          "Gave Sofia its name. It served as a mosque under Ottoman rule and was later restored as a church.",
          [wp("Saint Sofia Church, Sofia")],
          secondary=["historical_building"], alt=["Hagia Sofia (Sofia)", "Sveta Sofia"],
          phases=[phase("Earlier churches and necropolis", "in_use", "4th century", "5th century", "Earlier Christian buildings on the site.", INT),
                  phase("Present basilica built", "construction", "6th century", "6th century", "Built in the reign of Justinian.", INT),
                  phase("Ottoman mosque", "conversion", "16th century", "19th century", "Used as a mosque; earthquakes in the 19th century damaged it.", INT),
                  phase("Restored as a church", "restoration", "20th century", None, "Restored and reconsecrated.", INT)],
          wiki=wpref("Saint Sofia Church, Sofia")),

    place("sofia-boyana", "Boyana Church", SF, "religious_monument", 42.6448, 23.2664, "approximate", "10th century", None,
          "A small medieval church in three building phases at the foot of Vitosha. Its second layer of murals, painted in 1259 "
          "for the sebastocrator Kaloyan, is among the most important collections of medieval Eastern European painting.",
          "A UNESCO World Heritage Site since 1979.",
          [unesco(42, "Boyana Church"), wp("Boyana Church")],
          secondary=["historical_building"],
          phases=[phase("Eastern church", "construction", "10th century", "10th century", "The first, eastern part of the church.", INT),
                  phase("Kaloyan's extension and murals", "construction", "1259", "1259", "The middle church and its frescoes."),
                  phase("Western extension", "construction", "19th century", "19th century", "A third building phase.", INT),
                  phase("World Heritage Site", "museum", "1979", None, "Inscribed on the UNESCO list.")],
          people=[person("Sebastocrator Kaloyan", "Patron of the 1259 church and murals")],
          wiki=wpref("Boyana Church"), tags=["unesco", "medieval"]),

    place("sofia-nevsky", "Alexander Nevsky Cathedral", SF, "religious_monument", 42.6959, 23.3328, "approximate", "1882", None,
          "A Neo-Byzantine Orthodox cathedral designed by Alexander Pomerantsev. The foundation stone was laid in 1882 and the "
          "building was completed in 1912.",
          "Built in memory of the Russian soldiers who died in the Russo-Turkish War of 1877–78, which led to Bulgaria's independence.",
          [wp("Alexander Nevsky Cathedral, Sofia")],
          secondary=["historical_building"],
          phases=[phase("Foundation stone", "founding", "1882", "1882", "Foundation stone laid."),
                  phase("Main construction", "construction", "1904", "1912", "The cathedral was built.")],
          people=[person("Alexander Pomerantsev", "Architect")],
          wiki=wpref("Alexander Nevsky Cathedral, Sofia")),

    place("sofia-amphitheatre", "Amphitheatre of Serdica", SF, "archaeological_site", 42.6974, 23.3289, "approximate", "c. 300", "5th century",
          "Remains of a Roman amphitheatre, built around the turn of the 4th century, found in 2004 during hotel construction. "
          "Parts are preserved on display inside the building.",
          "Evidence of Serdica's importance as an imperial residence city in late antiquity.",
          [wp("Serdica")],
          evidence=INT, confidence="medium", secondary=["roman_empire"], lost=True,
          phases=[phase("Amphitheatre in use", "in_use", "c. 300", "5th century", "Venue for games and spectacles.", INT),
                  phase("Rediscovered", "excavation", "2004", None, "Found during construction work.", INT)],
          wiki=wpref("Serdica")),

    place("sofia-banya-bashi", "Banya Bashi Mosque", SF, "religious_monument", 42.6998, 23.3218, "approximate", "1566", None,
          "An Ottoman mosque completed in 1566, commonly attributed to the architect Mimar Sinan. Its name refers to the mineral "
          "baths over which it was built.",
          "The only Ottoman-era mosque in Sofia still used for worship.",
          [wp("Banya Bashi Mosque")],
          secondary=["historical_building"],
          phases=[phase("Built", "construction", "1566", "1566", "Completed in the Ottoman period.")],
          people=[person("Mimar Sinan", "Attributed architect", INT)],
          wiki=wpref("Banya Bashi Mosque"), tags=["ottoman"]),

    place("sofia-st-nedelya", "St Nedelya Church", SF, "religious_monument", 42.6964, 23.3212, "approximate", "10th century", None,
          "An Orthodox church on a site used for worship since the Middle Ages. The present building was largely rebuilt after "
          "a bomb attack in 1925 that killed well over a hundred people.",
          "Site of the deadliest terrorist attack in Bulgarian history.",
          [wp("St Nedelya Church"), wp("St Nedelya Church assault")],
          evidence=INT, confidence="medium",
          phases=[phase("Medieval church", "in_use", "10th century", "19th century", "Earlier churches on the site.", INT),
                  phase("1925 bombing", "damage", "1925", "1925", "Badly damaged in the attack."),
                  phase("Rebuilt", "rebuilding", "1927", "1933", "Reconstructed in its present form.", INT)],
          wiki=wpref("St Nedelya Church")),

    place("sofia-st-petka", "Church of St Petka of the Saddlers", SF, "religious_monument", 42.6976, 23.3223, "approximate", "16th century", None,
          "A small, partly sunken church in the middle of the Serdika underpass, dated by most accounts to the Ottoman period. It "
          "stands on the remains of a Roman building.",
          "Illustrates how Christian churches were built modestly and low under Ottoman rule.",
          [wp("Church of St Petka of the Saddlers")],
          evidence=INT, confidence="medium",
          phases=[phase("Church built", "construction", "16th century", "16th century", "Construction date is debated.", INT)],
          wiki=wpref("Church of St Petka of the Saddlers"), tags=["ottoman"]),

    place("sofia-synagogue", "Sofia Synagogue", SF, "religious_monument", 42.6995, 23.3205, "approximate", "1909", None,
          "A Moorish Revival synagogue designed by Friedrich Grünanger and opened in 1909.",
          "One of the largest Sephardic synagogues in Europe; a monument to Sofia's Jewish community.",
          [wp("Sofia Synagogue")],
          secondary=["historical_building"],
          phases=[phase("Opened", "construction", "1909", "1909", "Inaugurated in 1909.")],
          people=[person("Friedrich Grünanger", "Architect")],
          wiki=wpref("Sofia Synagogue")),

    place("sofia-national-theatre", "Ivan Vazov National Theatre", SF, "historical_building", 42.6940, 23.3263, "approximate", "1906", None,
          "A Neoclassical theatre designed by the Viennese architects Fellner & Helmer, opened in 1907.",
          "Bulgaria's national theatre, a symbol of the young state's cultural ambitions.",
          [wp("Ivan Vazov National Theatre")],
          phases=[phase("Built and opened", "construction", "1906", "1907", "Opened in January 1907."),
                  phase("Fire and reconstruction", "rebuilding", "1923", "1929", "Damaged by fire and rebuilt.", INT)],
          people=[person("Ferdinand Fellner and Hermann Helmer", "Architects")],
          wiki=wpref("Ivan Vazov National Theatre")),

    place("sofia-russian-church", "Russian Church (St Nicholas)", SF, "religious_monument", 42.6953, 23.3283, "approximate", "1907", None,
          "A Russian Orthodox church in the Moscow style, built from 1907 to 1914 for the Russian embassy community.",
          "A distinctive landmark with gilded domes on Tsar Osvoboditel Boulevard.",
          [wp("Russian Church, Sofia")],
          secondary=["historical_building"],
          phases=[phase("Built", "construction", "1907", "1914", "Constructed as the church of the Russian embassy.")],
          wiki=wpref("Russian Church, Sofia")),
]

sofia_events = [
    event("ev-sofia-29bce", "Romans conquer Serdica", SF, "29 BCE",
          "Roman forces under Marcus Licinius Crassus take the region of the Serdi.", "military",
          [wp("Serdica")], place_id="sofia-serdica", confidence="medium"),
    event("ev-sofia-311", "Edict of Serdica", SF, "311",
          "Emperor Galerius issues an edict at Serdica ending the persecution of Christians in the eastern empire.", "religious",
          [wp("Edict of Serdica")], place_id="sofia-serdica"),
    event("ev-sofia-343", "Council of Serdica", SF, "343",
          "Bishops meet at Serdica in an attempt to resolve the Arian controversy.", "religious",
          [wp("Council of Serdica")], place_id="sofia-serdica"),
    event("ev-sofia-447", "Huns sack Serdica", SF, "447", "Attila's Huns destroy the city.", "military",
          [wp("Serdica"), wp("History of Sofia")], place_id="sofia-serdica"),
    event("ev-sofia-809", "Khan Krum captures Serdica", SF, "809",
          "The First Bulgarian Empire takes the city from Byzantium.", "military", [wp("Krum")], place_id="sofia-serdica"),
    event("ev-sofia-1382", "Ottoman conquest of Sofia", SF, "1382",
          "Ottoman forces take the city; sources give 1382 or 1385.", "military",
          [wp("History of Sofia")], coord=(42.6977, 23.3219), evidence=INT, confidence="medium"),
    event("ev-sofia-1879", "Sofia becomes the capital of Bulgaria", SF, "1879",
          "The Constituent Assembly chooses Sofia as the capital of the new Bulgarian state.", "political",
          [wp("Sofia"), wp("History of Sofia")], coord=(42.6977, 23.3219)),
    event("ev-sofia-1925", "St Nedelya Church assault", SF, "1925",
          "A bomb attack during a funeral service destroys the church's roof and kills well over a hundred people.", "political",
          [wp("St Nedelya Church assault")], place_id="sofia-st-nedelya"),
]

# ---------------------------------------------------------------------------------------------
# ROME
# ---------------------------------------------------------------------------------------------
RM = "rome"
rome_city = {
    "id": RM, "name": "Rome", "country": "Italy",
    "coordinate": {"latitude": 41.8933, "longitude": 12.4829}, "viewSpanMeters": 4500,
    "summary": "From Iron Age villages on the Palatine, Rome grew into the capital of an empire that spanned the Mediterranean. "
               "After antiquity it became the seat of the papacy and, from 1871, the capital of Italy. Its historic centre is a "
               "UNESCO World Heritage Site.",
    "historicalNames": [name_span("Roma", "c. 753 BCE", None)],
    "politicalControl": [
        control("Roman Kingdom (traditional)", "c. 753 BCE", "509 BCE", INT, None, "Dates follow Roman tradition; early Roman history is partly legendary."),
        control("Roman Republic", "509 BCE", "27 BCE", INT, "roman-republic", "509 BCE is the traditional date."),
        control("Roman Empire", "27 BCE", "476", DOC, "roman-empire"),
        control("Kingdom of Odoacer and Ostrogothic Kingdom", "476", "553", DOC, None),
        control("Byzantine Empire", "553", "756", INT, "byzantine-empire"),
        control("Papal States", "756", "1870", DOC, "papal-states", "Interrupted by the Roman Republics of 1798–99 and 1849 and by French rule 1809–14."),
        control("Kingdom of Italy", "1870", "1946", DOC, None, "Capital from 1871."),
        control("Italian Republic", "1946", None, DOC, None),
    ],
    "sources": [wp("Rome"), wp("History of Rome"), unesco(91, "Historic Centre of Rome")],
}

rome_places = [
    place("rome-palatine", "Palatine Hill", RM, "archaeological_site", 41.8894, 12.4875, "area", "c. 900 BCE", None,
          "The hill where archaeologists have found Iron Age hut foundations and where emperors later built their palaces; the "
          "English word 'palace' derives from its name.",
          "Roman tradition placed the city's founding here.",
          [wp("Palatine Hill"), unesco(91, "Historic Centre of Rome")],
          confidence="medium", secondary=["roman_empire", "ancient_civilization"], alt=["Palatino", "Palatium"],
          phases=[phase("Iron Age settlement", "in_use", "c. 900 BCE", "c. 600 BCE", "Hut foundations from early Rome.", INT),
                  phase("Imperial palaces", "in_use", "1st century", "5th century", "Palaces of the emperors, including the Domus Flavia.", DOC),
                  phase("Ruins and excavation", "excavation", "19th century", None, "Systematic excavations.", INT)],
          wiki=wpref("Palatine Hill"), tags=["founding"]),

    place("rome-forum", "Roman Forum", RM, "archaeological_site", 41.8925, 12.4853, "area", "7th century BCE", None,
          "A valley between the Palatine and Capitoline hills that became the centre of Roman public life: temples, law courts, "
          "the Senate house and triumphal arches.",
          "For centuries the political, religious and commercial heart of Rome.",
          [wp("Roman Forum"), unesco(91, "Historic Centre of Rome")],
          confidence="medium", secondary=["roman_empire"], alt=["Forum Romanum", "Foro Romano"],
          phases=[phase("Marsh drained, first public space", "construction", "7th century BCE", "6th century BCE", "The area was drained and paved.", INT),
                  phase("Civic centre of Rome", "in_use", "6th century BCE", "5th century", "Political and religious centre."),
                  phase("Buried and used as pasture", "ruin", "9th century", "19th century", "Known as the Campo Vaccino ('cow field').", INT),
                  phase("Excavation", "excavation", "19th century", None, "Large-scale excavations.", INT)],
          wiki=wpref("Roman Forum")),

    place("rome-temple-jupiter", "Temple of Jupiter Optimus Maximus", RM, "religious_monument", 41.8928, 12.4818, "approximate", "509 BCE", "5th century",
          "The chief temple of ancient Rome on the Capitoline Hill, traditionally dedicated in 509 BCE. It burned and was rebuilt "
          "several times. Parts of its foundations can be seen in the Capitoline Museums.",
          "The religious centre of the Roman state; triumphal processions ended here.",
          [wp("Temple of Jupiter Optimus Maximus")],
          evidence=INT, confidence="medium", secondary=["roman_empire", "lost_city"], lost=True,
          phases=[phase("Traditional dedication", "founding", "509 BCE", "509 BCE", "Date from Roman tradition.", INT),
                  phase("Burned and rebuilt", "rebuilding", "83 BCE", "1st century", "Destroyed by fire in 83 BCE and again in the 1st century CE; rebuilt each time.", DOC)],
          wiki=wpref("Temple of Jupiter Optimus Maximus"), tags=["tradition"]),

    place("rome-circus-maximus", "Circus Maximus", RM, "roman_empire", 41.8861, 12.4851, "area", "6th century BCE", None,
          "The largest chariot-racing stadium of ancient Rome, in the valley between the Palatine and Aventine hills. Tradition "
          "dates its origins to the kings; it was repeatedly rebuilt and the last recorded races were held in 549.",
          "The Great Fire of 64 CE started in shops around the circus.",
          [wp("Circus Maximus")],
          evidence=INT, confidence="medium", secondary=["archaeological_site"],
          phases=[phase("Early racing ground", "founding", "6th century BCE", "1st century BCE", "Origins attributed by tradition to the kings.", INT),
                  phase("Monumental stadium", "in_use", "1st century BCE", "549", "Rebuilt in stone; races until 549."),
                  phase("Public park", "in_use", "20th century", None, "Today an open grassy space.", INT)],
          wiki=wpref("Circus Maximus")),

    place("rome-pantheon", "Pantheon", RM, "religious_monument", 41.8986, 12.4769, "approximate", "c. 27 BCE", None,
          "A temple first built by Marcus Agrippa and rebuilt under Emperor Hadrian around 113–125 CE. Its unreinforced concrete "
          "dome is still the largest of its kind in the world. In 609 it was consecrated as a church.",
          "The best-preserved major building of ancient Rome, in continuous use for almost two thousand years.",
          [wp("Pantheon, Rome"), unesco(91, "Historic Centre of Rome")],
          secondary=["roman_empire", "historical_building"],
          architecture="Portico of granite columns in front of a domed rotunda with a 9 m oculus.",
          phases=[phase("Agrippa's temple", "construction", "c. 27 BCE", "c. 25 BCE", "Original building; its inscription survives on the later portico."),
                  phase("Hadrian's rebuilding", "rebuilding", "c. 113", "c. 125", "The present building."),
                  phase("Church of Santa Maria ad Martyres", "conversion", "609", None, "Consecrated by Pope Boniface IV.")],
          people=[person("Marcus Agrippa", "Builder of the first temple"), person("Hadrian", "Emperor under whom it was rebuilt"),
                  person("Raphael", "Painter, buried here in 1520")],
          wiki=wpref("Pantheon, Rome")),

    place("rome-mausoleum-augustus", "Mausoleum of Augustus", RM, "roman_empire", 41.9060, 12.4763, "approximate", "28 BCE", None,
          "A large circular tomb begun by Augustus in 28 BCE for himself and his family. After centuries of reuse it was restored "
          "and reopened to visitors in 2021.",
          "Burial place of the first Roman emperor.",
          [wp("Mausoleum of Augustus")],
          secondary=["archaeological_site"],
          phases=[phase("Built", "construction", "28 BCE", "28 BCE", "Construction begun."),
                  phase("Restored and reopened", "restoration", "2021", None, "Reopened after restoration.")],
          wiki=wpref("Mausoleum of Augustus")),

    place("rome-ara-pacis", "Ara Pacis", RM, "roman_empire", 41.9063, 12.4754, "approximate", "13 BCE", None,
          "An altar to Peace commissioned by the Senate in 13 BCE and dedicated in 9 BCE to honour Augustus. Its fragments were "
          "recovered over centuries and reassembled in 1938 at a new site next to the Mausoleum of Augustus.",
          "The marker shows where the altar stands today, not its original position on the Campus Martius.",
          [wp("Ara Pacis")],
          secondary=["religious_monument"], alt=["Ara Pacis Augustae"],
          phases=[phase("Commissioned and dedicated", "construction", "13 BCE", "9 BCE", "Built to celebrate Augustus' return."),
                  phase("Buried", "ruin", "6th century", "1938", "Buried under later buildings.", INT),
                  phase("Reassembled at new site", "restoration", "1938", None, "Relocated and reassembled; new museum building 2006.")],
          wiki=wpref("Ara Pacis")),

    place("rome-colosseum", "Colosseum", RM, "roman_empire", 41.8902, 12.4922, "approximate", "c. 72", None,
          "The Flavian Amphitheatre, begun under Vespasian around 72 CE and inaugurated by Titus in 80 CE with 100 days of games. "
          "It held tens of thousands of spectators for gladiatorial combats and animal hunts.",
          "The largest amphitheatre ever built and a symbol of imperial Rome. An earthquake in 1349 brought down much of its "
          "southern outer wall, and the stone was reused for later buildings.",
          [wp("Colosseum"), unesco(91, "Historic Centre of Rome")],
          secondary=["historical_building"], alt=["Flavian Amphitheatre", "Colosseo", "Amphitheatrum Flavium"],
          architecture="Elliptical travertine, tuff and brick-faced concrete amphitheatre with four storeys of arcades.",
          phases=[phase("Construction", "construction", "c. 72", "80", "Begun under Vespasian, completed under Titus."),
                  phase("Games and spectacles", "in_use", "80", "6th century", "Gladiatorial games, later animal hunts.", DOC),
                  phase("Reuse and quarrying", "ruin", "6th century", "18th century", "Used for housing and workshops; stone removed.", INT),
                  phase("Earthquake damage", "damage", "1349", "1349", "Collapse of much of the southern outer wall."),
                  phase("Conservation", "restoration", "19th century", None, "Ongoing restoration.", INT)],
          people=[person("Vespasian", "Emperor who began it"), person("Titus", "Emperor who inaugurated it")],
          wiki=wpref("Colosseum")),

    place("rome-trajans-column", "Trajan's Column", RM, "roman_empire", 41.8958, 12.4843, "approximate", "113", None,
          "A 30-metre marble column completed in 113 CE whose spiral frieze shows Trajan's wars in Dacia. The statue of Trajan on "
          "top was replaced by one of St Peter in 1587.",
          "A detailed visual record of the Roman army, and a model for later victory columns.",
          [wp("Trajan's Column")],
          secondary=["historical_building"],
          phases=[phase("Completed", "construction", "113", "113", "Part of Trajan's Forum."),
                  phase("Statue of St Peter added", "conversion", "1587", None, "Placed on top under Pope Sixtus V.")],
          people=[person("Trajan", "Emperor"), person("Apollodorus of Damascus", "Architect of Trajan's Forum", INT)],
          wiki=wpref("Trajan's Column")),

    place("rome-castel-sant-angelo", "Castel Sant'Angelo", RM, "fortification", 41.9031, 12.4663, "approximate", "c. 134", None,
          "Built as the Mausoleum of Hadrian, it was later turned into a fortress and became a papal stronghold linked to the "
          "Vatican by a fortified corridor.",
          "Its history from imperial tomb to papal castle to museum mirrors the history of Rome itself.",
          [wp("Castel Sant'Angelo")],
          secondary=["roman_empire", "historical_building"], alt=["Mausoleum of Hadrian"],
          phases=[phase("Mausoleum of Hadrian", "construction", "c. 134", "139", "Imperial tomb.", DOC),
                  phase("Fortress", "conversion", "5th century", "19th century", "Fortified and used by the popes.", INT),
                  phase("Museum", "museum", "20th century", None, "National museum.", INT)],
          people=[person("Hadrian", "Emperor who built it as his tomb")],
          wiki=wpref("Castel Sant'Angelo")),

    place("rome-baths-caracalla", "Baths of Caracalla", RM, "roman_empire", 41.8790, 12.4925, "approximate", "212", "537",
          "Monumental public baths built between about 212 and 216 CE. They operated until 537, when the Goths besieging Rome cut "
          "the aqueducts.",
          "Among the largest and best-preserved Roman bath complexes.",
          [wp("Baths of Caracalla")],
          secondary=["archaeological_site", "infrastructure"], alt=["Terme di Caracalla"],
          phases=[phase("Construction", "construction", "212", "216", "Built under Caracalla."),
                  phase("Public baths", "in_use", "216", "537", "In use until the aqueducts were cut."),
                  phase("Ruin", "ruin", "537", None, "Abandoned; today an archaeological site and summer opera venue.", DOC)],
          wiki=wpref("Baths of Caracalla")),

    place("rome-aurelian-walls", "Aurelian Walls", RM, "fortification", 41.8735, 12.5014, "representative", "271", None,
          "City walls built from 271 to 275 under Emperor Aurelian, about 19 km long, later heightened under Honorius. Large "
          "stretches survive. The marker is placed at Porta San Sebastiano, not along the full circuit.",
          "Rome's defences for more than 1,500 years.",
          [wp("Aurelian Walls")],
          secondary=["roman_empire"],
          phases=[phase("Built", "construction", "271", "275", "Built under Aurelian."),
                  phase("Heightened", "rebuilding", "401", "403", "Strengthened under Honorius.", INT),
                  phase("Breached at Porta Pia", "damage", "1870", "1870", "Italian troops entered Rome through a breach.")],
          wiki=wpref("Aurelian Walls"), tags=["walls"]),

    place("rome-arch-constantine", "Arch of Constantine", RM, "roman_empire", 41.8898, 12.4906, "approximate", "315", None,
          "A triumphal arch dedicated in 315 CE to commemorate Constantine's victory at the Milvian Bridge in 312. It reuses "
          "sculpture from earlier monuments.",
          "The largest surviving Roman triumphal arch.",
          [wp("Arch of Constantine")],
          phases=[phase("Dedicated", "construction", "315", "315", "Dedicated by the Senate.")],
          people=[person("Constantine the Great", "Emperor honoured")],
          wiki=wpref("Arch of Constantine")),

    place("rome-old-st-peters", "Old St. Peter's Basilica", RM, "lost_city", 41.9022, 12.4539, "approximate", "c. 320", "1506",
          "The great basilica built under Constantine over the traditional site of the tomb of St Peter. It was demolished in "
          "stages from 1506 to make way for the present St Peter's Basilica.",
          "For over a thousand years one of the most important churches in Christendom; Charlemagne was crowned emperor here in 800.",
          [wp("Old St. Peter's Basilica")],
          secondary=["religious_monument"], lost=True,
          phases=[phase("Built under Constantine", "construction", "c. 320", "c. 360", "A five-aisled basilica.", INT),
                  phase("In use", "in_use", "c. 360", "1506", "Major pilgrimage church."),
                  phase("Demolition", "demolition", "1506", "1506", "Demolition and replacement began.")],
          people=[person("Constantine the Great", "Founder"), person("Charlemagne", "Crowned here in 800")],
          wiki=wpref("Old St. Peter's Basilica"), tags=["lost building"]),

    place("rome-theatre-marcellus", "Theatre of Marcellus", RM, "roman_empire", 41.8918, 12.4797, "approximate", "13 BCE", None,
          "An open-air theatre begun by Julius Caesar and completed by Augustus, named after Augustus' nephew Marcellus. In the "
          "Middle Ages it became a fortress, and apartments were later built into its upper levels.",
          "Its layered fabric shows ancient, medieval and Renaissance Rome in a single building.",
          [wp("Theatre of Marcellus")],
          secondary=["historical_building"],
          phases=[phase("Completed", "construction", "13 BCE", "13 BCE", "Inaugurated under Augustus.", INT),
                  phase("Medieval fortress and residence", "conversion", "12th century", None, "Converted to a fortified residence.", INT)],
          wiki=wpref("Theatre of Marcellus")),
]

rome_events = [
    event("ev-rome-753bce", "Traditional founding of Rome", RM, "753 BCE",
          "Roman tradition dates the founding of the city by Romulus to 753 BCE. This is a legend; archaeology shows settlement "
          "on the Palatine earlier than this.", "founding", [wp("Founding of Rome")], place_id="rome-palatine",
          evidence=INT, confidence="low"),
    event("ev-rome-44bce", "Assassination of Julius Caesar", RM, "44 BCE",
          "Caesar is killed on the Ides of March in the Curia of Pompey, whose remains lie in today's Largo di Torre Argentina.",
          "political", [wp("Assassination of Julius Caesar")], coord=(41.8955, 12.4768), precision="approximate"),
    event("ev-rome-64", "Great Fire of Rome", RM, "64",
          "A fire breaks out near the Circus Maximus and burns for days, destroying much of the city.", "disaster",
          [wp("Great Fire of Rome")], place_id="rome-circus-maximus"),
    event("ev-rome-80", "Inaugural games of the Colosseum", RM, "80",
          "Emperor Titus opens the amphitheatre with 100 days of games.", "cultural", [wp("Colosseum")], place_id="rome-colosseum"),
    event("ev-rome-410", "Sack of Rome by the Visigoths", RM, "410",
          "Alaric's Visigoths sack Rome, the first time in about 800 years that the city has fallen to a foreign enemy.", "military",
          [wp("Sack of Rome (410)")], coord=(41.8933, 12.4829)),
    event("ev-rome-609", "Pantheon consecrated as a church", RM, "609",
          "Pope Boniface IV dedicates the Pantheon to St Mary and the Martyrs.", "religious", [wp("Pantheon, Rome")], place_id="rome-pantheon"),
    event("ev-rome-800", "Coronation of Charlemagne", RM, "800",
          "On Christmas Day 800 Pope Leo III crowns Charlemagne emperor in St Peter's Basilica.", "political",
          [wp("Charlemagne")], place_id="rome-old-st-peters"),
    event("ev-rome-1870", "Capture of Rome", RM, "1870",
          "Italian troops breach the Aurelian Walls near Porta Pia on 20 September 1870, ending the Papal States.", "military",
          [wp("Capture of Rome")], coord=(41.9093, 12.5016), precision="approximate"),
]

# ---------------------------------------------------------------------------------------------
# ISTANBUL
# ---------------------------------------------------------------------------------------------
IS = "istanbul"
istanbul_city = {
    "id": IS, "name": "Istanbul", "country": "Türkiye",
    "coordinate": {"latitude": 41.0082, "longitude": 28.9784}, "viewSpanMeters": 5000,
    "summary": "Founded as the Greek colony of Byzantion on the Bosphorus, the city was refounded by Constantine as Constantinople "
               "in 330 and was capital of the Eastern Roman (Byzantine) Empire for over a thousand years. After 1453 it was the "
               "Ottoman capital until 1922. Its historic areas are a UNESCO World Heritage Site.",
    "historicalNames": [name_span("Byzantion", "c. 657 BCE", "330"), name_span("Constantinople", "330", "1453"),
                        name_span("Kostantiniyye / Istanbul", "1453", "1930"), name_span("Istanbul", "1930", None)],
    "politicalControl": [
        control("Greek city-state of Byzantion", "c. 657 BCE", "2nd century BCE", INT, None, "Founding date is traditional."),
        control("Roman Empire", "2nd century BCE", "395", INT, "roman-empire", "Incorporation into the Roman world was gradual."),
        control("Eastern Roman (Byzantine) Empire", "395", "1204", DOC, "byzantine-empire"),
        control("Latin Empire", "1204", "1261", DOC, "latin-empire"),
        control("Byzantine Empire (restored)", "1261", "1453", DOC, "byzantine-empire"),
        control("Ottoman Empire", "1453", "1922", DOC, "ottoman-empire"),
        control("Republic of Türkiye", "1923", None, DOC, None, "Ankara became the capital in 1923."),
    ],
    "sources": [wp("Istanbul"), wp("History of Istanbul"), unesco(356, "Historic Areas of Istanbul")],
}

istanbul_places = [
    place("istanbul-hagia-sophia", "Hagia Sophia", IS, "religious_monument", 41.0086, 28.9802, "approximate", "532", None,
          "The great church built for Justinian between 532 and 537 by Anthemius of Tralles and Isidore of Miletus. After 1453 "
          "it became a mosque, from 1935 a museum, and in 2020 again a mosque.",
          "For nearly a thousand years the largest cathedral in the world, and a model for Ottoman mosque architecture.",
          [wp("Hagia Sophia"), unesco(356, "Historic Areas of Istanbul")],
          secondary=["historical_building"], alt=["Ayasofya", "Aya Sofya", "Church of the Holy Wisdom"],
          architecture="Domed basilica with a central dome on pendentives; minarets added in the Ottoman period.",
          phases=[phase("Justinian's church built", "construction", "532", "537", "Built after the Nika riots destroyed the previous church."),
                  phase("Dome collapse and rebuilding", "rebuilding", "558", "562", "The first dome fell after earthquakes and was rebuilt higher."),
                  phase("Latin cathedral", "conversion", "1204", "1261", "Roman Catholic cathedral under the Latin Empire."),
                  phase("Mosque", "conversion", "1453", "1934", "Converted after the Ottoman conquest."),
                  phase("Museum", "museum", "1935", "2020", "Opened as a museum."),
                  phase("Mosque again", "conversion", "2020", None, "Reconverted to a mosque.")],
          people=[person("Justinian I", "Emperor who commissioned it"), person("Anthemius of Tralles", "Architect"),
                  person("Isidore of Miletus", "Architect"), person("Mehmed II", "Sultan who converted it to a mosque")],
          wiki=wpref("Hagia Sophia")),

    place("istanbul-hippodrome", "Hippodrome of Constantinople", IS, "historical_building", 41.0058, 28.9752, "area", "c. 203", None,
          "A chariot-racing arena begun under Septimius Severus and enlarged by Constantine. Its outline survives as Sultanahmet "
          "Square, where the Egyptian obelisk erected in 390 and the Serpent Column still stand.",
          "The social and political arena of Constantinople, scene of the Nika riots of 532.",
          [wp("Hippodrome of Constantinople")],
          secondary=["roman_empire", "archaeological_site"], alt=["At Meydanı", "Sultanahmet Square"],
          phases=[phase("Begun under Severus", "construction", "c. 203", "c. 203", "First construction.", INT),
                  phase("Enlarged by Constantine", "rebuilding", "c. 324", "330", "Part of Constantine's new capital.", INT),
                  phase("Racing and public life", "in_use", "330", "1204", "Centre of public life; the chariot factions met here."),
                  phase("Public square", "in_use", "1453", None, "Known in Ottoman times as At Meydanı.", INT)],
          wiki=wpref("Hippodrome of Constantinople")),

    place("istanbul-great-palace", "Great Palace of Constantinople", IS, "lost_city", 41.0050, 28.9775, "area", "330", "13th century",
          "The vast palace complex of the Byzantine emperors, stretching from the Hippodrome towards the sea. Emperors moved to "
          "the Blachernae palace in later centuries and the Great Palace fell into ruin.",
          "Seat of Byzantine imperial power for centuries; only fragments, including a famous floor mosaic, survive.",
          [wp("Great Palace of Constantinople")],
          evidence=INT, confidence="medium", secondary=["historical_building"], lost=True,
          phases=[phase("Imperial residence", "in_use", "330", "12th century", "Main residence of the emperors.", INT),
                  phase("Decline", "ruin", "13th century", None, "Abandoned and built over.", INT)],
          wiki=wpref("Great Palace of Constantinople"), tags=["lost building"]),

    place("istanbul-column-constantine", "Column of Constantine", IS, "roman_empire", 41.0086, 28.9714, "approximate", "330", None,
          "A porphyry column erected for the dedication of Constantinople in 330, at the centre of Constantine's forum. Fire "
          "damage gave it its Turkish name, Çemberlitaş.",
          "One of the few surviving monuments from Constantine's founding of the city.",
          [wp("Column of Constantine")],
          alt=["Çemberlitaş", "Burnt Column"],
          phases=[phase("Erected", "construction", "330", "330", "Raised for the city's dedication.")],
          people=[person("Constantine the Great", "Emperor")],
          wiki=wpref("Column of Constantine")),

    place("istanbul-hagia-irene", "Hagia Irene", IS, "religious_monument", 41.0095, 28.9811, "approximate", "4th century", None,
          "One of the first churches of Constantinople, rebuilt under Justinian after 532 and again after an earthquake in 740. "
          "It hosted the First Council of Constantinople in 381 and was never converted into a mosque.",
          "A rare Byzantine church that kept its original atrium.",
          [wp("Hagia Irene")],
          secondary=["historical_building"], alt=["Aya İrini"],
          phases=[phase("Early church", "construction", "4th century", "532", "One of the city's first churches.", INT),
                  phase("Rebuilt under Justinian", "rebuilding", "532", "548", "Rebuilt after the Nika riots.", INT),
                  phase("Ottoman arsenal", "conversion", "15th century", "19th century", "Used as an arsenal.", INT),
                  phase("Museum and concert hall", "museum", "20th century", None, "Used as a museum and concert venue.", INT)],
          wiki=wpref("Hagia Irene")),

    place("istanbul-theodosian-walls", "Theodosian Walls", IS, "fortification", 41.0155, 28.9238, "representative", "405", None,
          "The land walls built under Theodosius II between 405 and 413 and strengthened after an earthquake in 447. They defended "
          "the city for a thousand years until the Ottoman siege of 1453. The marker is a representative point along the walls.",
          "Among the most famous fortifications of the ancient and medieval world.",
          [wp("Walls of Constantinople"), unesco(356, "Historic Areas of Istanbul")],
          secondary=["roman_empire"], alt=["Walls of Constantinople", "Land Walls"],
          phases=[phase("Built", "construction", "405", "413", "Built under Theodosius II."),
                  phase("Rebuilt after earthquake", "rebuilding", "447", "447", "Repaired and strengthened."),
                  phase("Breached in 1453", "damage", "1453", "1453", "The Ottoman army broke through.")],
          people=[person("Theodosius II", "Emperor")],
          wiki=wpref("Walls of Constantinople"), tags=["walls"]),

    place("istanbul-valens-aqueduct", "Valens Aqueduct", IS, "infrastructure", 41.0154, 28.9553, "approximate", "368", None,
          "A Roman aqueduct completed in 368 under Emperor Valens, carrying water across the valley between two of the city's "
          "hills. It remained in use into the Ottoman period.",
          "A key part of the water-supply system of Constantinople.",
          [wp("Valens Aqueduct")],
          secondary=["roman_empire"], alt=["Bozdoğan Kemeri"],
          phases=[phase("Completed", "construction", "368", "368", "Completed under Valens."),
                  phase("In use through Ottoman times", "in_use", "368", "19th century", "Repaired by several rulers.", INT)],
          wiki=wpref("Valens Aqueduct")),

    place("istanbul-basilica-cistern", "Basilica Cistern", IS, "infrastructure", 41.0084, 28.9779, "approximate", "532", None,
          "A vast underground reservoir built under Justinian in the 6th century, its roof carried by 336 columns.",
          "The largest of hundreds of ancient cisterns beneath the city.",
          [wp("Basilica Cistern")],
          secondary=["historical_building"], alt=["Yerebatan Sarnıcı"],
          phases=[phase("Built", "construction", "532", "c. 542", "Built under Justinian.", INT),
                  phase("Restoration and museum", "museum", "20th century", None, "Opened to visitors.", INT)],
          wiki=wpref("Basilica Cistern")),

    place("istanbul-chora", "Chora Church", IS, "religious_monument", 41.0312, 28.9393, "approximate", "c. 1315", None,
          "A Byzantine church whose mosaics and frescoes, made for the statesman Theodore Metochites around 1315–1321, are among "
          "the finest of late Byzantine art. It became a mosque in the early 16th century, a museum in the 20th century, and "
          "again a mosque in 2020.",
          "A key monument of the Palaiologan Renaissance.",
          [wp("Chora Church")],
          secondary=["historical_building"], alt=["Kariye Mosque", "Kariye Camii"],
          phases=[phase("Mosaics and frescoes", "rebuilding", "c. 1315", "1321", "Decoration commissioned by Theodore Metochites."),
                  phase("Mosque", "conversion", "16th century", "1945", "Converted to a mosque.", INT),
                  phase("Museum", "museum", "1945", "2020", "Museum.", INT),
                  phase("Mosque again", "conversion", "2020", None, "Reconverted.")],
          people=[person("Theodore Metochites", "Patron of the decoration")],
          wiki=wpref("Chora Church")),

    place("istanbul-galata-tower", "Galata Tower", IS, "fortification", 41.0256, 28.9741, "approximate", "1348", None,
          "A stone tower built by the Genoese colony of Galata in 1348 as part of its fortifications.",
          "Marks the medieval Genoese trading colony across the Golden Horn from Constantinople.",
          [wp("Galata Tower")],
          secondary=["historical_building", "medieval_settlement"], alt=["Christea Turris", "Galata Kulesi"],
          phases=[phase("Built by the Genoese", "construction", "1348", "1348", "Part of the Galata walls.")],
          wiki=wpref("Galata Tower")),

    place("istanbul-grand-bazaar", "Grand Bazaar", IS, "historical_building", 41.0107, 28.9681, "area", "1455", None,
          "One of the largest and oldest covered markets in the world. Its core was built on the orders of Mehmed II soon after "
          "the Ottoman conquest.",
          "A centre of trade linking the Ottoman capital to markets across Europe and Asia.",
          [wp("Grand Bazaar, Istanbul")],
          secondary=["infrastructure"], alt=["Kapalıçarşı"],
          phases=[phase("Core built", "construction", "1455", "1461", "The first covered market hall.", INT),
                  phase("Expansion", "rebuilding", "16th century", None, "Grew into a covered district.", INT)],
          people=[person("Mehmed II", "Sultan")],
          wiki=wpref("Grand Bazaar, Istanbul")),

    place("istanbul-topkapi", "Topkapı Palace", IS, "historical_building", 41.0115, 28.9834, "area", "1459", None,
          "The main residence and administrative centre of the Ottoman sultans for about four centuries, built on the orders of "
          "Mehmed II from 1459. It became a museum in 1924.",
          "The centre of Ottoman government until the court moved to Dolmabahçe Palace in the 1850s.",
          [wp("Topkapı Palace"), unesco(356, "Historic Areas of Istanbul")],
          secondary=["fortification"], alt=["Topkapi Palace", "Topkapı Sarayı"],
          phases=[phase("Built", "construction", "1459", "c. 1465", "Construction ordered by Mehmed II.", INT),
                  phase("Imperial residence", "in_use", "c. 1465", "1856", "Residence of the sultans."),
                  phase("Museum", "museum", "1924", None, "Opened as a museum.")],
          people=[person("Mehmed II", "Sultan who built it")],
          wiki=wpref("Topkapı Palace")),

    place("istanbul-suleymaniye", "Süleymaniye Mosque", IS, "religious_monument", 41.0162, 28.9639, "approximate", "1550", None,
          "An imperial mosque complex built from 1550 to 1557 by the architect Mimar Sinan for Sultan Suleiman the Magnificent.",
          "A masterpiece of classical Ottoman architecture; Suleiman and Sinan are both buried in its grounds.",
          [wp("Süleymaniye Mosque"), unesco(356, "Historic Areas of Istanbul")],
          secondary=["historical_building"], alt=["Suleymaniye Mosque"],
          phases=[phase("Built", "construction", "1550", "1557", "Built by Mimar Sinan.")],
          people=[person("Mimar Sinan", "Architect"), person("Suleiman the Magnificent", "Sultan")],
          wiki=wpref("Süleymaniye Mosque")),

    place("istanbul-blue-mosque", "Sultan Ahmed Mosque (Blue Mosque)", IS, "religious_monument", 41.0054, 28.9768, "approximate", "1609", None,
          "An imperial mosque built from 1609 to 1616 for Sultan Ahmed I, facing Hagia Sophia across the former Hippodrome.",
          "Known as the Blue Mosque for the blue tiles of its interior.",
          [wp("Sultan Ahmed Mosque")],
          secondary=["historical_building"], alt=["Blue Mosque", "Sultanahmet Camii"],
          phases=[phase("Built", "construction", "1609", "1616", "Built by Sedefkâr Mehmed Ağa.", DOC)],
          people=[person("Ahmed I", "Sultan"), person("Sedefkâr Mehmed Ağa", "Architect")],
          wiki=wpref("Sultan Ahmed Mosque")),

    place("istanbul-dolmabahce", "Dolmabahçe Palace", IS, "historical_building", 41.0392, 29.0004, "approximate", "1843", None,
          "A European-style palace on the Bosphorus, built from 1843 to 1856, which replaced Topkapı as the sultans' main "
          "residence. Mustafa Kemal Atatürk died here in 1938.",
          "Symbol of the late Ottoman Empire's westernising reforms.",
          [wp("Dolmabahçe Palace")],
          alt=["Dolmabahce Palace"],
          phases=[phase("Built", "construction", "1843", "1856", "Construction under Sultan Abdulmejid I."),
                  phase("Main imperial residence", "in_use", "1856", "1922", "Residence of the sultans.", INT),
                  phase("Museum", "museum", "20th century", None, "Opened to the public.", INT)],
          people=[person("Abdulmejid I", "Sultan"), person("Mustafa Kemal Atatürk", "Died here in 1938")],
          wiki=wpref("Dolmabahçe Palace")),
]

istanbul_events = [
    event("ev-istanbul-657bce", "Traditional founding of Byzantion", IS, "c. 657 BCE",
          "Greek colonists from Megara found Byzantion on the Bosphorus; the date comes from later tradition.", "founding",
          [wp("Byzantium")], coord=(41.0115, 28.9834), evidence=INT, confidence="low"),
    event("ev-istanbul-330", "Dedication of Constantinople", IS, "330",
          "Constantine dedicates his new capital on 11 May 330.", "founding",
          [wp("Constantinople"), wp("Column of Constantine")], place_id="istanbul-column-constantine"),
    event("ev-istanbul-381", "First Council of Constantinople", IS, "381",
          "The second ecumenical council meets, traditionally in Hagia Irene.", "religious",
          [wp("First Council of Constantinople"), wp("Hagia Irene")], place_id="istanbul-hagia-irene", evidence=INT, confidence="medium"),
    event("ev-istanbul-532", "Nika riots", IS, "532",
          "Rioting that began in the Hippodrome nearly overthrows Justinian and burns much of the city, including the earlier Hagia Sophia.",
          "political", [wp("Nika riots")], place_id="istanbul-hippodrome"),
    event("ev-istanbul-537", "Hagia Sophia dedicated", IS, "537", "Justinian dedicates the new church on 27 December 537.",
          "religious", [wp("Hagia Sophia")], place_id="istanbul-hagia-sophia"),
    event("ev-istanbul-1204", "Sack of Constantinople", IS, "1204",
          "Armies of the Fourth Crusade capture and sack the city, founding the Latin Empire.", "military",
          [wp("Sack of Constantinople")], coord=(41.0082, 28.9784)),
    event("ev-istanbul-1453", "Fall of Constantinople", IS, "1453",
          "On 29 May 1453 the Ottoman army of Mehmed II takes the city, ending the Byzantine Empire.", "military",
          [wp("Fall of Constantinople")], place_id="istanbul-theodosian-walls"),
    event("ev-istanbul-1935", "Hagia Sophia opens as a museum", IS, "1935",
          "The Turkish Republic turns Hagia Sophia into a museum.", "cultural", [wp("Hagia Sophia")], place_id="istanbul-hagia-sophia"),
]

# ---------------------------------------------------------------------------------------------
# GLOBAL: periods, civilisations, collections
# ---------------------------------------------------------------------------------------------
def period(id, name, start, end, region, summary):
    return {"id": id, "name": name, "range": rng(start, end), "region": region, "summary": summary}


periods = [
    period("bronze-age", "Bronze Age", "c. 3300 BCE", "c. 1200 BCE", "Europe & Near East",
           "Bronze tools and weapons spread; the first cities, states and writing systems appear in the Near East."),
    period("iron-age", "Iron Age", "c. 1200 BCE", "c. 500 BCE", "Europe & Near East",
           "Iron working spreads after the collapse of Late Bronze Age states. In central Europe the conventional end date is later."),
    period("classical-antiquity", "Classical Antiquity", "c. 800 BCE", "c. 500", "Mediterranean",
           "The age of Greek city-states, the Hellenistic kingdoms and Rome."),
    period("late-antiquity", "Late Antiquity", "c. 250", "c. 750", "Mediterranean & Europe",
           "The transformation of the Roman world, the rise of Christianity and Islam."),
    period("early-middle-ages", "Early Middle Ages", "c. 500", "c. 1000", "Europe", "Post-Roman kingdoms and the Carolingian empire."),
    period("high-middle-ages", "High Middle Ages", "c. 1000", "c. 1300", "Europe", "Population growth, new towns, cathedrals and crusades."),
    period("late-middle-ages", "Late Middle Ages", "c. 1300", "c. 1500", "Europe", "Plague, war and the beginnings of the Renaissance."),
    period("early-modern", "Early Modern Period", "c. 1500", "c. 1800", "Europe", "Reformation, global exploration, and the rise of states."),
    period("long-19th-century", "Long 19th Century", "1789", "1914", "Europe", "Revolutions, industrialisation, nationalism and empire."),
    period("contemporary", "Contemporary Era", "1914", None, "Global", "World wars, decolonisation and globalisation."),
]


def civ(id, name, start, end, regions, summary, extent, sources, capital=None, coord=None, evidence=DOC):
    return {"id": id, "name": name, "range": rng(start, end), "regions": regions, "summary": summary,
            "geographicalExtent": extent, "capitalName": capital,
            "capital": {"latitude": coord[0], "longitude": coord[1]} if coord else None,
            "evidence": evidence, "sources": sources}


civilizations = [
    civ("egypt-old-kingdom", "Old Kingdom of Egypt", "c. 2686 BCE", "c. 2181 BCE", ["africa"],
        "The age of the pyramid builders.", "The Nile valley and delta.", [wp("Old Kingdom of Egypt")], "Memphis", (29.8447, 31.2503), INT),
    civ("indus-valley", "Indus Valley Civilisation (mature phase)", "c. 2600 BCE", "c. 1900 BCE", ["south_asia"],
        "Planned cities with drainage and standard weights; its script is undeciphered.",
        "Indus river system in present-day Pakistan and north-west India.", [wp("Indus Valley Civilisation")], "Mohenjo-daro (one of several major cities)", (27.3292, 68.1389), INT),
    civ("akkadian-empire", "Akkadian Empire", "c. 2334 BCE", "c. 2154 BCE", ["west_asia"],
        "Often described as the first empire, founded by Sargon of Akkad.", "Mesopotamia. The location of its capital, Akkad, has not been identified.",
        [wp("Akkadian Empire")], "Akkad (location unknown)", None, INT),
    civ("shang", "Shang dynasty", "c. 1600 BCE", "c. 1046 BCE", ["east_asia"],
        "The earliest Chinese dynasty attested by contemporary writing (oracle bones).", "Yellow River valley.",
        [wp("Shang dynasty")], "Yin (Anyang), late capital", (36.1236, 114.3189), INT),
    civ("mycenaean", "Mycenaean Greece", "c. 1600 BCE", "c. 1100 BCE", ["europe"],
        "Bronze Age Greek palace states.", "Mainland Greece and the Aegean.", [wp("Mycenaean Greece")], "Mycenae (one of several centres)", (37.7308, 22.7564), INT),
    civ("achaemenid", "Achaemenid Empire", "550 BCE", "330 BCE", ["west_asia", "central_asia", "africa"],
        "The first Persian empire, founded by Cyrus the Great.", "From the Aegean and Egypt to the Indus.", [wp("Achaemenid Empire")], None, None),
    civ("maurya", "Maurya Empire", "c. 322 BCE", "c. 185 BCE", ["south_asia"],
        "Unified much of the Indian subcontinent; Ashoka's edicts promoted Buddhist ethics.", "Most of the Indian subcontinent.",
        [wp("Maurya Empire")], "Pataliputra (Patna)", (25.5941, 85.1376), INT),
    civ("roman-republic", "Roman Republic", "509 BCE", "27 BCE", ["europe"], "Rome governed by elected magistrates and the Senate.",
        "From the city of Rome to the whole Mediterranean.", [wp("Roman Republic")], "Rome", (41.8933, 12.4829), INT),
    civ("han", "Han dynasty", "202 BCE", "220", ["east_asia"], "A formative Chinese imperial dynasty; the Silk Road routes developed.",
        "China and adjacent regions.", [wp("Han dynasty")], "Chang'an (Western Han)", (34.2658, 108.9541)),
    civ("roman-empire", "Roman Empire", "27 BCE", "476", ["europe", "west_asia", "africa"],
        "Rule by emperors from Augustus; the western half ended in 476, the eastern continued as the Byzantine Empire.",
        "The Mediterranean basin and much of western Europe.", [wp("Roman Empire")], "Rome", (41.8933, 12.4829)),
    civ("aksum", "Kingdom of Aksum", "c. 100", "c. 940", ["africa"], "A trading power of the Red Sea that adopted Christianity in the 4th century.",
        "Present-day Eritrea and northern Ethiopia.", [wp("Kingdom of Aksum")], "Aksum", (14.1211, 38.7234), INT),
    civ("sasanian", "Sasanian Empire", "224", "651", ["west_asia", "central_asia"], "The last pre-Islamic Persian empire.",
        "Iran, Mesopotamia and neighbouring regions.", [wp("Sasanian Empire")], "Ctesiphon", (33.0936, 44.5808)),
    civ("gupta", "Gupta Empire", "c. 320", "c. 550", ["south_asia"], "A classical age of Indian science, art and literature.",
        "Northern India.", [wp("Gupta Empire")], None, None, INT),
    civ("byzantine-empire", "Byzantine Empire", "330", "1453", ["europe", "west_asia"],
        "The eastern Roman Empire, ruled from Constantinople. Historians date its start variously (330, 395 or later).",
        "The eastern Mediterranean, at its height also Italy and North Africa.", [wp("Byzantine Empire")], "Constantinople", (41.0082, 28.9784), INT),
    civ("frankish-realm", "Frankish realm", "481", "843", ["europe"], "The kingdom of the Franks under the Merovingians and Carolingians.",
        "Gaul, western Germany and, under Charlemagne, much of western Europe.", [wp("Francia")], None, None, INT),
    civ("tang", "Tang dynasty", "618", "907", ["east_asia"], "A cosmopolitan Chinese dynasty at the eastern end of the Silk Road.",
        "China and parts of Central Asia.", [wp("Tang dynasty")], "Chang'an", (34.2658, 108.9541)),
    civ("first-bulgarian-empire", "First Bulgarian Empire", "681", "1018", ["europe"], "A major Balkan power that adopted Christianity in 864.",
        "The eastern and central Balkans.", [wp("First Bulgarian Empire")], "Pliska, later Preslav", None),
    civ("abbasid", "Abbasid Caliphate", "750", "1258", ["west_asia", "africa"], "An Islamic caliphate centred on Baghdad, a hub of scholarship.",
        "From North Africa to Central Asia at its height.", [wp("Abbasid Caliphate")], "Baghdad", (33.3152, 44.3661)),
    civ("papal-states", "Papal States", "756", "1870", ["europe"], "Territories in Italy under the direct rule of the pope.",
        "Central Italy.", [wp("Papal States")], "Rome", (41.9022, 12.4539)),
    civ("holy-roman-empire", "Holy Roman Empire", "800", "1806", ["europe"],
        "A complex of territories in central Europe under an elected emperor. Its start is dated to 800 or 962.",
        "Central Europe, including present-day Germany, Austria, Switzerland and northern Italy.", [wp("Holy Roman Empire")], None, None, INT),
    civ("khmer", "Khmer Empire", "802", "1431", ["southeast_asia"], "Builders of Angkor.", "Mainland Southeast Asia.",
        [wp("Khmer Empire")], "Angkor", (13.4125, 103.8670)),
    civ("song", "Song dynasty", "960", "1279", ["east_asia"], "An era of printing, paper money and urban growth in China.", "China.",
        [wp("Song dynasty")], "Kaifeng (Northern Song)", (34.7972, 114.3076)),
    civ("great-zimbabwe", "Kingdom of Zimbabwe", "c. 1100", "c. 1450", ["africa"], "A southern African trading state known for its stone city.",
        "Present-day Zimbabwe.", [wp("Great Zimbabwe")], "Great Zimbabwe", (-20.2675, 30.9338), INT),
    civ("second-bulgarian-empire", "Second Bulgarian Empire", "1185", "1396", ["europe"], "A restored Bulgarian state centred on Tarnovo.",
        "The Balkans.", [wp("Second Bulgarian Empire")], "Tarnovo", (43.0757, 25.6172)),
    civ("mongol-empire", "Mongol Empire", "1206", "1368", ["central_asia", "east_asia", "west_asia", "europe"],
        "The largest contiguous land empire, founded by Genghis Khan.", "From Korea to eastern Europe at its height.",
        [wp("Mongol Empire")], "Karakorum (from 1235)", (47.1975, 102.8238), INT),
    civ("latin-empire", "Latin Empire", "1204", "1261", ["europe"], "The crusader state established after the sack of Constantinople.",
        "Constantinople and parts of Greece.", [wp("Latin Empire")], "Constantinople", (41.0082, 28.9784)),
    civ("mali-empire", "Mali Empire", "c. 1235", "c. 1600", ["africa"], "A West African empire enriched by the gold trade; ruled by Mansa Musa.",
        "The Sahel of West Africa.", [wp("Mali Empire")], "Capital location debated", None, INT),
    civ("ottoman-empire", "Ottoman Empire", "c. 1299", "1922", ["west_asia", "europe", "africa"], "A Turkish dynasty's empire that took Constantinople in 1453.",
        "Anatolia, the Balkans, the Middle East and North Africa at its height.", [wp("Ottoman Empire")], "Constantinople (from 1453)", (41.0082, 28.9784)),
    civ("old-swiss-confederacy", "Old Swiss Confederacy", "1291", "1798", ["europe"], "A loose alliance of Alpine and Swiss Plateau communities.",
        "Present-day Switzerland.", [wp("Old Swiss Confederacy")], None, None, INT),
    civ("ming", "Ming dynasty", "1368", "1644", ["east_asia"], "Builders of much of the present Great Wall and the Forbidden City.", "China.",
        [wp("Ming dynasty")], "Beijing (from 1421)", (39.9163, 116.3972)),
    civ("aztec", "Aztec Empire", "1428", "1521", ["americas"], "The Triple Alliance centred on Tenochtitlan.", "Central Mexico.",
        [wp("Aztec Empire")], "Tenochtitlan", (19.4326, -99.1332)),
    civ("inca", "Inca Empire", "1438", "1533", ["americas"], "The largest empire of the pre-Columbian Americas.", "The Andes of South America.",
        [wp("Inca Empire")], "Cusco", (-13.5320, -71.9675)),
    civ("mughal", "Mughal Empire", "1526", "1857", ["south_asia"], "A dynasty that ruled much of South Asia; builders of the Taj Mahal.",
        "Northern and central India.", [wp("Mughal Empire")], None, None),
    civ("qing", "Qing dynasty", "1644", "1912", ["east_asia"], "The last imperial dynasty of China.", "China, Mongolia, Tibet and Xinjiang.",
        [wp("Qing dynasty")], "Beijing", (39.9163, 116.3972)),
]


def item(kind, id, note=None):
    return {"kind": kind, "id": id, "note": note}


collections = [
    {"id": "col-constantinople", "title": "The history of Constantinople", "subtitle": "From Byzantion to Istanbul", "theme": "Great empires",
     "items": [item("event", "ev-istanbul-657bce"), item("place", "istanbul-hippodrome"), item("event", "ev-istanbul-330"),
               item("place", "istanbul-column-constantine"), item("place", "istanbul-great-palace"), item("place", "istanbul-valens-aqueduct"),
               item("place", "istanbul-theodosian-walls"), item("event", "ev-istanbul-532"), item("place", "istanbul-hagia-sophia"),
               item("place", "istanbul-basilica-cistern"), item("event", "ev-istanbul-1204"), item("place", "istanbul-chora"),
               item("place", "istanbul-galata-tower"), item("event", "ev-istanbul-1453"), item("place", "istanbul-topkapi"),
               item("place", "istanbul-suleymaniye"), item("place", "istanbul-dolmabahce")]},
    {"id": "col-rome-rise-fall", "title": "The rise and fall of the Roman Empire", "subtitle": "Rome and its provinces in the demo cities", "theme": "Roman world",
     "items": [item("event", "ev-rome-753bce", "Legendary beginning"), item("place", "rome-palatine"), item("place", "rome-forum"),
               item("event", "ev-rome-44bce"), item("place", "zurich-turicum", "A provincial customs post"), item("place", "rome-pantheon"),
               item("event", "ev-rome-64"), item("place", "rome-colosseum"), item("place", "rome-trajans-column"),
               item("place", "sofia-serdica", "A late Roman imperial city"), item("place", "rome-aurelian-walls"),
               item("event", "ev-istanbul-330", "A new capital in the east"), item("event", "ev-rome-410"), item("event", "ev-sofia-447"),
               item("place", "rome-baths-caracalla", "Abandoned in 537")]},
    {"id": "col-christianity", "title": "The history of Christianity in Europe", "subtitle": "Toleration, councils, schism and reformation", "theme": "Religion and cultural history",
     "items": [item("event", "ev-sofia-311"), item("place", "rome-old-st-peters"), item("place", "sofia-rotunda"),
               item("event", "ev-sofia-343"), item("event", "ev-istanbul-381"), item("place", "istanbul-hagia-sophia"),
               item("place", "sofia-st-sofia"), item("event", "ev-rome-609"), item("event", "ev-rome-800"),
               item("place", "zurich-fraumuenster"), item("place", "sofia-boyana"), item("place", "istanbul-chora"),
               item("event", "ev-zurich-1519"), item("place", "zurich-grossmuenster")]},
    {"id": "col-lost", "title": "Lost and hidden places", "subtitle": "Buildings and sites that have disappeared or lie underground", "theme": "Lost cities",
     "items": [item("place", "zurich-pile-dwellings"), item("place", "rome-temple-jupiter"), item("place", "rome-old-st-peters"),
               item("place", "istanbul-great-palace"), item("place", "sofia-amphitheatre"), item("place", "zurich-city-walls")]},
    {"id": "col-origins", "title": "The origins of modern European cities", "subtitle": "What lies beneath four city centres", "theme": "Architecture",
     "items": [item("place", "zurich-pile-dwellings"), item("place", "zurich-lindenhof"), item("place", "sofia-serdica"),
               item("place", "rome-palatine"), item("event", "ev-istanbul-657bce"), item("place", "zurich-bahnhofstrasse", "A moat becomes a boulevard")]},
    {"id": "col-walls", "title": "Walls and defences", "subtitle": "How four cities protected themselves", "theme": "Wars and revolutions",
     "items": [item("place", "rome-aurelian-walls"), item("place", "istanbul-theodosian-walls"), item("place", "rome-castel-sant-angelo"),
               item("place", "istanbul-galata-tower"), item("place", "zurich-city-walls"), item("place", "zurich-schanzengraben"),
               item("event", "ev-rome-1870")]},
]

FILES = {
    "zurich": dataset(cities=[zurich_city], places=zurich_places, events=zurich_events),
    "sofia": dataset(cities=[sofia_city], places=sofia_places, events=sofia_events),
    "rome": dataset(cities=[rome_city], places=rome_places, events=rome_events),
    "istanbul": dataset(cities=[istanbul_city], places=istanbul_places, events=istanbul_events),
    "global": dataset(periods=periods, civs=civilizations, collections=collections),
}

if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    for name, data in FILES.items():
        path = os.path.join(OUT, f"{name}.json")
        with open(path, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=1)
            f.write("\n")
        print(f"wrote {os.path.relpath(path)}: {len(data['places'])} places, {len(data['events'])} events")
    sys.exit(0)
