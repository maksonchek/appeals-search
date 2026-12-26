import csv
import json
import os
from html import escape
from pathlib import Path

import requests
import streamlit as st

from agents import MODEL, load_csv, turn


examples = Path(__file__).parent / "examples"
st.set_page_config(page_title="Поиск по обращениям", page_icon="💬", layout="centered")
st.html("""
<style>
.block-container {padding-top: 3.6rem; padding-bottom: 5rem}
.question {font-size: 1.24rem; font-weight: 650; line-height: 1.4; margin: 0 0 .4rem}
.source {border: 1px solid #87999050; border-radius: 12px; margin: .4rem 0; padding: .65rem .9rem}
.source summary {cursor: pointer; font-weight: 520}
.source span {background: #deeee9; color: #155747; font-size: .79rem; border-radius: 6px;
              padding: .18rem .42rem; margin-right: .55rem; font-weight: 600}
.source p {margin: .7rem 0 .15rem; line-height: 1.45}
</style>
""")


def clear():
    st.session_state.memory = {}
    st.session_state.history = []


def show(entry):
    st.html(f'<div class="question">{escape(entry["question"])}</div>')
    st.write(entry["answer"])
    packet = entry["search"]
    if "hits" not in packet:
        return
    cards = []
    for item in entry["matches"]:
        key, quote, title = (escape(item[k]) for k in ("id", "quote", "title"))
        text = escape(packet["hits"][item["id"]])
        excerpt = text.replace(quote, f"<strong>{quote}</strong>", 1) if quote != text else text
        cards.append(f'<details class="source"><summary><span>{key}</span>{title}</summary>'
                     f'<p>{excerpt}</p></details>')
    if cards:
        st.html("".join(cards))
    with st.expander("Как получился ответ"):
        st.text("Слова для поиска: " + (", ".join(packet["terms"]) or "без фильтра"))
        st.text("Агент поиска → аналитик\n" + packet["message"])
        st.text("Найдены: " + ", ".join(packet["hits"]))
        st.text("Аналитик оставил: " + (", ".join(m["id"] for m in entry["matches"]) or "ни одного"))


if "memory" not in st.session_state:
    clear()

with st.sidebar:
    st.header("Обращения")
    mode = st.radio("Режим", ("Пример диалога", "Новый поиск"), on_change=clear)
    demo = mode == "Пример диалога"
    st.divider()
    if demo:
        st.subheader("MInDS-14")
        st.write("40 обращений на русском языке")
        st.caption("Сохранённый диалог. Ключ и подключение к сети не нужны.")
    else:
        upload = st.file_uploader("Загрузить CSV", type="csv", on_change=clear,
                                  help="В первой строке id,text. Кодировка UTF-8.")
        data = upload.getvalue() if upload else (examples / "appeals.csv").read_bytes()
        try:
            rows = load_csv(data)
        except (csv.Error, UnicodeError):
            st.error("Не удалось прочитать CSV. Проверьте формат и кодировку UTF-8.")
            st.stop()
        except ValueError as error:
            st.error(str(error))
            st.stop()
        st.caption(f"{upload.name if upload else 'MInDS-14'} · Записей в файле: {len(rows)}")
        key = os.getenv("OPENROUTER_API_KEY") or st.text_input("Ключ OpenRouter", type="password")
        st.caption("Вопросы и найденные тексты уходят в OpenRouter. Используйте открытые или обезличенные данные.")
        st.button("Очистить диалог", on_click=clear, use_container_width=True)
    st.divider()
    st.caption(MODEL)
    st.download_button("Скачать пример CSV", (examples / "appeals.csv").read_bytes(),
                       file_name="appeals.csv", mime="text/csv", use_container_width=True)

st.title("Поиск по обращениям")
st.caption("Нажмите на заголовок жалобы, чтобы прочитать исходный текст.")
if demo:
    history = json.loads((examples / "session.json").read_text(encoding="utf-8"))["turns"]
else:
    history = st.session_state.history
    if not key:
        st.info("Укажите ключ OpenRouter на боковой панели.")
    if not history:
        st.write("Например, спросите «На что жалуются пользователи приложения?»")
    question = st.chat_input("Вопрос по обращениям", disabled=not key, max_chars=500)
    if question and question.strip():
        with st.spinner("Ищу обращения и сверяю цитаты…"):
            try:
                history.append(turn(question.strip(), rows, st.session_state.memory, key.strip()))
            except requests.HTTPError as error:
                st.error(f"OpenRouter вернул HTTP {error.response.status_code}. Проверьте ключ и лимиты.")
            except requests.RequestException:
                st.error("Нет ответа от OpenRouter. Попробуйте ещё раз.")
            except (KeyError, TypeError, AttributeError, IndexError, json.JSONDecodeError):
                st.error("Не удалось разобрать ответ модели. Повторите запрос.")
            except ValueError as error:
                st.error(str(error))

for entry in history:
    st.divider()
    show(entry)
