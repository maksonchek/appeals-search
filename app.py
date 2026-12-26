import csv
import hashlib
import json
import os
from pathlib import Path

import requests
import streamlit as st
from streamlit.components.v1 import declare_component

from agents import MODEL, load_csv, turn

ROOT = Path(__file__).parent
EXAMPLES = ROOT / "examples"
st.set_page_config(page_title="Обращения клиентов", layout="wide", initial_sidebar_state="collapsed")
st.html("""<style>
header[data-testid="stHeader"], [data-testid="stToolbar"], [data-testid="stDecoration"],
[data-testid="stStatusWidget"], [data-testid="stElementContainer"]:has(> .stHtml) {display:none!important}
.block-container {max-width:none!important; padding:0!important}
[data-testid="stVerticalBlock"] {gap:0!important}
[data-testid="stAppViewContainer"],body {background:#f6f8fa}
iframe {display:block}
</style>""")
dashboard = declare_component("appeals", path=str(ROOT / "view"))
state = st.session_state


def example(name):
    return json.loads((EXAMPLES / name).read_text(encoding="utf-8"))


def load_data(data, name):
    rows = load_csv(data)
    sample = (EXAMPLES / "appeals.csv").read_bytes()
    demo = rows == load_csv(sample)
    chart = example("map.json") if demo else None
    if chart and hashlib.sha256(sample.replace(b"\r\n", b"\n")).hexdigest() != chart["source"]:
        raise ValueError("Файл примера изменился. Пересчитайте карту командой python topics.py.")
    if demo:
        descriptions = example("topics.json")
        for topic in chart["topics"]:
            meta = descriptions[topic.pop("anchor")]
            topic["title"], topic["summary"], topic["quotes"] = meta
            topic["samples"] = list(topic["quotes"])
    state.update(rows=rows, name=name, demo=demo, chart=chart, memory={}, history=[])


def handle(event):
    action = event["action"]
    if action == "upload":
        load_data(event["csv"].encode("utf-8"), event["name"])
    elif action == "demo":
        load_data((EXAMPLES / "appeals.csv").read_bytes(), "MInDS-14")
    elif action == "map":
        from topics import build
        state.chart = build(state.rows)
    elif action == "clear":
        state.history, state.memory = [], {}
    elif action == "ask":
        key = os.getenv("OPENROUTER_API_KEY") or event.get("key", "").strip()
        if not key:
            raise ValueError("Укажите ключ OpenRouter.")
        state.history.append(turn(event["question"], state.rows, state.memory, key))


if "rows" not in state:
    handle({"action": "demo"})
    state.last, state.error = "", ""

event = dashboard(rows=state.rows, name=state.name, demo=state.demo, chart=state.chart,
                  example=example("session.json")["turns"] if state.demo else [],
                  history=state.history, model=MODEL, hasKey=bool(os.getenv("OPENROUTER_API_KEY")),
                  sample=(EXAMPLES / "appeals.csv").read_text(encoding="utf-8-sig"),
                  last=state.last, error=state.error, key="dashboard", default=None)
if event and event["id"] != state.last:
    state.last, state.error = event["id"], ""
    try:
        handle(event)
    except requests.HTTPError as error:
        state.error = f"Сервис вернул HTTP {error.response.status_code}. Проверьте доступ и лимиты."
    except ImportError:
        state.error = "Для расчёта карты установите зависимости из requirements.txt."
    except (requests.RequestException, OSError):
        state.error = "Не удалось подключиться к сервису. Проверьте соединение и повторите запрос."
    except (KeyError, TypeError, AttributeError, IndexError, json.JSONDecodeError):
        state.error = "Не удалось разобрать ответ модели. Попробуйте ещё раз."
    except (ValueError, csv.Error) as error:
        state.error = str(error)
    st.rerun()
